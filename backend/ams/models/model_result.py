"""ModelResult — per-model execution results parsed from run_results.json."""

from __future__ import annotations

import uuid

from sqlalchemy import Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ams.db.database import Base


class ModelResult(Base):
    __tablename__ = "model_results"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    execution_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("executions.id"), nullable=False
    )
    unique_id: Mapped[str] = mapped_column(
        String(500), nullable=False
    )  # e.g., model.my_project.stg_orders
    model_name: Mapped[str] = mapped_column(String(255), nullable=False)
    resource_type: Mapped[str] = mapped_column(
        String(50), nullable=False, default="model"
    )  # model, test, seed, snapshot
    status: Mapped[str] = mapped_column(
        String(20), nullable=False
    )  # pass, fail, error, skip, warn
    execution_time_secs: Mapped[float | None] = mapped_column(Float, nullable=True)
    rows_affected: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    adapter_response_code: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Relationship
    execution = relationship("Execution", back_populates="model_results")

    def __repr__(self) -> str:
        return f"<ModelResult(model={self.model_name}, status={self.status})>"
