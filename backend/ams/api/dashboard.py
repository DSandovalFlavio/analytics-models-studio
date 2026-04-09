"""Dashboard & analytics API — execution trends, stats, dbt docs."""

from __future__ import annotations

import os
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, FileResponse
from pydantic import BaseModel
from sqlalchemy import func, select, case, cast, String
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Depends

from ams.config import get_config
from ams.db.database import get_session
from ams.models.execution import Execution
from ams.models.job import Job

router = APIRouter(prefix="/api", tags=["dashboard"])


# ─── Schemas ─────────────────────────────────────────────

class DailyStat(BaseModel):
    date: str
    success: int = 0
    error: int = 0
    cancelled: int = 0
    total: int = 0


class TrendResponse(BaseModel):
    daily: list[DailyStat]
    total_executions: int
    total_success: int
    total_error: int
    avg_duration_secs: float


class DashboardStatsResponse(BaseModel):
    active_jobs: int
    total_jobs: int
    executions_24h: int
    executions_7d: int
    success_rate_24h: float
    success_rate_7d: float
    errors_24h: int
    running_now: int
    avg_duration_7d: float
    longest_run_7d: float
    trend: TrendResponse


class DbtDocsStatus(BaseModel):
    generated: bool
    last_generated: Optional[str] = None
    docs_path: Optional[str] = None


# ─── Dashboard Stats ────────────────────────────────────

@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
async def get_dashboard_stats(session: AsyncSession = Depends(get_session)):
    """Comprehensive dashboard statistics."""
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(hours=24)
    week_ago = now - timedelta(days=7)

    # Total / Active jobs
    job_result = await session.execute(
        select(
            func.count(Job.id).label("total"),
            func.count(case((Job.is_active.is_(True), 1))).label("active"),
        ).where(Job.deleted_at.is_(None))
    )
    job_row = job_result.one()

    # Executions 24h
    exec_24h = await session.execute(
        select(
            func.count(Execution.id).label("total"),
            func.count(case((Execution.status == "success", 1))).label("success"),
            func.count(case((Execution.status == "error", 1))).label("errors"),
        ).where(Execution.created_at >= day_ago)
    )
    e24 = exec_24h.one()

    # Executions 7d
    exec_7d = await session.execute(
        select(
            func.count(Execution.id).label("total"),
            func.count(case((Execution.status == "success", 1))).label("success"),
            func.count(case((Execution.status == "error", 1))).label("errors"),
            func.avg(Execution.duration_secs).label("avg_dur"),
            func.max(Execution.duration_secs).label("max_dur"),
        ).where(Execution.created_at >= week_ago)
    )
    e7 = exec_7d.one()

    # Running now
    running = await session.execute(
        select(func.count(Execution.id)).where(Execution.status == "running")
    )
    running_count = running.scalar() or 0

    # Daily trend (last 14 days)
    daily_stats: list[DailyStat] = []
    for i in range(13, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)

        day_result = await session.execute(
            select(
                func.count(Execution.id).label("total"),
                func.count(case((Execution.status == "success", 1))).label("success"),
                func.count(case((Execution.status == "error", 1))).label("errors"),
                func.count(case((Execution.status == "cancelled", 1))).label("cancelled"),
            ).where(
                Execution.created_at >= day_start,
                Execution.created_at < day_end,
            )
        )
        dr = day_result.one()
        daily_stats.append(DailyStat(
            date=day_start.strftime("%Y-%m-%d"),
            success=dr.success or 0,
            error=dr.errors or 0,
            cancelled=dr.cancelled or 0,
            total=dr.total or 0,
        ))

    sr_24h = (e24.success / e24.total * 100) if e24.total > 0 else 100.0
    sr_7d = (e7.success / e7.total * 100) if e7.total > 0 else 100.0

    return DashboardStatsResponse(
        active_jobs=job_row.active or 0,
        total_jobs=job_row.total or 0,
        executions_24h=e24.total or 0,
        executions_7d=e7.total or 0,
        success_rate_24h=round(sr_24h, 1),
        success_rate_7d=round(sr_7d, 1),
        errors_24h=e24.errors or 0,
        running_now=running_count,
        avg_duration_7d=round(e7.avg_dur or 0, 1),
        longest_run_7d=round(e7.max_dur or 0, 1),
        trend=TrendResponse(
            daily=daily_stats,
            total_executions=e7.total or 0,
            total_success=e7.success or 0,
            total_error=e7.errors or 0,
            avg_duration_secs=round(e7.avg_dur or 0, 1),
        ),
    )


# ─── dbt Docs ────────────────────────────────────────────

@router.get("/dbt-docs/status", response_model=DbtDocsStatus)
async def get_dbt_docs_status():
    """Check if dbt docs have been generated."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    docs_dir = config.project_path / "target"
    index_file = docs_dir / "index.html"
    catalog_file = docs_dir / "catalog.json"

    if index_file.exists() and catalog_file.exists():
        mtime = datetime.fromtimestamp(catalog_file.stat().st_mtime, tz=timezone.utc)
        return DbtDocsStatus(
            generated=True,
            last_generated=mtime.isoformat(),
            docs_path=str(docs_dir),
        )
    return DbtDocsStatus(generated=False)


@router.post("/dbt-docs/generate")
async def generate_dbt_docs():
    """Generate dbt documentation (dbt docs generate)."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    # Build execution environment (respects conda_env / venv_path config)
    env = {**os.environ}

    if config.dbt.conda_env:
        from ams.services.dbt_detector import get_conda_env_paths, build_conda_env
        paths = get_conda_env_paths(config.dbt.conda_env)
        if paths.get("python_path"):
            conda_prefix = str(Path(paths["python_path"]).parent)
            if os.name != "nt":
                conda_prefix = str(Path(paths["python_path"]).parent.parent)
            env = build_conda_env(conda_prefix)
    elif config.dbt.venv_path:
        venv = Path(config.dbt.venv_path)
        if venv.is_dir():
            bin_dir = str(venv / "Scripts") if os.name == "nt" else str(venv / "bin")
            env["PATH"] = bin_dir + os.pathsep + env.get("PATH", "")
            env["VIRTUAL_ENV"] = str(venv)
            env.pop("PYTHONHOME", None)

    if config.dbt.profiles_dir:
        # Expand ~ to actual home directory (critical on Windows)
        env["DBT_PROFILES_DIR"] = str(Path(config.dbt.profiles_dir).expanduser())

    try:
        result = subprocess.run(
            ["dbt", "docs", "generate"],
            cwd=str(config.project_path),
            capture_output=True,
            text=True,
            timeout=300,
            env=env,
            shell=(os.name == "nt"),
        )
        if result.returncode == 0:
            return {"success": True, "message": "Documentation generated successfully"}
        else:
            return {"success": False, "message": result.stderr or result.stdout}
    except FileNotFoundError:
        raise HTTPException(404, "dbt not found. Install dbt-core to generate docs.")
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "dbt docs generate timed out after 5 minutes")


@router.get("/dbt-docs/serve")
async def serve_dbt_docs():
    """Serve the generated dbt docs index.html."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    index_file = config.project_path / "target" / "index.html"
    if not index_file.exists():
        raise HTTPException(404, "dbt docs not generated. Run 'Generate Docs' first.")

    return FileResponse(str(index_file), media_type="text/html")


@router.get("/dbt-docs/catalog")
async def serve_dbt_catalog():
    """Serve the catalog.json for dbt docs."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    catalog_file = config.project_path / "target" / "catalog.json"
    if not catalog_file.exists():
        raise HTTPException(404, "catalog.json not found")

    return FileResponse(str(catalog_file), media_type="application/json")


@router.get("/dbt-docs/manifest")
async def serve_dbt_manifest():
    """Serve the manifest.json for dbt docs."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    manifest_file = config.project_path / "target" / "manifest.json"
    if not manifest_file.exists():
        raise HTTPException(404, "manifest.json not found")

    return FileResponse(str(manifest_file), media_type="application/json")
