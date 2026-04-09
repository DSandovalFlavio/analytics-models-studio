"""Catalog API — Model Explorer, Test Coverage, Performance Analytics."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func, desc, case, Integer
from sqlalchemy.ext.asyncio import AsyncSession

from ams.config import get_config
from ams.db.database import get_session
from ams.models.model_result import ModelResult
from ams.models.execution import Execution
from ams.services.manifest_parser import parse_manifest_for_catalog

router = APIRouter(prefix="/api/catalog", tags=["catalog"])


# ─── Schemas ─────────────────────────────────────────────

class ColumnResponse(BaseModel):
    name: str
    description: Optional[str] = ""
    data_type: Optional[str] = ""
    tests: list[str] = []


class CatalogModelResponse(BaseModel):
    unique_id: str
    name: str
    resource_type: str
    package_name: str = ""
    schema_name: str = ""
    database: str = ""
    materialization: str = ""
    path: str = ""
    description: str = ""
    tags: list[str] = []
    columns: list[ColumnResponse] = []
    test_count: int = 0
    depends_on_count: int = 0
    depended_by_count: int = 0
    raw_code: str = ""
    compiled_code: str = ""
    owner: str = ""


class CatalogListResponse(BaseModel):
    models: list[CatalogModelResponse]
    total: int
    total_models: int = 0
    models_with_tests: int = 0
    models_with_descriptions: int = 0
    total_columns: int = 0
    documented_columns: int = 0


class TestResponse(BaseModel):
    unique_id: str
    name: str
    test_type: str
    model_unique_id: str = ""
    model_name: str = ""
    column_name: str = ""
    severity: str = "ERROR"
    tags: list[str] = []
    last_status: str = ""
    last_execution_time: Optional[float] = None


class QualitySummary(BaseModel):
    total_models: int = 0
    models_with_tests: int = 0
    test_coverage_pct: float = 0.0
    total_tests: int = 0
    tests_passing: int = 0
    tests_failing: int = 0
    tests_warning: int = 0
    models_with_descriptions: int = 0
    doc_coverage_pct: float = 0.0
    total_columns: int = 0
    documented_columns: int = 0
    column_doc_pct: float = 0.0
    untested_models: list[str] = []
    tests: list[TestResponse] = []


class PerformancePoint(BaseModel):
    execution_id: str
    execution_time_secs: float
    status: str
    date: str
    rows_affected: Optional[int] = None


class PerformanceResponse(BaseModel):
    unique_id: str
    model_name: str
    points: list[PerformancePoint] = []
    avg_time: float = 0.0
    max_time: float = 0.0
    min_time: float = 0.0
    total_runs: int = 0


class SlowestModel(BaseModel):
    unique_id: str
    model_name: str
    avg_time: float
    max_time: float
    total_runs: int


class ExecutionStatusItem(BaseModel):
    unique_id: str
    status: str
    execution_time_secs: Optional[float] = None


# ─── Endpoints ───────────────────────────────────────────

@router.get("/models", response_model=CatalogListResponse)
async def list_catalog_models(
    resource_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    tag: Optional[str] = Query(None),
    has_tests: Optional[bool] = Query(None),
):
    """List all models with rich metadata for the Data Catalog."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "Project directory not configured")
        
    catalog = parse_manifest_for_catalog(config.project_path)
    if not catalog:
        raise HTTPException(404, "No manifest.json found. Parse the dbt project first.")

    models = catalog.models

    # Filters
    if resource_type:
        models = [m for m in models if m.resource_type == resource_type]
    if search:
        q = search.lower()
        models = [m for m in models if q in m.name.lower() or q in m.description.lower()]
    if tag:
        models = [m for m in models if tag in m.tags]
    if has_tests is not None:
        models = [m for m in models if (m.test_count > 0) == has_tests]

    responses = []
    for m in models:
        responses.append(CatalogModelResponse(
            unique_id=m.unique_id,
            name=m.name,
            resource_type=m.resource_type,
            package_name=m.package_name,
            schema_name=m.schema_name,
            database=m.database,
            materialization=m.materialization,
            path=m.path,
            description=m.description,
            tags=m.tags,
            columns=[ColumnResponse(name=c.name, description=c.description, data_type=c.data_type, tests=c.tests) for c in m.columns],
            test_count=m.test_count,
            depends_on_count=len(m.depends_on),
            depended_by_count=len(m.depended_by),
            raw_code=m.raw_code,
            compiled_code=m.compiled_code,
            owner=m.owner,
        ))

    return CatalogListResponse(
        models=responses,
        total=len(responses),
        total_models=catalog.total_models,
        models_with_tests=catalog.models_with_tests,
        models_with_descriptions=catalog.models_with_descriptions,
        total_columns=catalog.total_columns,
        documented_columns=catalog.documented_columns,
    )


@router.get("/quality", response_model=QualitySummary)
async def get_quality_summary(
    session: AsyncSession = Depends(get_session),
):
    """Get test coverage summary and test status from last execution."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "Project directory not configured")
        
    catalog = parse_manifest_for_catalog(config.project_path)
    if not catalog:
        raise HTTPException(404, "No manifest.json found.")

    # Get last execution ID
    last_exec = await session.execute(
        select(Execution.id).where(Execution.status.in_(["success", "error"])).order_by(desc(Execution.created_at)).limit(1)
    )
    last_exec_id = last_exec.scalar_one_or_none()

    # Get test results from last execution
    test_statuses: dict[str, tuple[str, float]] = {}
    tests_passing = 0
    tests_failing = 0
    tests_warning = 0

    if last_exec_id:
        results = await session.execute(
            select(ModelResult).where(
                ModelResult.execution_id == last_exec_id,
                ModelResult.resource_type == "test",
            )
        )
        for mr in results.scalars().all():
            test_statuses[mr.unique_id] = (mr.status, mr.execution_time_secs or 0.0)
            if mr.status == "pass":
                tests_passing += 1
            elif mr.status in ("fail", "error"):
                tests_failing += 1
            elif mr.status == "warn":
                tests_warning += 1

    # Build test responses
    test_responses = []
    for t in catalog.tests:
        status_info = test_statuses.get(t.unique_id, ("", None))
        test_responses.append(TestResponse(
            unique_id=t.unique_id,
            name=t.name,
            test_type=t.test_type,
            model_unique_id=t.model_unique_id,
            model_name=t.model_name,
            column_name=t.column_name,
            severity=t.severity,
            tags=t.tags,
            last_status=status_info[0],
            last_execution_time=status_info[1],
        ))

    # Untested models
    all_model_names = [m.name for m in catalog.models if m.resource_type in ("model", "seed", "snapshot") and m.test_count == 0]

    coverage_pct = (catalog.models_with_tests / catalog.total_models * 100) if catalog.total_models > 0 else 0
    doc_pct = (catalog.models_with_descriptions / catalog.total_models * 100) if catalog.total_models > 0 else 0
    col_doc_pct = (catalog.documented_columns / catalog.total_columns * 100) if catalog.total_columns > 0 else 0

    return QualitySummary(
        total_models=catalog.total_models,
        models_with_tests=catalog.models_with_tests,
        test_coverage_pct=round(coverage_pct, 1),
        total_tests=len(catalog.tests),
        tests_passing=tests_passing,
        tests_failing=tests_failing,
        tests_warning=tests_warning,
        models_with_descriptions=catalog.models_with_descriptions,
        doc_coverage_pct=round(doc_pct, 1),
        total_columns=catalog.total_columns,
        documented_columns=catalog.documented_columns,
        column_doc_pct=round(col_doc_pct, 1),
        untested_models=all_model_names[:50],
        tests=test_responses,
    )


@router.get("/models/{unique_id}/performance", response_model=PerformanceResponse)
async def get_model_performance(
    unique_id: str,
    limit: int = Query(30, ge=1, le=100),
    session: AsyncSession = Depends(get_session),
):
    """Get execution time history for a specific model."""
    result = await session.execute(
        select(
            ModelResult.execution_id,
            ModelResult.execution_time_secs,
            ModelResult.status,
            ModelResult.rows_affected,
            Execution.created_at,
        )
        .join(Execution, ModelResult.execution_id == Execution.id)
        .where(ModelResult.unique_id == unique_id)
        .order_by(desc(Execution.created_at))
        .limit(limit)
    )

    rows = result.all()
    if not rows:
        return PerformanceResponse(unique_id=unique_id, model_name=unique_id.split(".")[-1])

    points = []
    times = []
    for row in reversed(rows):
        t = row.execution_time_secs or 0.0
        times.append(t)
        points.append(PerformancePoint(
            execution_id=row.execution_id,
            execution_time_secs=t,
            status=row.status,
            date=row.created_at.isoformat() if row.created_at else "",
            rows_affected=row.rows_affected,
        ))

    return PerformanceResponse(
        unique_id=unique_id,
        model_name=unique_id.split(".")[-1],
        points=points,
        avg_time=round(sum(times) / len(times), 2) if times else 0,
        max_time=round(max(times), 2) if times else 0,
        min_time=round(min(times), 2) if times else 0,
        total_runs=len(times),
    )


@router.get("/performance/slowest", response_model=list[SlowestModel])
async def get_slowest_models(
    limit: int = Query(20, ge=1, le=50),
    session: AsyncSession = Depends(get_session),
):
    """Get the slowest models by average execution time."""
    result = await session.execute(
        select(
            ModelResult.unique_id,
            ModelResult.model_name,
            func.avg(ModelResult.execution_time_secs).label("avg_time"),
            func.max(ModelResult.execution_time_secs).label("max_time"),
            func.count().label("total_runs"),
        )
        .where(ModelResult.resource_type == "model")
        .group_by(ModelResult.unique_id, ModelResult.model_name)
        .order_by(desc("avg_time"))
        .limit(limit)
    )

    return [
        SlowestModel(
            unique_id=row.unique_id,
            model_name=row.model_name,
            avg_time=round(row.avg_time or 0, 2),
            max_time=round(row.max_time or 0, 2),
            total_runs=row.total_runs,
        )
        for row in result.all()
    ]


@router.get("/execution-status", response_model=list[ExecutionStatusItem])
async def get_execution_status_overlay(
    session: AsyncSession = Depends(get_session),
):
    """Get the last execution status for each model (for DAG overlay)."""
    # Get the last completed execution
    last_exec = await session.execute(
        select(Execution.id)
        .where(Execution.status.in_(["success", "error"]))
        .order_by(desc(Execution.created_at))
        .limit(1)
    )
    exec_id = last_exec.scalar_one_or_none()
    if not exec_id:
        return []

    results = await session.execute(
        select(ModelResult.unique_id, ModelResult.status, ModelResult.execution_time_secs)
        .where(ModelResult.execution_id == exec_id)
    )

    return [
        ExecutionStatusItem(
            unique_id=row.unique_id,
            status=row.status,
            execution_time_secs=row.execution_time_secs,
        )
        for row in results.all()
    ]


@router.get("/calendar-heatmap")
async def get_calendar_heatmap(
    days: int = Query(90, ge=7, le=365),
    session: AsyncSession = Depends(get_session),
):
    """Get daily execution heatmap data for the calendar view."""
    from datetime import datetime, timedelta, timezone

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    result = await session.execute(
        select(
            func.date(Execution.created_at).label("date"),
            func.count().label("total"),
            func.sum(case((Execution.status == "success", 1), else_=0)).label("success"),
            func.sum(case((Execution.status == "error", 1), else_=0)).label("errors"),
        )
        .where(Execution.created_at >= cutoff)
        .group_by(func.date(Execution.created_at))
        .order_by("date")
    )

    days_data = []
    for row in result.all():
        days_data.append({
            "date": str(row.date),
            "total": row.total or 0,
            "success": row.success or 0,
            "errors": row.errors or 0,
        })

    return {"days": days_data}
