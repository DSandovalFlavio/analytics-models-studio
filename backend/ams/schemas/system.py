"""Git and System schemas for API responses."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel


# --- Git Schemas ---

class GitCommit(BaseModel):
    sha: str
    short_sha: str
    message: str
    author: str
    date: datetime


class GitStatusResponse(BaseModel):
    is_git_repo: bool
    remote_url: Optional[str] = None
    current_branch: Optional[str] = None
    last_commit: Optional[GitCommit] = None
    is_clean: bool = True
    ahead: int = 0
    behind: int = 0
    has_remote: bool = False


class GitBranchesResponse(BaseModel):
    branches: list[str]
    current: str


class GitPullResponse(BaseModel):
    success: bool
    message: str
    commit_sha: Optional[str] = None
    files_changed: int = 0


class GitCommitsResponse(BaseModel):
    commits: list[GitCommit]


# --- System Schemas ---

class DbtAdapterInfo(BaseModel):
    name: str
    version: str


class SystemInfoResponse(BaseModel):
    os_name: str
    os_version: str
    python_path: str
    python_version: str
    dbt_path: Optional[str] = None
    dbt_version: Optional[str] = None
    dbt_adapters: list[DbtAdapterInfo] = []
    git_path: Optional[str] = None
    git_version: Optional[str] = None
    project_dir: Optional[str] = None
    project_name: Optional[str] = None
    profiles_dir: Optional[str] = None
    ams_version: str
    ams_data_dir: str
    conda_available: bool = False
    conda_version: Optional[str] = None
    active_env_type: Optional[str] = None
    active_env_name: Optional[str] = None
    configured_conda_env: Optional[str] = None
    configured_venv_path: Optional[str] = None


class HealthResponse(BaseModel):
    status: str = "ok"
    version: str
    uptime_seconds: float
    db_connected: bool
    dbt_available: bool
    git_available: bool


# --- Settings Schemas ---

class EnvVarCreate(BaseModel):
    key: str
    value: str
    is_secret: bool = False


class EnvVarResponse(BaseModel):
    key: str
    value: str
    is_secret: bool

    model_config = {"from_attributes": True}


class SettingsResponse(BaseModel):
    project_dir: Optional[str]
    profiles_dir: Optional[str]
    default_git_branch: str
    max_concurrent_jobs: int
    log_retention_days: int


class DbtProjectInfo(BaseModel):
    name: str
    version: Optional[str]
    profile: str
    model_paths: list[str]
    test_paths: list[str]
    seed_paths: list[str]
    snapshot_paths: list[str]
    target_path: str
    models_count: int = 0
    tests_count: int = 0
    seeds_count: int = 0
    snapshots_count: int = 0


class ProfilesInfo(BaseModel):
    profiles_dir: str
    profile_name: Optional[str] = None
    targets: list[str] = []
    default_target: Optional[str] = None
    adapter_type: Optional[str] = None


class CondaEnvResponse(BaseModel):
    name: str
    path: str
    python_version: Optional[str] = None
    has_dbt: bool = False
    dbt_version: Optional[str] = None
    is_active: bool = False


class CondaEnvsListResponse(BaseModel):
    conda_available: bool
    conda_version: Optional[str] = None
    environments: list[CondaEnvResponse] = []
