"""Job schemas for API request/response validation."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class JobEnvVarCreate(BaseModel):
    key: str
    value: str
    is_secret: bool = False


class JobEnvVarResponse(BaseModel):
    id: str
    job_id: str
    key: str
    value: str  # Will be masked if is_secret
    is_secret: bool

    model_config = {"from_attributes": True}


class JobCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    dbt_command: str = Field(default="dbt run", pattern=r"^dbt\s+(run|test|build|seed|snapshot|run-operation)$")
    dbt_args: Optional[str] = None
    dbt_select: Optional[str] = None
    dbt_exclude: Optional[str] = None
    git_branch: str = "main"
    git_auto_pull: bool = True
    cron_expression: Optional[str] = None
    is_active: bool = True
    run_tests_after: bool = False
    timeout_minutes: int = Field(default=120, ge=1, le=1440)
    env_vars: list[JobEnvVarCreate] = []


class JobUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    dbt_command: Optional[str] = Field(None, pattern=r"^dbt\s+(run|test|build|seed|snapshot|run-operation)$")
    dbt_args: Optional[str] = None
    dbt_select: Optional[str] = None
    dbt_exclude: Optional[str] = None
    git_branch: Optional[str] = None
    git_auto_pull: Optional[bool] = None
    cron_expression: Optional[str] = None
    is_active: Optional[bool] = None
    run_tests_after: Optional[bool] = None
    timeout_minutes: Optional[int] = Field(None, ge=1, le=1440)
    env_vars: Optional[list[JobEnvVarCreate]] = None


class RecentExecution(BaseModel):
    id: str
    status: str
    created_at: datetime
    duration_secs: Optional[float] = None


class JobResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    dbt_command: str
    dbt_args: Optional[str]
    dbt_select: Optional[str]
    dbt_exclude: Optional[str]
    git_branch: str
    git_auto_pull: bool
    cron_expression: Optional[str]
    cron_readable: Optional[str] = None  # Computed field
    is_active: bool
    run_tests_after: bool
    timeout_minutes: int
    created_at: datetime
    updated_at: datetime
    env_vars: list[JobEnvVarResponse] = []
    last_execution_status: Optional[str] = None  # Computed
    recent_executions: list[RecentExecution] = []  # Computed
    next_run_at: Optional[datetime] = None  # Computed

    model_config = {"from_attributes": True}


class JobTriggerRequest(BaseModel):
    """Request to manually trigger a job."""
    override_args: Optional[str] = None  # Extra args to append
    full_refresh: bool = False


class JobListResponse(BaseModel):
    jobs: list[JobResponse]
    total: int


class UpcomingRun(BaseModel):
    job_id: str
    job_name: str
    run_at: datetime


class UpcomingRunsResponse(BaseModel):
    runs: list[UpcomingRun]
