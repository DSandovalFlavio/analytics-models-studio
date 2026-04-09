"""Main API router — aggregates all sub-routers."""

from fastapi import APIRouter

from ams.api.jobs import router as jobs_router
from ams.api.executions import router as executions_router
from ams.api.git import router as git_router
from ams.api.system import router as system_router
from ams.api.ws import router as ws_router
from ams.api.dashboard import router as dashboard_router
from ams.api.lineage import router as lineage_router
from ams.api.lineage_views import router as lineage_views_router
from ams.api.catalog import router as catalog_router
from ams.api.freshness import router as freshness_router
from ams.api.setup import router as setup_router

api_router = APIRouter()

api_router.include_router(jobs_router)
api_router.include_router(executions_router)
api_router.include_router(git_router)
api_router.include_router(system_router)
api_router.include_router(ws_router)
api_router.include_router(dashboard_router)
api_router.include_router(lineage_router)
api_router.include_router(lineage_views_router)
api_router.include_router(catalog_router)
api_router.include_router(freshness_router)
api_router.include_router(setup_router)
