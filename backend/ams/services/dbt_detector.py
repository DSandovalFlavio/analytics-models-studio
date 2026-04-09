"""dbt environment detector — discovers Python, dbt, Git, adapters, and conda/venv environments."""

from __future__ import annotations

import json
import os
import platform
import re
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class AdapterInfo:
    name: str
    version: str


@dataclass
class CondaEnvInfo:
    """Information about a detected conda environment."""
    name: str
    path: str
    python_version: Optional[str] = None
    has_dbt: bool = False
    dbt_version: Optional[str] = None
    is_active: bool = False


@dataclass
class EnvironmentInfo:
    os_name: str = ""
    os_version: str = ""
    python_path: str = ""
    python_version: str = ""
    dbt_path: Optional[str] = None
    dbt_version: Optional[str] = None
    dbt_adapters: list[AdapterInfo] = field(default_factory=list)
    git_path: Optional[str] = None
    git_version: Optional[str] = None
    conda_available: bool = False
    conda_version: Optional[str] = None
    conda_envs: list[CondaEnvInfo] = field(default_factory=list)
    active_env_type: Optional[str] = None  # "conda", "venv", "system"
    active_env_name: Optional[str] = None


def _run_cmd(cmd: list[str], timeout: int = 10, env: Optional[dict] = None) -> Optional[str]:
    """Run a command and return stdout, or None if it fails."""
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=(os.name == "nt"),
            env=env,
        )
        if result.returncode == 0:
            return result.stdout.strip()
        return None
    except (subprocess.TimeoutExpired, FileNotFoundError, OSError):
        return None


def detect_python(python_path: Optional[str] = None) -> tuple[str, str]:
    """Detect Python executable and version."""
    if python_path and Path(python_path).exists():
        py = python_path
    else:
        py = shutil.which("python3") or shutil.which("python") or ""

    version = ""
    if py:
        out = _run_cmd([py, "--version"])
        if out:
            match = re.search(r"(\d+\.\d+\.\d+)", out)
            version = match.group(1) if match else out

    return py, version


def detect_dbt(dbt_path: Optional[str] = None) -> tuple[Optional[str], Optional[str], list[AdapterInfo]]:
    """Detect dbt executable, version, and installed adapters."""
    if dbt_path and Path(dbt_path).exists():
        dbt = dbt_path
    else:
        dbt = shutil.which("dbt")

    if not dbt:
        return None, None, []

    version = None
    adapters: list[AdapterInfo] = []

    out = _run_cmd([dbt, "--version"])
    if out:
        for line in out.splitlines():
            line = line.strip()
            if not line or line.startswith("="):
                continue
            core_match = re.search(r"(?:dbt[- ]?[Cc]ore|installed)\s*[-:]\s*(\d+\.\d+\.\d+)", line)
            if core_match:
                version = core_match.group(1)
                continue
            adapter_match = re.search(r"[-]\s*([\w-]+)\s*[-:]\s*(\d+\.\d+\.\d+)", line)
            if adapter_match:
                name = adapter_match.group(1).strip()
                ver = adapter_match.group(2).strip()
                if name.lower() != "core":
                    adapters.append(AdapterInfo(name=name, version=ver))

    return dbt, version, adapters


def detect_git(git_path: Optional[str] = None) -> tuple[Optional[str], Optional[str]]:
    """Detect git executable and version."""
    if git_path:
        git = git_path
    else:
        git = shutil.which("git")

    if not git:
        return None, None

    version = None
    out = _run_cmd([git, "--version"])
    if out:
        match = re.search(r"(\d+\.\d+[\.\d]*)", out)
        version = match.group(1) if match else None

    return git, version


# ─── Conda / Virtual Environment Detection ──────────────

def detect_conda() -> tuple[bool, Optional[str], list[CondaEnvInfo]]:
    """Detect conda installation and list environments."""
    conda_exe = shutil.which("conda")
    if not conda_exe:
        # Try common conda install paths
        common_paths = []
        if os.name == "nt":
            common_paths = [
                Path(os.environ.get("USERPROFILE", "")) / "miniconda3" / "Scripts" / "conda.exe",
                Path(os.environ.get("USERPROFILE", "")) / "anaconda3" / "Scripts" / "conda.exe",
                Path(os.environ.get("LOCALAPPDATA", "")) / "miniconda3" / "Scripts" / "conda.exe",
                Path("C:/ProgramData/miniconda3/Scripts/conda.exe"),
                Path("C:/ProgramData/Anaconda3/Scripts/conda.exe"),
            ]
        else:
            home = Path.home()
            common_paths = [
                home / "miniconda3" / "bin" / "conda",
                home / "anaconda3" / "bin" / "conda",
                Path("/opt/conda/bin/conda"),
                Path("/opt/miniconda3/bin/conda"),
            ]
        for p in common_paths:
            if p.exists():
                conda_exe = str(p)
                break

    if not conda_exe:
        return False, None, []

    # Get conda version
    version = None
    out = _run_cmd([conda_exe, "--version"])
    if out:
        match = re.search(r"(\d+\.\d+[\.\d]*)", out)
        version = match.group(1) if match else None

    # List environments
    envs: list[CondaEnvInfo] = []
    envs_json = _run_cmd([conda_exe, "env", "list", "--json"], timeout=15)
    if envs_json:
        try:
            data = json.loads(envs_json)
            active_prefix = os.environ.get("CONDA_PREFIX", "")
            for env_path in data.get("envs", []):
                env_path_str = str(env_path)
                env_name = Path(env_path).name
                # Base environment
                if env_path_str.endswith(("miniconda3", "anaconda3", "Miniconda3", "Anaconda3")):
                    env_name = "base"

                env_info = CondaEnvInfo(
                    name=env_name,
                    path=env_path_str,
                    is_active=(env_path_str == active_prefix),
                )

                # Check for python and dbt in this env
                if os.name == "nt":
                    py_exe = Path(env_path) / "python.exe"
                    dbt_exe = Path(env_path) / "Scripts" / "dbt.exe"
                else:
                    py_exe = Path(env_path) / "bin" / "python"
                    dbt_exe = Path(env_path) / "bin" / "dbt"

                if py_exe.exists():
                    py_out = _run_cmd([str(py_exe), "--version"], timeout=5)
                    if py_out:
                        m = re.search(r"(\d+\.\d+\.\d+)", py_out)
                        env_info.python_version = m.group(1) if m else None

                if dbt_exe.exists():
                    env_info.has_dbt = True
                    dbt_out = _run_cmd([str(dbt_exe), "--version"], timeout=15)
                    if dbt_out:
                        m = re.search(r"(?:dbt[- ]?[Cc]ore|installed)\s*[-:]\s*(\d+\.\d+\.\d+)", dbt_out)
                        env_info.dbt_version = m.group(1) if m else None

                envs.append(env_info)
        except (json.JSONDecodeError, KeyError):
            pass

    return True, version, envs


def detect_active_environment() -> tuple[Optional[str], Optional[str]]:
    """Detect what type of Python environment is currently active."""
    # Check for conda
    if os.environ.get("CONDA_DEFAULT_ENV"):
        return "conda", os.environ["CONDA_DEFAULT_ENV"]

    # Check for virtualenv / venv
    venv = os.environ.get("VIRTUAL_ENV")
    if venv:
        return "venv", Path(venv).name

    return "system", None


def get_conda_env_paths(env_name_or_path: str) -> dict[str, str]:
    """Get the Python and dbt executable paths for a conda environment.

    This is used when a user configures a specific conda env for dbt execution.
    Returns a dict with 'python_path' and optionally 'dbt_path'.
    """
    env_path = Path(env_name_or_path)

    # If it's not an existing directory, look it up by name
    if not env_path.is_dir():
        conda_exe = shutil.which("conda")
        if conda_exe:
            out = _run_cmd([conda_exe, "env", "list", "--json"], timeout=15)
            if out:
                try:
                    data = json.loads(out)
                    for p in data.get("envs", []):
                        if Path(p).name == env_name_or_path:
                            env_path = Path(p)
                            break
                except (json.JSONDecodeError, KeyError):
                    return {}

    if not env_path.is_dir():
        return {}

    result = {}

    if os.name == "nt":
        py = env_path / "python.exe"
        dbt = env_path / "Scripts" / "dbt.exe"
    else:
        py = env_path / "bin" / "python"
        dbt = env_path / "bin" / "dbt"

    if py.exists():
        result["python_path"] = str(py)
    if dbt.exists():
        result["dbt_path"] = str(dbt)

    return result


def build_conda_env(env_path: str) -> dict[str, str]:
    """Build an environment dict that activates a conda environment for subprocess calls.

    Instead of running 'conda activate' (which requires shell initialization),
    we prepend the env's bin/Scripts to PATH — the method used by conda-run.
    """
    env = {**os.environ}

    p = Path(env_path)
    if not p.is_dir():
        return env

    if os.name == "nt":
        # Windows: python at root, scripts in Scripts/
        new_paths = [
            str(p),
            str(p / "Library" / "mingw-w64" / "bin"),
            str(p / "Library" / "usr" / "bin"),
            str(p / "Library" / "bin"),
            str(p / "Scripts"),
            str(p / "bin"),
        ]
    else:
        new_paths = [str(p / "bin")]

    env["PATH"] = os.pathsep.join(new_paths) + os.pathsep + env.get("PATH", "")
    env["CONDA_PREFIX"] = str(p)
    env["CONDA_DEFAULT_ENV"] = p.name

    # Remove PYTHONHOME if set (can cause conflicts)
    env.pop("PYTHONHOME", None)

    return env


# ─── Main Detection Function ────────────────────────────

def detect_environment(
    python_path: Optional[str] = None,
    dbt_path: Optional[str] = None,
) -> EnvironmentInfo:
    """Detect the full environment: OS, Python, dbt, Git, conda."""
    info = EnvironmentInfo()

    # OS
    info.os_name = platform.system()
    info.os_version = platform.version()

    # Python
    info.python_path, info.python_version = detect_python(python_path)

    # dbt
    info.dbt_path, info.dbt_version, info.dbt_adapters = detect_dbt(dbt_path)

    # Git
    info.git_path, info.git_version = detect_git()

    # Conda
    info.conda_available, info.conda_version, info.conda_envs = detect_conda()

    # Active environment
    info.active_env_type, info.active_env_name = detect_active_environment()

    return info
