"""Execution model — records of dbt command runs."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ams.db.database import Base


class Execution(Base):
    __tablename__ = "executions"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    job_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("jobs.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )  # pending, running, success, error, cancelled
    trigger_type: Mapped[str] = mapped_column(
        String(20), nullable=False, default="manual"
    )  # scheduled, manual

    git_branch: Mapped[str | None] = mapped_column(String(255), nullable=True)
    git_commit_sha: Mapped[str | None] = mapped_column(String(40), nullable=True)
    git_commit_msg: Mapped[str | None] = mapped_column(Text, nullable=True)
    git_commit_author: Mapped[str | None] = mapped_column(String(255), nullable=True)

    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    duration_secs: Mapped[float | None] = mapped_column(Float, nullable=True)

    log_file_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    dbt_command_full: Mapped[str | None] = mapped_column(Text, nullable=True)

    models_total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    models_success: Mapped[int | None] = mapped_column(Integer, nullable=True)
    models_error: Mapped[int | None] = mapped_column(Integer, nullable=True)
    models_skipped: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    dbt_version: Mapped[str | None] = mapped_column(String(20), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    job = relationship("Job", back_populates="executions")
    model_results = relationship(
        "ModelResult", back_populates="execution", lazy="selectin", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Execution(id={self.id}, job_id={self.job_id}, status={self.status})>"
