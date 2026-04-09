"""Executions API router — history, details, logs, cancel."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ams.db.database import get_session
from ams.models.execution import Execution
from ams.models.model_result import ModelResult
from ams.models.job import Job
from ams.schemas.execution import (
    ExecutionDetailResponse,
    ExecutionListResponse,
    ExecutionResponse,
    ModelResultResponse,
    QueueResponse,
    QueueItem,
)
from ams.services.executor import get_engine

router = APIRouter(prefix="/api/executions", tags=["executions"])


@router.get("", response_model=ExecutionListResponse)
async def list_executions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    job_id: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
):
    """List executions with pagination and filtering."""
    query = select(Execution).order_by(Execution.created_at.desc())

    if status:
        query = query.where(Execution.status == status)
    if job_id:
        query = query.where(Execution.job_id == job_id)

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await session.execute(count_query)
    total = total_result.scalar() or 0

    # Paginate
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await session.execute(query)
    executions = result.scalars().all()

    # Enrich with job names
    responses = []
    for exec_ in executions:
        job_result = await session.execute(select(Job.name).where(Job.id == exec_.job_id))
        job_name = job_result.scalar_one_or_none()

        resp = ExecutionResponse.model_validate(exec_)
        resp.job_name = job_name
        responses.append(resp)

    return ExecutionListResponse(
        executions=responses,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{execution_id}", response_model=ExecutionDetailResponse)
async def get_execution(
    execution_id: str,
    session: AsyncSession = Depends(get_session),
):
    """Get full execution details including model results."""
    result = await session.execute(
        select(Execution).where(Execution.id == execution_id)
    )
    execution = result.scalar_one_or_none()
    if not execution:
        raise HTTPException(404, "Execution not found")

    # Get job name
    job_result = await session.execute(select(Job.name).where(Job.id == execution.job_id))
    job_name = job_result.scalar_one_or_none()

    # Get model results
    mr_result = await session.execute(
        select(ModelResult)
        .where(ModelResult.execution_id == execution_id)
        .order_by(ModelResult.execution_time_secs.desc())
    )
    model_results = mr_result.scalars().all()

    resp = ExecutionDetailResponse.model_validate(execution)
    resp.job_name = job_name
    resp.model_results = [ModelResultResponse.model_validate(mr) for mr in model_results]

    return resp


@router.get("/{execution_id}/log")
async def get_execution_log(
    execution_id: str,
    session: AsyncSession = Depends(get_session),
):
    """Get the full log file content for an execution."""
    result = await session.execute(
        select(Execution.log_file_path).where(Execution.id == execution_id)
    )
    log_path = result.scalar_one_or_none()
    if not log_path:
        raise HTTPException(404, "Log file not found")

    from pathlib import Path
    log_file = Path(log_path)
    if not log_file.exists():
        raise HTTPException(404, "Log file no longer exists on disk")

    content = log_file.read_text(encoding="utf-8", errors="replace")
    return {"execution_id": execution_id, "log": content}


@router.get("/{execution_id}/models", response_model=list[ModelResultResponse])
async def get_execution_models(
    execution_id: str,
    status: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
):
    """Get model results for an execution."""
    query = (
        select(ModelResult)
        .where(ModelResult.execution_id == execution_id)
        .order_by(ModelResult.execution_time_secs.desc())
    )
    if status:
        query = query.where(ModelResult.status == status)

    result = await session.execute(query)
    models = result.scalars().all()
    return [ModelResultResponse.model_validate(m) for m in models]


@router.delete("/{execution_id}/cancel")
async def cancel_execution(execution_id: str):
    """Cancel a running or queued execution."""
    engine = get_engine()
    success = engine.cancel(execution_id)
    if not success:
        raise HTTPException(404, "Execution not found or not cancellable")
    return {"message": "Execution cancelled", "execution_id": execution_id}


@router.get("/queue/status", response_model=QueueResponse)
async def get_queue_status():
    """Get the current execution queue status."""
    engine = get_engine()
    items = engine.get_queue()

    running = None
    queued = []
    for item in items:
        qi = QueueItem(
            execution_id=item["execution_id"],
            job_id=item["job_id"],
            job_name=item["job_name"],
            position=item["position"],
            status=item["status"],
            queued_at=item.get("queued_at", ""),
        )
        if item["status"] == "running":
            running = qi
        else:
            queued.append(qi)

    return QueueResponse(items=queued, running=running)
