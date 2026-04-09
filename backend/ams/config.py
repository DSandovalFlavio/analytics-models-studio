"""Application configuration using Pydantic Settings."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

import yaml
from pydantic import Field
from pydantic_settings import BaseSettings


def get_default_data_dir() -> Path:
    """Get the default data directory for AMS."""
    if os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "ams"


class ServerConfig(BaseSettings):
    host: str = "127.0.0.1"
    port: int = 8585
    reload: bool = False


class DbtConfig(BaseSettings):
    project_dir: Optional[str] = None
    profiles_dir: Optional[str] = None
    python_path: Optional[str] = None
    dbt_path: Optional[str] = None
    conda_env: Optional[str] = None      # conda env name or path (e.g. "dbt-env", "C:/Users/x/miniconda3/envs/dbt")
    venv_path: Optional[str] = None       # venv/virtualenv path (e.g. "C:/projects/dbt-venv")


class GitConfig(BaseSettings):
    enabled: bool = True
    default_branch: str = "main"


class SchedulerConfig(BaseSettings):
    max_concurrent_jobs: int = 1
    heartbeat_interval_seconds: int = 60


class StorageConfig(BaseSettings):
    data_dir: str = Field(default_factory=lambda: str(get_default_data_dir()))
    log_retention_days: int = 90


class AMSConfig(BaseSettings):
    """Main application configuration."""

    server: ServerConfig = Field(default_factory=ServerConfig)
    dbt: DbtConfig = Field(default_factory=DbtConfig)
    git: GitConfig = Field(default_factory=GitConfig)
    scheduler: SchedulerConfig = Field(default_factory=SchedulerConfig)
    storage: StorageConfig = Field(default_factory=StorageConfig)

    @property
    def data_path(self) -> Path:
        return Path(self.storage.data_dir).expanduser().resolve()

    @property
    def db_path(self) -> Path:
        return self.data_path / "ams.db"

    @property
    def db_url(self) -> str:
        return f"sqlite+aiosqlite:///{self.db_path}"

    @property
    def logs_path(self) -> Path:
        return self.data_path / "logs"

    @property
    def project_path(self) -> Optional[Path]:
        if self.dbt.project_dir:
            return Path(self.dbt.project_dir).expanduser().resolve()
        return None

    def ensure_directories(self) -> None:
        """Create all necessary directories."""
        self.data_path.mkdir(parents=True, exist_ok=True)
        self.logs_path.mkdir(parents=True, exist_ok=True)

    @classmethod
    def load_from_file(cls, config_path: Path) -> "AMSConfig":
        """Load configuration from a YAML file."""
        if config_path.exists():
            with open(config_path) as f:
                data = yaml.safe_load(f) or {}
            return cls(**data)
        return cls()

    def save_to_file(self, config_path: Path) -> None:
        """Save configuration to a YAML file."""
        config_path.parent.mkdir(parents=True, exist_ok=True)
        data = self.model_dump(mode="json")
        with open(config_path, "w") as f:
            yaml.dump(data, f, default_flow_style=False, sort_keys=False)


# Global config instance — initialized in main.py / cli.py
_config: Optional[AMSConfig] = None


def get_config() -> AMSConfig:
    """Get the global configuration instance."""
    global _config
    if _config is None:
        _config = AMSConfig()
        _config.ensure_directories()
    return _config


def set_config(config: AMSConfig) -> None:
    """Set the global configuration instance."""
    global _config
    _config = config
    _config.ensure_directories()
