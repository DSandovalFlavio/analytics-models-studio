"""Source Freshness API — check and monitor source data freshness."""

from __future__ import annotations

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ams.config import get_config

router = APIRouter(prefix="/api/freshness", tags=["freshness"])


class SourceFreshnessResult(BaseModel):
    unique_id: str
    source_name: str
    table_name: str
    status: str  # pass, warn, error, runtime error
    max_loaded_at: Optional[str] = None
    snapshotted_at: Optional[str] = None
    freshness_period: Optional[str] = None
    age_seconds: Optional[float] = None
    criteria_count: Optional[int] = None
    criteria_warn_after: Optional[str] = None
    criteria_error_after: Optional[str] = None


class FreshnessResponse(BaseModel):
    success: bool
    checked_at: str
    total: int = 0
    fresh: int = 0
    warning: int = 0
    error: int = 0
    not_configured: bool = False
    message: str = ""
    results: list[SourceFreshnessResult] = []


@router.post("/check", response_model=FreshnessResponse)
async def check_source_freshness():
    """Run `dbt source freshness` and return parsed results."""
    config = get_config()
    project_path = config.project_path

    if not project_path or not project_path.exists():
        raise HTTPException(400, "Project directory not configured")

    # Run dbt source freshness
    cmd = ["dbt", "source", "freshness", "--output", "json", "--quiet"]
    target_path = project_path / "target" / "sources.json"

    try:
        result = subprocess.run(
            cmd,
            cwd=str(project_path),
            capture_output=True,
            text=True,
            timeout=300,
        )
    except subprocess.TimeoutExpired:
        return FreshnessResponse(
            success=False,
            checked_at=datetime.now(timezone.utc).isoformat(),
            message="Freshness check timed out after 5 minutes",
        )
    except FileNotFoundError:
        return FreshnessResponse(
            success=False,
            checked_at=datetime.now(timezone.utc).isoformat(),
            message="dbt command not found. Ensure dbt is installed.",
        )

    # Parse results from sources.json (more reliable than stdout)
    if target_path.exists():
        return _parse_sources_json(target_path)

    # Fallback: no sources.json means no freshness blocks configured
    if "no freshness" in (result.stderr or "").lower() or result.returncode != 0:
        return FreshnessResponse(
            success=True,
            checked_at=datetime.now(timezone.utc).isoformat(),
            not_configured=True,
            message="No source freshness criteria configured. Add `freshness:` blocks to your source definitions in schema.yml to enable monitoring.",
        )

    return FreshnessResponse(
        success=False,
        checked_at=datetime.now(timezone.utc).isoformat(),
        message=result.stderr or "Unknown error running freshness check",
    )


@router.get("/status", response_model=FreshnessResponse)
async def get_freshness_status():
    """Get the last freshness check results from sources.json."""
    config = get_config()
    project_path = config.project_path
    if not project_path:
        return FreshnessResponse(
            success=True,
            checked_at=datetime.now(timezone.utc).isoformat(),
            not_configured=True,
            message="Project directory not configured.",
        )
        
    target_path = project_path / "target" / "sources.json"

    if not target_path.exists():
        return FreshnessResponse(
            success=True,
            checked_at=datetime.now(timezone.utc).isoformat(),
            not_configured=True,
            message="No freshness results found. Run a freshness check first, or configure `freshness:` in your source definitions.",
        )

    return _parse_sources_json(target_path)


def _parse_sources_json(sources_path: Path) -> FreshnessResponse:
    """Parse dbt sources.json freshness output."""
    try:
        with open(sources_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (json.JSONDecodeError, IOError):
        return FreshnessResponse(
            success=False,
            checked_at=datetime.now(timezone.utc).isoformat(),
            message="Failed to parse sources.json",
        )

    results_list = []
    fresh = 0
    warning = 0
    error = 0

    for item in data.get("results", []):
        unique_id = item.get("unique_id", "")
        status = item.get("status", "error").lower()
        max_loaded_at = item.get("max_loaded_at")
        snapshotted_at = item.get("snapshotted_at")

        # Parse source/table name from unique_id
        parts = unique_id.replace("source.", "").split(".")
        source_name = parts[1] if len(parts) > 1 else ""
        table_name = parts[2] if len(parts) > 2 else parts[-1]

        # Freshness criteria
        criteria = item.get("criteria", {})
        warn_after = criteria.get("warn_after", {})
        error_after = criteria.get("error_after", {})

        warn_str = f"{warn_after.get('count', '')} {warn_after.get('period', '')}" if warn_after else ""
        error_str = f"{error_after.get('count', '')} {error_after.get('period', '')}" if error_after else ""

        # Age
        age = item.get("age")

        if status == "pass":
            fresh += 1
        elif status == "warn":
            warning += 1
        else:
            error += 1

        results_list.append(SourceFreshnessResult(
            unique_id=unique_id,
            source_name=source_name,
            table_name=table_name,
            status=status,
            max_loaded_at=max_loaded_at,
            snapshotted_at=snapshotted_at,
            age_seconds=age,
            criteria_warn_after=warn_str.strip() or None,
            criteria_error_after=error_str.strip() or None,
        ))

    metadata = data.get("metadata", {})

    return FreshnessResponse(
        success=error == 0,
        checked_at=metadata.get("generated_at", datetime.now(timezone.utc).isoformat()),
        total=len(results_list),
        fresh=fresh,
        warning=warning,
        error=error,
        results=results_list,
    )
