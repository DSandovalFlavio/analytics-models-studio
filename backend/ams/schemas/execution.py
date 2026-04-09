"""Execution schemas for API request/response validation."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class ModelResultResponse(BaseModel):
    id: str
    execution_id: str
    unique_id: str
    model_name: str
    resource_type: str
    status: str
    execution_time_secs: Optional[float]
    rows_affected: Optional[int]
    error_message: Optional[str]

    model_config = {"from_attributes": True}


class ExecutionResponse(BaseModel):
    id: str
    job_id: str
    job_name: Optional[str] = None  # Computed from join
    status: str
    trigger_type: str
    git_branch: Optional[str]
    git_commit_sha: Optional[str]
    git_commit_msg: Optional[str]
    git_commit_author: Optional[str]
    started_at: Optional[datetime]
    finished_at: Optional[datetime]
    duration_secs: Optional[float]
    log_file_path: Optional[str]
    dbt_command_full: Optional[str]
    models_total: Optional[int]
    models_success: Optional[int]
    models_error: Optional[int]
    models_skipped: Optional[int]
    error_summary: Optional[str]
    dbt_version: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class ExecutionDetailResponse(ExecutionResponse):
    model_results: list[ModelResultResponse] = []


class ExecutionListResponse(BaseModel):
    executions: list[ExecutionResponse]
    total: int
    page: int
    page_size: int


class ExecutionTriggerRequest(BaseModel):
    dbt_command: str = "dbt run"
    dbt_args: Optional[str] = None
    dbt_select: Optional[str] = None
    dbt_exclude: Optional[str] = None


class QueueItem(BaseModel):
    execution_id: str
    job_id: str
    job_name: str
    position: int
    status: str  # queued, running
    queued_at: datetime


class QueueResponse(BaseModel):
    items: list[QueueItem]
    running: Optional[QueueItem] = None
