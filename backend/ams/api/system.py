"""System API router — health check, system info, dbt project inspection, conda envs."""

from __future__ import annotations

import time

import yaml
from fastapi import APIRouter, HTTPException
from pathlib import Path

from ams import __version__
from ams.config import get_config
from ams.schemas.system import (
    CondaEnvResponse,
    CondaEnvsListResponse,
    DbtAdapterInfo,
    DbtProjectInfo,
    HealthResponse,
    ProfilesInfo,
    SettingsResponse,
    SystemInfoResponse,
)
from ams.services.dbt_detector import detect_environment, detect_conda

router = APIRouter(prefix="/api/system", tags=["system"])

_start_time = time.time()


@router.get("/health", response_model=HealthResponse)
async def health_check():
    """Basic health check endpoint."""
    config = get_config()
    env = detect_environment(
        python_path=config.dbt.python_path,
        dbt_path=config.dbt.dbt_path,
    )
    return HealthResponse(
        status="ok",
        version=__version__,
        uptime_seconds=round(time.time() - _start_time, 1),
        db_connected=config.db_path.exists(),
        dbt_available=env.dbt_path is not None,
        git_available=env.git_path is not None,
    )


@router.get("/info", response_model=SystemInfoResponse)
async def get_system_info():
    """Get detailed system information."""
    config = get_config()
    env = detect_environment(
        python_path=config.dbt.python_path,
        dbt_path=config.dbt.dbt_path,
    )

    project_name = None
    if config.project_path:
        dbt_project_file = config.project_path / "dbt_project.yml"
        if dbt_project_file.exists():
            try:
                with open(dbt_project_file) as f:
                    project_data = yaml.safe_load(f)
                project_name = project_data.get("name")
            except Exception:
                pass

    return SystemInfoResponse(
        os_name=env.os_name,
        os_version=env.os_version,
        python_path=env.python_path,
        python_version=env.python_version,
        dbt_path=env.dbt_path,
        dbt_version=env.dbt_version,
        dbt_adapters=[DbtAdapterInfo(name=a.name, version=a.version) for a in env.dbt_adapters],
        git_path=env.git_path,
        git_version=env.git_version,
        project_dir=str(config.project_path) if config.project_path else None,
        project_name=project_name,
        profiles_dir=config.dbt.profiles_dir,
        ams_version=__version__,
        ams_data_dir=str(config.data_path),
        conda_available=env.conda_available,
        conda_version=env.conda_version,
        active_env_type=env.active_env_type,
        active_env_name=env.active_env_name,
        configured_conda_env=config.dbt.conda_env,
        configured_venv_path=config.dbt.venv_path,
    )


@router.get("/conda-envs", response_model=CondaEnvsListResponse)
async def list_conda_envs():
    """List all available conda environments with their dbt status."""
    available, version, envs = detect_conda()
    return CondaEnvsListResponse(
        conda_available=available,
        conda_version=version,
        environments=[
            CondaEnvResponse(
                name=e.name,
                path=e.path,
                python_version=e.python_version,
                has_dbt=e.has_dbt,
                dbt_version=e.dbt_version,
                is_active=e.is_active,
            )
            for e in envs
        ],
    )


@router.get("/dbt-project", response_model=DbtProjectInfo)
async def get_dbt_project_info():
    """Inspect the dbt project configuration."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project directory configured")

    project_file = config.project_path / "dbt_project.yml"
    if not project_file.exists():
        raise HTTPException(404, "dbt_project.yml not found in project directory")

    try:
        with open(project_file) as f:
            data = yaml.safe_load(f)
    except Exception as e:
        raise HTTPException(500, f"Failed to parse dbt_project.yml: {e}")

    model_paths = data.get("model-paths", data.get("source-paths", ["models"]))
    test_paths = data.get("test-paths", ["tests"])
    seed_paths = data.get("seed-paths", data.get("data-paths", ["seeds"]))
    snapshot_paths = data.get("snapshot-paths", ["snapshots"])
    target_path = data.get("target-path", "target")

    def count_sql_files(paths: list[str]) -> int:
        count = 0
        for p in paths:
            full = config.project_path / p
            if full.exists():
                count += len(list(full.rglob("*.sql")))
        return count

    return DbtProjectInfo(
        name=data.get("name", "unknown"),
        version=str(data.get("version", "")),
        profile=data.get("profile", ""),
        model_paths=model_paths,
        test_paths=test_paths,
        seed_paths=seed_paths,
        snapshot_paths=snapshot_paths,
        target_path=target_path,
        models_count=count_sql_files(model_paths),
        tests_count=count_sql_files(test_paths),
        seeds_count=len(list((config.project_path / seed_paths[0]).rglob("*.csv"))) if seed_paths else 0,
        snapshots_count=count_sql_files(snapshot_paths),
    )


@router.get("/profiles", response_model=ProfilesInfo)
async def get_profiles():
    """View profiles.yml information (read-only)."""
    config = get_config()
    profiles_dir = config.dbt.profiles_dir or str(Path.home() / ".dbt")
    profiles_file = Path(profiles_dir) / "profiles.yml"

    if not profiles_file.exists():
        return ProfilesInfo(profiles_dir=profiles_dir)

    try:
        with open(profiles_file) as f:
            data = yaml.safe_load(f) or {}
    except Exception:
        return ProfilesInfo(profiles_dir=profiles_dir)

    # Find the profile based on dbt_project.yml
    profile_name = None
    if config.project_path:
        project_file = config.project_path / "dbt_project.yml"
        if project_file.exists():
            try:
                with open(project_file) as f:
                    project_data = yaml.safe_load(f)
                profile_name = project_data.get("profile")
            except Exception:
                pass

    targets = []
    default_target = None
    adapter_type = None

    if profile_name and profile_name in data:
        profile = data[profile_name]
        if isinstance(profile, dict):
            default_target = profile.get("target")
            outputs = profile.get("outputs", {})
            if isinstance(outputs, dict):
                targets = list(outputs.keys())
                for target_config in outputs.values():
                    if isinstance(target_config, dict):
                        adapter_type = target_config.get("type")
                        break

    return ProfilesInfo(
        profiles_dir=profiles_dir,
        profile_name=profile_name,
        targets=targets,
        default_target=default_target,
        adapter_type=adapter_type,
    )


@router.get("/settings", response_model=SettingsResponse)
async def get_settings():
    """Get current application settings."""
    config = get_config()
    return SettingsResponse(
        project_dir=str(config.project_path) if config.project_path else None,
        profiles_dir=config.dbt.profiles_dir,
        default_git_branch=config.git.default_branch,
        max_concurrent_jobs=config.scheduler.max_concurrent_jobs,
        log_retention_days=config.storage.log_retention_days,
    )
