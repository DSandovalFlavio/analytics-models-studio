"""Git service — interact with git CLI for repo management."""

from __future__ import annotations

import os
import re
import subprocess
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Optional

from ams.schemas.system import GitCommit, GitStatusResponse


@dataclass
class GitResult:
    success: bool
    output: str
    error: str = ""


class GitService:
    """Manages git operations via subprocess calls to the git CLI."""

    def __init__(self, repo_path: str | Path):
        self.repo_path = Path(repo_path).resolve()

    def _run_git(self, args: list[str], timeout: int = 30) -> GitResult:
        """Execute a git command in the repo directory."""
        cmd = ["git"] + args
        try:
            result = subprocess.run(
                cmd,
                cwd=str(self.repo_path),
                capture_output=True,
                text=True,
                timeout=timeout,
                shell=(os.name == "nt"),
                env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
            )
            return GitResult(
                success=result.returncode == 0,
                output=result.stdout.strip(),
                error=result.stderr.strip(),
            )
        except subprocess.TimeoutExpired:
            return GitResult(success=False, output="", error="Git command timed out")
        except FileNotFoundError:
            return GitResult(success=False, output="", error="Git not found in PATH")

    def is_git_repo(self) -> bool:
        """Check if the path is a git repository."""
        result = self._run_git(["rev-parse", "--is-inside-work-tree"])
        return result.success and result.output == "true"

    def get_current_branch(self) -> Optional[str]:
        """Get the current branch name."""
        result = self._run_git(["rev-parse", "--abbrev-ref", "HEAD"])
        return result.output if result.success else None

    def get_remote_url(self) -> Optional[str]:
        """Get the origin remote URL."""
        result = self._run_git(["remote", "get-url", "origin"])
        return result.output if result.success else None

    def get_last_commit(self) -> Optional[GitCommit]:
        """Get the latest commit info."""
        fmt = "%H|%h|%s|%an|%aI"
        result = self._run_git(["log", "-1", f"--format={fmt}"])
        if not result.success or not result.output:
            return None
        parts = result.output.split("|", 4)
        if len(parts) < 5:
            return None
        return GitCommit(
            sha=parts[0],
            short_sha=parts[1],
            message=parts[2],
            author=parts[3],
            date=datetime.fromisoformat(parts[4]),
        )

    def get_status(self) -> GitStatusResponse:
        """Get comprehensive repository status."""
        is_repo = self.is_git_repo()
        if not is_repo:
            return GitStatusResponse(is_git_repo=False)

        branch = self.get_current_branch()
        remote_url = self.get_remote_url()
        last_commit = self.get_last_commit()

        # Check if working tree is clean
        status_result = self._run_git(["status", "--porcelain"])
        is_clean = status_result.success and not status_result.output

        # Check ahead/behind
        ahead, behind = 0, 0
        if branch:
            ab_result = self._run_git(
                ["rev-list", "--left-right", "--count", f"HEAD...origin/{branch}"]
            )
            if ab_result.success and ab_result.output:
                parts = ab_result.output.split()
                if len(parts) == 2:
                    ahead, behind = int(parts[0]), int(parts[1])

        return GitStatusResponse(
            is_git_repo=True,
            remote_url=remote_url,
            current_branch=branch,
            last_commit=last_commit,
            is_clean=is_clean,
            ahead=ahead,
            behind=behind,
            has_remote=remote_url is not None,
        )

    def fetch(self) -> GitResult:
        """Fetch from origin."""
        return self._run_git(["fetch", "origin"], timeout=60)

    def checkout(self, branch: str) -> GitResult:
        """Checkout a specific branch."""
        return self._run_git(["checkout", branch])

    def pull(self, branch: Optional[str] = None) -> GitResult:
        """Pull from origin."""
        args = ["pull", "origin"]
        if branch:
            args.append(branch)
        return self._run_git(args, timeout=120)

    def get_branches(self) -> list[str]:
        """List all branches (local + remote)."""
        result = self._run_git(["branch", "-a", "--format=%(refname:short)"])
        if not result.success:
            return []
        branches = set()
        for line in result.output.splitlines():
            line = line.strip()
            if line.startswith("origin/"):
                line = line[7:]  # Remove "origin/" prefix
            if line and line != "HEAD":
                branches.add(line)
        return sorted(branches)

    def get_commits(self, count: int = 10) -> list[GitCommit]:
        """Get the last N commits."""
        fmt = "%H|%h|%s|%an|%aI"
        result = self._run_git(["log", f"-{count}", f"--format={fmt}"])
        if not result.success:
            return []
        commits = []
        for line in result.output.splitlines():
            parts = line.split("|", 4)
            if len(parts) >= 5:
                commits.append(
                    GitCommit(
                        sha=parts[0],
                        short_sha=parts[1],
                        message=parts[2],
                        author=parts[3],
                        date=datetime.fromisoformat(parts[4]),
                    )
                )
        return commits

    def sync_branch(self, branch: str) -> GitResult:
        """Full sync: fetch → checkout → pull. Returns the result of the pull."""
        fetch_result = self.fetch()
        if not fetch_result.success:
            return GitResult(
                success=False,
                output=fetch_result.output,
                error=f"Fetch failed: {fetch_result.error}",
            )

        checkout_result = self.checkout(branch)
        if not checkout_result.success:
            return GitResult(
                success=False,
                output=checkout_result.output,
                error=f"Checkout failed: {checkout_result.error}",
            )

        pull_result = self.pull(branch)
        return pull_result

    def get_current_sha(self) -> Optional[str]:
        """Get the current HEAD commit SHA."""
        result = self._run_git(["rev-parse", "HEAD"])
        return result.output if result.success else None
