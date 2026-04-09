"""Execution engine — subprocess manager for dbt commands."""

from __future__ import annotations

import asyncio
import json
import os
import signal
import subprocess
import threading
import uuid
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Optional

from ams.config import get_config


@dataclass
class ExecutionRequest:
    """A request to execute a dbt command."""
    execution_id: str
    job_id: str
    job_name: str
    dbt_command: str
    dbt_args: str = ""
    dbt_select: str = ""
    dbt_exclude: str = ""
    git_branch: str = "main"
    git_auto_pull: bool = True
    timeout_minutes: int = 120
    env_vars: dict[str, str] = field(default_factory=dict)
    run_tests_after: bool = False
    trigger_type: str = "manual"


@dataclass
class ExecutionStatus:
    """Current status of an execution."""
    execution_id: str
    job_id: str
    job_name: str
    status: str  # pending, running, success, error, cancelled
    started_at: Optional[datetime] = None
    log_lines: list[str] = field(default_factory=list)
    process: Optional[subprocess.Popen] = None


class ExecutionEngine:
    """Manages dbt command execution with queuing, streaming, and process control."""

    def __init__(self):
        self._queue: deque[ExecutionRequest] = deque()
        self._current: Optional[ExecutionStatus] = None
        self._lock = threading.Lock()
        self._log_callbacks: dict[str, list[Callable]] = {}
        self._event_callbacks: list[Callable] = []
        self._worker_thread: Optional[threading.Thread] = None
        self._running = False

    def start(self) -> None:
        """Start the execution engine worker."""
        self._running = True
        self._worker_thread = threading.Thread(target=self._worker_loop, daemon=True)
        self._worker_thread.start()

    def stop(self) -> None:
        """Stop the execution engine."""
        self._running = False
        if self._current and self._current.process:
            self._kill_process(self._current.process)

    def submit(self, request: ExecutionRequest) -> str:
        """Submit an execution request to the queue."""
        with self._lock:
            self._queue.append(request)
        self._broadcast_event("job_queued", {
            "execution_id": request.execution_id,
            "job_id": request.job_id,
            "job_name": request.job_name,
        })
        return request.execution_id

    def cancel(self, execution_id: str) -> bool:
        """Cancel a queued or running execution."""
        with self._lock:
            # Check if it's in the queue
            for i, req in enumerate(self._queue):
                if req.execution_id == execution_id:
                    self._queue.remove(req)
                    self._broadcast_event("job_cancelled", {
                        "execution_id": execution_id,
                    })
                    return True

            # Check if it's running
            if self._current and self._current.execution_id == execution_id:
                if self._current.process:
                    self._kill_process(self._current.process)
                    self._current.status = "cancelled"
                    return True

        return False

    def get_queue(self) -> list[dict]:
        """Get the current queue state."""
        with self._lock:
            items = []
            if self._current:
                items.append({
                    "execution_id": self._current.execution_id,
                    "job_id": self._current.job_id,
                    "job_name": self._current.job_name,
                    "status": "running",
                    "position": 0,
                })
            for i, req in enumerate(self._queue):
                items.append({
                    "execution_id": req.execution_id,
                    "job_id": req.job_id,
                    "job_name": req.job_name,
                    "status": "queued",
                    "position": i + 1,
                })
            return items

    def get_current(self) -> Optional[ExecutionStatus]:
        """Get the currently running execution."""
        return self._current

    def is_running(self) -> bool:
        """Check if any execution is currently running."""
        return self._current is not None

    def register_log_callback(self, execution_id: str, callback: Callable) -> None:
        """Register a callback for log lines of a specific execution."""
        if execution_id not in self._log_callbacks:
            self._log_callbacks[execution_id] = []
        self._log_callbacks[execution_id].append(callback)

    def unregister_log_callback(self, execution_id: str, callback: Callable) -> None:
        """Unregister a log callback."""
        if execution_id in self._log_callbacks:
            self._log_callbacks[execution_id] = [
                cb for cb in self._log_callbacks[execution_id] if cb != callback
            ]

    def register_event_callback(self, callback: Callable) -> None:
        """Register a global event callback."""
        self._event_callbacks.append(callback)

    def unregister_event_callback(self, callback: Callable) -> None:
        """Unregister a global event callback."""
        self._event_callbacks = [cb for cb in self._event_callbacks if cb != callback]

    def _broadcast_log(self, execution_id: str, line: str) -> None:
        """Send a log line to all registered callbacks."""
        for cb in self._log_callbacks.get(execution_id, []):
            try:
                cb(line)
            except Exception:
                pass

    def _broadcast_event(self, event_type: str, payload: dict) -> None:
        """Send an event to all registered callbacks."""
        for cb in self._event_callbacks:
            try:
                cb(event_type, payload)
            except Exception:
                pass

    def _worker_loop(self) -> None:
        """Main worker loop that processes the queue."""
        while self._running:
            request = None
            with self._lock:
                if self._queue and self._current is None:
                    request = self._queue.popleft()

            if request:
                self._execute(request)
            else:
                threading.Event().wait(timeout=1)

    def _execute(self, request: ExecutionRequest) -> dict:
        """Execute a dbt command as a subprocess."""
        config = get_config()
        project_dir = config.project_path or Path.cwd()

        # Build execution status
        status = ExecutionStatus(
            execution_id=request.execution_id,
            job_id=request.job_id,
            job_name=request.job_name,
            status="running",
            started_at=datetime.now(timezone.utc),
        )
        self._current = status

        # Prepare log file
        log_date_dir = config.logs_path / datetime.now().strftime("%Y-%m-%d")
        log_date_dir.mkdir(parents=True, exist_ok=True)
        log_file = log_date_dir / f"exec_{request.execution_id[:8]}.log"

        self._broadcast_event("job_started", {
            "execution_id": request.execution_id,
            "job_id": request.job_id,
            "job_name": request.job_name,
        })

        result = {
            "execution_id": request.execution_id,
            "status": "error",
            "started_at": status.started_at,
            "finished_at": None,
            "duration_secs": 0,
            "log_file_path": str(log_file),
            "git_commit_sha": None,
            "git_commit_msg": None,
            "git_commit_author": None,
            "dbt_command_full": "",
        }

        try:
            # Git sync if needed
            if request.git_auto_pull:
                from ams.services.git_service import GitService
                git = GitService(project_dir)
                if git.is_git_repo():
                    self._broadcast_log(request.execution_id, f"[AMS] Syncing git branch: {request.git_branch}")
                    sync_result = git.sync_branch(request.git_branch)
                    if not sync_result.success:
                        error_msg = f"Git sync failed: {sync_result.error}"
                        self._broadcast_log(request.execution_id, f"[AMS] ERROR: {error_msg}")
                        result["status"] = "error"
                        result["error_summary"] = error_msg
                        self._write_log(log_file, status.log_lines)
                        return result

                    # Capture commit info
                    commit = git.get_last_commit()
                    if commit:
                        result["git_commit_sha"] = commit.sha
                        result["git_commit_msg"] = commit.message
                        result["git_commit_author"] = commit.author
                        self._broadcast_log(
                            request.execution_id,
                            f"[AMS] Git synced: {commit.short_sha} - {commit.message}",
                        )

            # Build dbt command
            cmd_parts = request.dbt_command.split()
            if request.dbt_select:
                cmd_parts.extend(["--select", request.dbt_select])
            if request.dbt_exclude:
                cmd_parts.extend(["--exclude", request.dbt_exclude])
            if request.dbt_args:
                cmd_parts.extend(request.dbt_args.split())

            full_cmd = " ".join(cmd_parts)
            result["dbt_command_full"] = full_cmd
            self._broadcast_log(request.execution_id, f"[AMS] Executing: {full_cmd}")
            self._broadcast_log(request.execution_id, f"[AMS] Working directory: {project_dir}")

            # Prepare environment — resolve conda/venv/system
            env = self._build_execution_env(config, request.env_vars)

            # Create subprocess
            creation_flags = 0
            if os.name == "nt":
                creation_flags = subprocess.CREATE_NEW_PROCESS_GROUP

            process = subprocess.Popen(
                cmd_parts,
                cwd=str(project_dir),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                env=env,
                shell=(os.name == "nt"),
                creationflags=creation_flags if os.name == "nt" else 0,
            )
            status.process = process

            # Stream output
            if process.stdout:
                for line in iter(process.stdout.readline, ""):
                    line = line.rstrip()
                    if line:
                        status.log_lines.append(line)
                        self._broadcast_log(request.execution_id, line)

            # Wait for completion with timeout
            try:
                return_code = process.wait(timeout=request.timeout_minutes * 60)
            except subprocess.TimeoutExpired:
                self._kill_process(process)
                result["status"] = "error"
                result["error_summary"] = f"Execution timed out after {request.timeout_minutes} minutes"
                self._broadcast_log(
                    request.execution_id,
                    f"[AMS] ERROR: Timeout after {request.timeout_minutes} minutes",
                )
                return result

            # Determine status
            if status.status == "cancelled":
                result["status"] = "cancelled"
            elif return_code == 0:
                result["status"] = "success"
                self._broadcast_log(request.execution_id, "[AMS] ✅ Execution completed successfully")
            else:
                result["status"] = "error"
                result["error_summary"] = f"dbt exited with code {return_code}"
                self._broadcast_log(request.execution_id, f"[AMS] ❌ Execution failed (exit code {return_code})")

            # Run tests after if configured and main command was successful
            if request.run_tests_after and result["status"] == "success" and "test" not in request.dbt_command:
                self._broadcast_log(request.execution_id, "[AMS] Running dbt test...")
                test_cmd = ["dbt", "test"]
                if request.dbt_select:
                    test_cmd.extend(["--select", request.dbt_select])

                test_process = subprocess.Popen(
                    test_cmd,
                    cwd=str(project_dir),
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    env=env,
                    shell=(os.name == "nt"),
                )
                if test_process.stdout:
                    for line in iter(test_process.stdout.readline, ""):
                        line = line.rstrip()
                        if line:
                            status.log_lines.append(line)
                            self._broadcast_log(request.execution_id, line)
                test_return = test_process.wait(timeout=request.timeout_minutes * 60)
                if test_return != 0:
                    result["status"] = "error"
                    result["error_summary"] = "dbt tests failed"

        except Exception as e:
            result["status"] = "error"
            result["error_summary"] = str(e)
            self._broadcast_log(request.execution_id, f"[AMS] EXCEPTION: {e}")

        finally:
            finished_at = datetime.now(timezone.utc)
            result["finished_at"] = finished_at
            if status.started_at:
                result["duration_secs"] = (finished_at - status.started_at).total_seconds()

            self._write_log(log_file, status.log_lines)

            self._broadcast_event("job_finished", {
                "execution_id": request.execution_id,
                "job_id": request.job_id,
                "job_name": request.job_name,
                "status": result["status"],
                "duration_secs": result["duration_secs"],
            })

            # Clean up
            if request.execution_id in self._log_callbacks:
                del self._log_callbacks[request.execution_id]
            self._current = None

            # Trigger result parsing callback
            self._on_execution_complete(request, result, project_dir)

        return result

    def _build_execution_env(self, config, extra_vars: dict[str, str]) -> dict[str, str]:
        """Build the environment dict for dbt subprocess execution.

        Priority:
        1. Configured conda_env → activate that conda environment
        2. Configured venv_path → prepend venv bin to PATH
        3. System PATH (default)

        Then overlay: profiles_dir, job-level env vars.
        """
        from ams.services.dbt_detector import build_conda_env

        env = {**os.environ}

        # Conda environment
        if config.dbt.conda_env:
            from ams.services.dbt_detector import get_conda_env_paths
            paths = get_conda_env_paths(config.dbt.conda_env)
            # Use build_conda_env to set up PATH correctly
            if paths.get("python_path"):
                conda_prefix = str(Path(paths["python_path"]).parent)
                if os.name == "nt":
                    conda_prefix = str(Path(paths["python_path"]).parent)
                else:
                    conda_prefix = str(Path(paths["python_path"]).parent.parent)
                env = build_conda_env(conda_prefix)

        # Venv environment
        elif config.dbt.venv_path:
            venv = Path(config.dbt.venv_path)
            if venv.is_dir():
                if os.name == "nt":
                    bin_dir = str(venv / "Scripts")
                else:
                    bin_dir = str(venv / "bin")
                env["PATH"] = bin_dir + os.pathsep + env.get("PATH", "")
                env["VIRTUAL_ENV"] = str(venv)
                env.pop("PYTHONHOME", None)

        # Profiles dir — expand ~ on Windows
        if config.dbt.profiles_dir:
            env["DBT_PROFILES_DIR"] = str(Path(config.dbt.profiles_dir).expanduser())

        # Job-level env vars (override everything)
        env.update(extra_vars)

        return env

    def _kill_process(self, process: subprocess.Popen) -> None:
        """Kill a subprocess cross-platform."""
        try:
            if os.name == "nt":
                # Windows: use taskkill to kill process tree
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(process.pid)],
                    capture_output=True,
                    shell=True,
                )
            else:
                # Unix: kill the process group
                os.killpg(os.getpgid(process.pid), signal.SIGTERM)
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(os.getpgid(process.pid), signal.SIGKILL)
        except (ProcessLookupError, OSError):
            pass

    def _write_log(self, log_file: Path, lines: list[str]) -> None:
        """Persist log lines to a file."""
        try:
            with open(log_file, "w", encoding="utf-8") as f:
                f.write("\n".join(lines))
        except Exception:
            pass

    def _on_execution_complete(self, request: ExecutionRequest, result: dict, project_dir: Path) -> None:
        """Called after execution completes — to be connected to result parser."""
        # This will be connected in main.py to the result parser service
        pass


# Global engine instance
_engine: Optional[ExecutionEngine] = None


def get_engine() -> ExecutionEngine:
    global _engine
    if _engine is None:
        _engine = ExecutionEngine()
    return _engine
