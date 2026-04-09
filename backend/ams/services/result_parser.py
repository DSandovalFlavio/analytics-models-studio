"""Result parser — extracts model-level results from dbt run_results.json."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class ParsedModelResult:
    unique_id: str
    model_name: str
    resource_type: str  # model, test, seed, snapshot
    status: str  # pass, fail, error, skip, warn
    execution_time_secs: float = 0.0
    rows_affected: Optional[int] = None
    error_message: Optional[str] = None
    adapter_response_code: Optional[int] = None


@dataclass
class ParsedRunResults:
    success: bool
    elapsed_time: float = 0.0
    dbt_version: Optional[str] = None
    invocation_id: Optional[str] = None
    models: list[ParsedModelResult] = field(default_factory=list)
    total: int = 0
    success_count: int = 0
    error_count: int = 0
    skipped_count: int = 0
    warn_count: int = 0


def parse_run_results(project_dir: str | Path) -> Optional[ParsedRunResults]:
    """Parse the run_results.json file from the dbt target directory.

    Args:
        project_dir: Path to the dbt project directory

    Returns:
        ParsedRunResults or None if the file doesn't exist or can't be parsed
    """
    target_dir = Path(project_dir) / "target"
    results_file = target_dir / "run_results.json"

    if not results_file.exists():
        return None

    try:
        with open(results_file, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (json.JSONDecodeError, IOError):
        return None

    # Parse metadata
    metadata = data.get("metadata", {})
    dbt_version = metadata.get("dbt_version")
    invocation_id = metadata.get("invocation_id")
    elapsed_time = data.get("elapsed_time", 0.0)

    # Parse results
    models: list[ParsedModelResult] = []
    results = data.get("results", [])

    success_count = 0
    error_count = 0
    skipped_count = 0
    warn_count = 0

    for result in results:
        unique_id = result.get("unique_id", "unknown")
        # Extract model name from unique_id (e.g., "model.my_project.stg_orders" → "stg_orders")
        parts = unique_id.split(".")
        model_name = parts[-1] if parts else unique_id

        # Determine resource type
        resource_type = parts[0] if parts else "model"
        if resource_type not in ("model", "test", "seed", "snapshot", "source"):
            resource_type = "model"

        # Parse status
        raw_status = result.get("status", "error").lower()
        status_map = {
            "success": "pass",
            "pass": "pass",
            "fail": "fail",
            "error": "error",
            "skipped": "skip",
            "skip": "skip",
            "warn": "warn",
            "warning": "warn",
            "runtime error": "error",
        }
        status = status_map.get(raw_status, "error")

        # Count by status
        if status == "pass":
            success_count += 1
        elif status in ("fail", "error"):
            error_count += 1
        elif status == "skip":
            skipped_count += 1
        elif status == "warn":
            warn_count += 1

        # Parse timing
        timing_entries = result.get("timing", [])
        execution_time = 0.0
        for timing in timing_entries:
            if timing.get("name") == "execute":
                started = timing.get("started_at", "")
                completed = timing.get("completed_at", "")
                if started and completed:
                    from datetime import datetime
                    try:
                        start_dt = datetime.fromisoformat(started.replace("Z", "+00:00"))
                        end_dt = datetime.fromisoformat(completed.replace("Z", "+00:00"))
                        execution_time = (end_dt - start_dt).total_seconds()
                    except (ValueError, TypeError):
                        pass

        # Also check execution_time from result directly
        if execution_time == 0.0:
            execution_time = result.get("execution_time", 0.0)

        # Parse rows affected from adapter_response
        adapter_response = result.get("adapter_response", {})
        rows_affected = None
        adapter_response_code = None
        if isinstance(adapter_response, dict):
            rows_affected = adapter_response.get("rows_affected")
            adapter_response_code = adapter_response.get("code")

        # Parse error message
        error_message = result.get("message", None)
        if status in ("pass", "skip") and not error_message:
            error_message = None
        elif status in ("pass",) and error_message:
            # "OK" or "CREATE VIEW" etc — not an error
            error_message = None

        models.append(ParsedModelResult(
            unique_id=unique_id,
            model_name=model_name,
            resource_type=resource_type,
            status=status,
            execution_time_secs=execution_time,
            rows_affected=rows_affected,
            error_message=error_message if status in ("fail", "error", "warn") else None,
            adapter_response_code=adapter_response_code,
        ))

    overall_success = error_count == 0

    return ParsedRunResults(
        success=overall_success,
        elapsed_time=elapsed_time,
        dbt_version=dbt_version,
        invocation_id=invocation_id,
        models=models,
        total=len(models),
        success_count=success_count,
        error_count=error_count,
        skipped_count=skipped_count,
        warn_count=warn_count,
    )
