"""API router for managing Lineage Views."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ams.db.database import get_session
from ams.models.lineage_view import LineageView
from pydantic import BaseModel
from typing import List

router = APIRouter(prefix="/api/lineage/views", tags=["lineage_views"])


class LineageViewCreate(BaseModel):
    name: str
    state_json: str

class LineageViewResponse(LineageViewCreate):
    id: str


@router.get("", response_model=List[LineageViewResponse])
async def get_lineage_views(db: AsyncSession = Depends(get_session)):
    """Get all saved lineage views."""
    stmt = select(LineageView).order_by(LineageView.created_at.desc())
    result = await db.execute(stmt)
    views = result.scalars().all()
    
    return [
        {
            "id": v.id,
            "name": v.name,
            "state_json": v.state_json,
        }
        for v in views
    ]

@router.post("", response_model=LineageViewResponse)
async def create_lineage_view(view: LineageViewCreate, db: AsyncSession = Depends(get_session)):
    """Create a new lineage view state."""
    db_view = LineageView(
        name=view.name,
        state_json=view.state_json,
    )
    db.add(db_view)
    await db.commit()
    await db.refresh(db_view)
    
    return {
        "id": db_view.id,
        "name": db_view.name,
        "state_json": db_view.state_json,
    }


@router.delete("/{view_id}")
async def delete_lineage_view(view_id: str, db: AsyncSession = Depends(get_session)):
    """Delete a saved lineage view."""
    db_view = await db.get(LineageView, view_id)
    if not db_view:
        raise HTTPException(status_code=404, detail="Lineage View not found")
        
    await db.delete(db_view)
    await db.commit()
    return {"message": "Lineage View deleted successfully"}
