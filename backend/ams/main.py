"""FastAPI application — main entry point."""

from __future__ import annotations

import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ams import __version__
from ams.api.router import api_router
from ams.config import get_config
from ams.db.database import close_db, get_session, init_db
from ams.services.executor import ExecutionRequest, get_engine
from ams.services.scheduler import get_scheduler

logger = logging.getLogger("ams")


async def _on_scheduled_trigger(job_id: str) -> None:
    """Called by the scheduler when a job's cron fires. Runs in a thread."""
    from ams.db.database import _session_factory
    from ams.models.job import Job
    from ams.models.execution import Execution

    if _session_factory is None:
        logger.error("Database not initialized when scheduler triggered")
        return

    async with _session_factory() as session:
        result = await session.execute(
            select(Job).where(Job.id == job_id, Job.deleted_at.is_(None), Job.is_active.is_(True))
        )
        job = result.scalar_one_or_none()
        if not job:
            logger.warning(f"Scheduler triggered job {job_id} but job not found or inactive")
            return

        execution_id = str(uuid.uuid4())

        execution = Execution(
            id=execution_id,
            job_id=job.id,
            status="pending",
            trigger_type="scheduled",
            git_branch=job.git_branch,
            dbt_command_full=f"{job.dbt_command} {job.dbt_args or ''}".strip(),
        )
        session.add(execution)
        await session.commit()

        # Build env vars dict
        env_vars = {}
        for ev in job.env_vars:
            env_vars[ev.key] = ev.value

        request = ExecutionRequest(
            execution_id=execution_id,
            job_id=job.id,
            job_name=job.name,
            dbt_command=job.dbt_command,
            dbt_args=job.dbt_args or "",
            dbt_select=job.dbt_select or "",
            dbt_exclude=job.dbt_exclude or "",
            git_branch=job.git_branch,
            git_auto_pull=job.git_auto_pull,
            timeout_minutes=job.timeout_minutes,
            env_vars=env_vars,
            run_tests_after=job.run_tests_after,
            trigger_type="scheduled",
        )

        get_engine().submit(request)
        logger.info(f"Scheduled execution {execution_id} for job '{job.name}'")


def _sync_trigger_wrapper(job_id: str) -> None:
    """Sync wrapper for the async trigger callback (APScheduler runs in sync threads)."""
    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(_on_scheduled_trigger(job_id))
    finally:
        loop.close()


async def _register_existing_jobs() -> None:
    """Load all active jobs from DB and register them with the scheduler on startup."""
    from ams.db.database import _session_factory
    from ams.models.job import Job

    if _session_factory is None:
        return

    scheduler = get_scheduler()

    async with _session_factory() as session:
        result = await session.execute(
            select(Job).where(Job.deleted_at.is_(None), Job.is_active.is_(True))
        )
        jobs = result.scalars().all()

        for job in jobs:
            if job.cron_expression:
                scheduler.add_job(job.id, job.cron_expression)
                logger.info(f"Registered job '{job.name}' with cron '{job.cron_expression}'")

    logger.info(f"Loaded {len(jobs)} active jobs from database")


async def _setup_result_persistence() -> None:
    """Connect execution engine to result parser + DB persistence."""
    from ams.db.database import _session_factory
    from ams.models.execution import Execution
    from ams.models.model_result import ModelResult
    from ams.services.result_parser import parse_run_results

    engine = get_engine()
    config = get_config()

    original_on_complete = engine._on_execution_complete

    def on_complete(request: ExecutionRequest, result: dict, project_dir: Path) -> None:
        """Persist execution results to the database."""

        async def _persist():
            if _session_factory is None:
                return

            async with _session_factory() as session:
                # Update execution record
                exec_result = await session.execute(
                    select(Execution).where(Execution.id == request.execution_id)
                )
                execution = exec_result.scalar_one_or_none()
                if not execution:
                    return

                execution.status = result.get("status", "error")
                execution.started_at = result.get("started_at")
                execution.finished_at = result.get("finished_at")
                execution.duration_secs = result.get("duration_secs")
                execution.log_file_path = result.get("log_file_path")
                execution.dbt_command_full = result.get("dbt_command_full")
                execution.git_commit_sha = result.get("git_commit_sha")
                execution.git_commit_msg = result.get("git_commit_msg")
                execution.git_commit_author = result.get("git_commit_author")
                execution.error_summary = result.get("error_summary")

                # Parse run_results.json
                parsed = parse_run_results(project_dir)
                if parsed:
                    execution.models_total = parsed.total
                    execution.models_success = parsed.success_count
                    execution.models_error = parsed.error_count
                    execution.models_skipped = parsed.skipped_count
                    execution.dbt_version = parsed.dbt_version

                    for model in parsed.models:
                        mr = ModelResult(
                            id=str(uuid.uuid4()),
                            execution_id=request.execution_id,
                            unique_id=model.unique_id,
                            model_name=model.model_name,
                            resource_type=model.resource_type,
                            status=model.status,
                            execution_time_secs=model.execution_time_secs,
                            rows_affected=model.rows_affected,
                            error_message=model.error_message,
                            adapter_response_code=model.adapter_response_code,
                        )
                        session.add(mr)

                await session.commit()

        loop = asyncio.new_event_loop()
        try:
            loop.run_until_complete(_persist())
        finally:
            loop.close()

    engine._on_execution_complete = on_complete


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan — startup and shutdown."""
    config = get_config()

    # Setup logging
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    )

    logger.info(f"Starting Analytics Models Studio v{__version__}")
    logger.info(f"Data directory: {config.data_path}")
    logger.info(f"Database: {config.db_path}")

    # Initialize database
    await init_db(config.db_url)
    logger.info("Database initialized")

    # Start execution engine
    engine = get_engine()
    engine.start()
    logger.info("Execution engine started")

    # Setup result persistence
    await _setup_result_persistence()

    # Start scheduler
    scheduler = get_scheduler()
    scheduler.set_trigger_callback(_sync_trigger_wrapper)
    scheduler.start()
    logger.info("Scheduler started")

    # Register existing jobs
    await _register_existing_jobs()

    yield

    # Shutdown
    logger.info("Shutting down...")
    scheduler.stop()
    engine.stop()
    await close_db()
    logger.info("Shutdown complete")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title="Analytics Models Studio",
        description="Open-source GUI for scheduling and monitoring dbt Core pipelines",
        version=__version__,
        lifespan=lifespan,
    )

    # CORS for development
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # API routes
    app.include_router(api_router)

    # Serve frontend static files (built React app)
    # Check production path first (inside ams/static), then development path
    prod_static = Path(__file__).parent / "static"
    dev_static = Path(__file__).parent.parent.parent / "frontend" / "dist"

    frontend_dist = prod_static if prod_static.exists() else dev_static

    if frontend_dist.exists():
        app.mount("/assets", StaticFiles(directory=str(frontend_dist / "assets")), name="assets")

        @app.get("/{full_path:path}")
        async def serve_spa(full_path: str):
            """Serve the React SPA for all non-API routes."""
            file_path = frontend_dist / full_path
            if file_path.exists() and file_path.is_file():
                return FileResponse(str(file_path))
            return FileResponse(str(frontend_dist / "index.html"))
    else:
        @app.get("/")
        async def root():
            return {
                "message": "Analytics Models Studio API",
                "version": __version__,
                "docs": "/docs",
                "note": "Frontend not built. Run 'npm run build' and copy to backend/ams/static to serve the UI.",
            }

    return app
