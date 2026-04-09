"""Jobs API router — CRUD for scheduled dbt jobs."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import instance_state

from ams.db.database import get_session
from ams.models.job import Job, JobEnvVar
from ams.models.execution import Execution
from ams.schemas.job import (
    JobCreate,
    JobListResponse,
    JobResponse,
    JobTriggerRequest,
    JobUpdate,
    JobEnvVarResponse,
    RecentExecution,
    UpcomingRun,
    UpcomingRunsResponse,
)
from ams.services.executor import ExecutionRequest, get_engine
from ams.services.scheduler import get_scheduler

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


def _mask_secret(env_var: JobEnvVar) -> JobEnvVarResponse:
    """Mask secret values in responses."""
    return JobEnvVarResponse(
        id=env_var.id,
        job_id=env_var.job_id,
        key=env_var.key,
        value="••••••••" if env_var.is_secret else env_var.value,
        is_secret=env_var.is_secret,
    )


def _job_to_response(job: Job) -> JobResponse:
    """Convert a Job model to a JobResponse, including computed fields."""
    scheduler = get_scheduler()
    cron_readable = None
    next_run = None
    if job.cron_expression and job.is_active:
        cron_readable = scheduler.cron_to_readable(job.cron_expression)
        next_run = scheduler.get_next_run(job.id)

    # Get last execution status and recent history
    last_status = None
    recent_execs = []
    # Safely check if 'executions' is loaded in the object state
    if "executions" in instance_state(job).dict:
        if job.executions:
            sorted_execs = sorted(job.executions, key=lambda e: e.created_at, reverse=True)
            if sorted_execs:
                last_status = sorted_execs[0].status
                
            # Grab up to 5 most recent
            for ex in sorted_execs[:5]:
                recent_execs.append(
                    RecentExecution(
                        id=ex.id,
                        status=ex.status,
                        created_at=ex.created_at,
                        duration_secs=ex.duration_secs,
                    )
                )

    return JobResponse(
        id=job.id,
        name=job.name,
        description=job.description,
        dbt_command=job.dbt_command,
        dbt_args=job.dbt_args,
        dbt_select=job.dbt_select,
        dbt_exclude=job.dbt_exclude,
        git_branch=job.git_branch,
        git_auto_pull=job.git_auto_pull,
        cron_expression=job.cron_expression,
        cron_readable=cron_readable,
        is_active=job.is_active,
        run_tests_after=job.run_tests_after,
        timeout_minutes=job.timeout_minutes,
        created_at=job.created_at,
        updated_at=job.updated_at,
        env_vars=[_mask_secret(ev) for ev in job.env_vars] if "env_vars" in instance_state(job).dict and job.env_vars else [],
        last_execution_status=last_status,
        recent_executions=recent_execs,
        next_run_at=next_run,
    )


@router.get("/upcoming", response_model=UpcomingRunsResponse)
async def list_upcoming_runs(session: AsyncSession = Depends(get_session)):
    """Calculate and return the top 10 upcoming scheduled runs across all active jobs."""
    result = await session.execute(
        select(Job).where(Job.deleted_at.is_(None), Job.is_active.is_(True))
    )
    jobs = result.scalars().all()
    
    scheduler = get_scheduler()
    upcoming = []
    
    for job in jobs:
        if job.cron_expression:
            next_runs = scheduler.get_next_runs(job.cron_expression, count=5)
            for run_dt in next_runs:
                upcoming.append(UpcomingRun(job_id=job.id, job_name=job.name, run_at=run_dt))
                
    # Sort chronologically
    upcoming.sort(key=lambda x: x.run_at)
    
    return UpcomingRunsResponse(runs=upcoming[:10])


@router.get("", response_model=JobListResponse)
async def list_jobs(session: AsyncSession = Depends(get_session)):
    """List all active (non-deleted) jobs."""
    result = await session.execute(
        select(Job)
        .options(selectinload(Job.env_vars), selectinload(Job.executions))
        .where(Job.deleted_at.is_(None))
        .order_by(Job.created_at.desc())
    )
    jobs = result.scalars().all()
    return JobListResponse(
        jobs=[_job_to_response(j) for j in jobs],
        total=len(jobs),
    )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(data: JobCreate, session: AsyncSession = Depends(get_session)):
    """Create a new job."""
    # Validate cron expression
    scheduler = get_scheduler()
    if data.cron_expression and not scheduler.validate_cron(data.cron_expression):
        raise HTTPException(400, "Invalid cron expression")

    # Check for duplicate name
    existing = await session.execute(
        select(Job).where(Job.name == data.name, Job.deleted_at.is_(None))
    )
    if existing.scalar_one_or_none():
        raise HTTPException(409, f"A job named '{data.name}' already exists")

    job = Job(
        id=str(uuid.uuid4()),
        name=data.name,
        description=data.description,
        dbt_command=data.dbt_command,
        dbt_args=data.dbt_args,
        dbt_select=data.dbt_select,
        dbt_exclude=data.dbt_exclude,
        git_branch=data.git_branch,
        git_auto_pull=data.git_auto_pull,
        cron_expression=data.cron_expression,
        is_active=data.is_active,
        run_tests_after=data.run_tests_after,
        timeout_minutes=data.timeout_minutes,
    )

    # Add env vars
    for ev in data.env_vars:
        job.env_vars.append(JobEnvVar(
            id=str(uuid.uuid4()),
            job_id=job.id,
            key=ev.key,
            value=ev.value,
            is_secret=ev.is_secret,
        ))

    session.add(job)
    await session.flush()

    # Register with scheduler if active
    if job.is_active and job.cron_expression:
        scheduler.add_job(job.id, job.cron_expression)

    return _job_to_response(job)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(job_id: str, session: AsyncSession = Depends(get_session)):
    """Get a specific job by ID."""
    result = await session.execute(
        select(Job)
        .options(selectinload(Job.env_vars), selectinload(Job.executions))
        .where(Job.id == job_id, Job.deleted_at.is_(None))
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(404, "Job not found")
    return _job_to_response(job)


@router.put("/{job_id}", response_model=JobResponse)
async def update_job(
    job_id: str, data: JobUpdate, session: AsyncSession = Depends(get_session)
):
    """Update an existing job."""
    result = await session.execute(
        select(Job)
        .options(selectinload(Job.env_vars), selectinload(Job.executions))
        .where(Job.id == job_id, Job.deleted_at.is_(None))
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(404, "Job not found")

    scheduler = get_scheduler()

    # Validate cron if being updated
    if data.cron_expression is not None and data.cron_expression and not scheduler.validate_cron(data.cron_expression):
        raise HTTPException(400, "Invalid cron expression")

    # Update fields
    update_data = data.model_dump(exclude_unset=True, exclude={"env_vars"})
    for key, value in update_data.items():
        setattr(job, key, value)

    job.updated_at = datetime.now(timezone.utc)

    # Update env vars if provided
    if data.env_vars is not None:
        # Remove old env vars
        for ev in list(job.env_vars):
            await session.delete(ev)
        job.env_vars.clear()
        # Add new ones
        for ev in data.env_vars:
            job.env_vars.append(JobEnvVar(
                id=str(uuid.uuid4()),
                job_id=job.id,
                key=ev.key,
                value=ev.value,
                is_secret=ev.is_secret,
            ))

    await session.flush()

    # Update scheduler
    scheduler.remove_job(job.id)
    if job.is_active and job.cron_expression:
        scheduler.add_job(job.id, job.cron_expression)

    return _job_to_response(job)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job(job_id: str, session: AsyncSession = Depends(get_session)):
    """Soft delete a job (preserves execution history)."""
    result = await session.execute(
        select(Job).where(Job.id == job_id, Job.deleted_at.is_(None))
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(404, "Job not found")

    job.deleted_at = datetime.now(timezone.utc)
    job.is_active = False
    await session.flush()

    # Remove from scheduler
    get_scheduler().remove_job(job.id)


@router.post("/{job_id}/duplicate", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_job(job_id: str, session: AsyncSession = Depends(get_session)):
    """Duplicate an existing job."""
    result = await session.execute(
        select(Job)
        .options(selectinload(Job.env_vars), selectinload(Job.executions))
        .where(Job.id == job_id, Job.deleted_at.is_(None))
    )
    original = result.scalar_one_or_none()
    if not original:
        raise HTTPException(404, "Job not found")

    new_job = Job(
        id=str(uuid.uuid4()),
        name=f"{original.name} (copy)",
        description=original.description,
        dbt_command=original.dbt_command,
        dbt_args=original.dbt_args,
        dbt_select=original.dbt_select,
        dbt_exclude=original.dbt_exclude,
        git_branch=original.git_branch,
        git_auto_pull=original.git_auto_pull,
        cron_expression=original.cron_expression,
        is_active=False,  # Start deactivated
        run_tests_after=original.run_tests_after,
        timeout_minutes=original.timeout_minutes,
    )

    for ev in original.env_vars:
        new_job.env_vars.append(JobEnvVar(
            id=str(uuid.uuid4()),
            job_id=new_job.id,
            key=ev.key,
            value=ev.value,
            is_secret=ev.is_secret,
        ))

    session.add(new_job)
    await session.flush()

    return _job_to_response(new_job)


@router.post("/{job_id}/trigger", response_model=dict)
async def trigger_job(
    job_id: str,
    data: Optional[JobTriggerRequest] = None,
    session: AsyncSession = Depends(get_session),
):
    """Manually trigger a job execution."""
    result = await session.execute(
        select(Job)
        .options(selectinload(Job.env_vars))
        .where(Job.id == job_id, Job.deleted_at.is_(None))
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(404, "Job not found")

    # Build execution
    execution_id = str(uuid.uuid4())
    dbt_args = job.dbt_args or ""
    if data:
        if data.full_refresh:
            dbt_args += " --full-refresh"
        if data.override_args:
            dbt_args += f" {data.override_args}"

    # Create execution record in DB
    execution = Execution(
        id=execution_id,
        job_id=job.id,
        status="pending",
        trigger_type="manual",
        git_branch=job.git_branch,
        dbt_command_full=f"{job.dbt_command} {dbt_args}".strip(),
    )
    session.add(execution)
    await session.flush()

    # Build env vars dict
    env_vars = {}
    for ev in job.env_vars:
        env_vars[ev.key] = ev.value

    # Submit to execution engine
    request = ExecutionRequest(
        execution_id=execution_id,
        job_id=job.id,
        job_name=job.name,
        dbt_command=job.dbt_command,
        dbt_args=dbt_args.strip(),
        dbt_select=job.dbt_select or "",
        dbt_exclude=job.dbt_exclude or "",
        git_branch=job.git_branch,
        git_auto_pull=job.git_auto_pull,
        timeout_minutes=job.timeout_minutes,
        env_vars=env_vars,
        run_tests_after=job.run_tests_after,
        trigger_type="manual",
    )

    get_engine().submit(request)

    return {"execution_id": execution_id, "status": "queued", "message": "Job queued for execution"}
