"""Job model — scheduled dbt tasks."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ams.db.database import Base


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    dbt_command: Mapped[str] = mapped_column(String(50), nullable=False, default="dbt run")
    dbt_args: Mapped[str | None] = mapped_column(Text, nullable=True)
    dbt_select: Mapped[str | None] = mapped_column(String(500), nullable=True)
    dbt_exclude: Mapped[str | None] = mapped_column(String(500), nullable=True)
    git_branch: Mapped[str] = mapped_column(String(255), nullable=False, default="main")
    git_auto_pull: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    cron_expression: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    run_tests_after: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    timeout_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=120)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Relationships
    executions = relationship("Execution", back_populates="job", lazy="selectin")
    env_vars = relationship("JobEnvVar", back_populates="job", lazy="selectin", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<Job(id={self.id}, name={self.name}, active={self.is_active})>"


class JobEnvVar(Base):
    __tablename__ = "job_env_vars"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    job_id: Mapped[str] = mapped_column(String(36), ForeignKey("jobs.id"), nullable=False)
    key: Mapped[str] = mapped_column(String(255), nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    is_secret: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Relationship
    job = relationship("Job", back_populates="env_vars")

    def __repr__(self) -> str:
        return f"<JobEnvVar(job_id={self.job_id}, key={self.key})>"
