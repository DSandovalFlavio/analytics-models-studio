"""Git API router — repository status, sync, branches, commits."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ams.config import get_config
from ams.schemas.system import (
    GitBranchesResponse,
    GitCommitsResponse,
    GitPullResponse,
    GitStatusResponse,
)
from ams.services.git_service import GitService

router = APIRouter(prefix="/api/git", tags=["git"])


def _get_git_service() -> GitService:
    """Get a GitService instance for the configured project directory."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project directory configured")
    return GitService(config.project_path)


@router.get("/status", response_model=GitStatusResponse)
async def get_git_status():
    """Get the current repository status."""
    git = _get_git_service()
    return git.get_status()


@router.post("/pull", response_model=GitPullResponse)
async def pull_repository(branch: str | None = None):
    """Pull latest changes from the remote repository."""
    git = _get_git_service()

    if not git.is_git_repo():
        raise HTTPException(400, "Directory is not a git repository")

    target_branch = branch or git.get_current_branch() or "main"

    result = git.sync_branch(target_branch)

    commit = git.get_last_commit()

    return GitPullResponse(
        success=result.success,
        message=result.output if result.success else result.error,
        commit_sha=commit.sha if commit else None,
    )


@router.get("/branches", response_model=GitBranchesResponse)
async def get_branches():
    """List all available branches."""
    git = _get_git_service()
    branches = git.get_branches()
    current = git.get_current_branch() or "main"
    return GitBranchesResponse(branches=branches, current=current)


@router.get("/commits", response_model=GitCommitsResponse)
async def get_commits(count: int = 10):
    """Get the latest N commits."""
    git = _get_git_service()
    commits = git.get_commits(count=min(count, 50))
    return GitCommitsResponse(commits=commits)
