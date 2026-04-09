"""Setup API — Handles onboarding, adapter installation, and Git setup."""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel

from ams.config import get_config, set_config
from ams.services.dbt_detector import detect_environment
from ams.services.crypto import encrypt_file, encrypt_string

router = APIRouter(prefix="/api/setup", tags=["setup"])


class InstallAdapterRequest(BaseModel):
    adapter_name: str


class GitSetupRequest(BaseModel):
    is_new_project: bool
    url: Optional[str] = None
    token: Optional[str] = None
    project_name: Optional[str] = None


@router.get("/status")
async def get_setup_status():
    """Returns the current configuration status of the AMS instance."""
    config = get_config()
    env = detect_environment()
    
    is_configured = config.project_path is not None and config.project_path.exists()
    
    return {
        "is_configured": is_configured,
        "project_dir": str(config.project_path) if config.project_path else None,
        "dbt_installed": env.dbt_path is not None,
        "dbt_version": env.dbt_version,
        "adapters": [a.name for a in env.dbt_adapters],
        "git_installed": env.git_path is not None,
    }


@router.post("/install-adapter")
async def install_adapter(req: InstallAdapterRequest):
    """Installs a dbt adapter via pip."""
    env = detect_environment()
    python_exe = sys.executable or env.python_path
    if not python_exe:
        raise HTTPException(500, "Python executable not found")

    pkg_name = f"dbt-{req.adapter_name}"
    cmd = [python_exe, "-m", "pip", "install", pkg_name]
    
    try:
        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await process.communicate()
        
        if process.returncode != 0:
            raise HTTPException(500, f"Failed to install {pkg_name}: {stderr.decode()}")
            
        return {"success": True, "message": f"Successfully installed {pkg_name}"}
    except Exception as e:
        raise HTTPException(500, str(e))


@router.post("/credentials/bigquery")
async def setup_bigquery(
    project_id: str = Form(...),
    dataset: str = Form(...),
    keyfile: UploadFile = File(...),
):
    """Saves BigQuery service account JSON, encrypts it, and generates profiles.yml."""
    config = get_config()
    creds_dir = config.data_path / "credentials"
    creds_dir.mkdir(parents=True, exist_ok=True)
    
    # Save the keyfile
    safe_filename = f"bq_{datetime.now().strftime('%Y%m%d%H%M%S')}.json"
    key_path = creds_dir / safe_filename
    
    try:
        content = await keyfile.read()
        with open(key_path, "wb") as f:
            f.write(content)
            
        # Encrypt the file at rest
        encrypt_file(key_path)
    except Exception as e:
        raise HTTPException(500, f"Failed to save key file: {e}")
        
    # Assume the user's project is in the data dir for now if they are onboarding
    if not config.project_path:
        # Default project path
        default_dbt_path = config.data_path / "dbt_project"
        default_dbt_path.mkdir(exist_ok=True)
        config.dbt.project_dir = str(default_dbt_path)
        set_config(config)
        config.save_to_file(config.data_path / "ams.config.yaml")

    profile_name = "ams_bq_profile"
    
    # Create a basic profiles.yml
    profiles_content = f"""
{profile_name}:
  target: dev
  outputs:
    dev:
      type: bigquery
      method: service-account
      project: {project_id}
      dataset: {dataset}
      threads: 4
      keyfile: {key_path}
"""
    
    profile_path = config.project_path / "profiles.yml"
    with open(profile_path, "w") as f:
        f.write(profiles_content.strip())
        
    return {
        "success": True,
        "message": "BigQuery configured successfully.",
        "keyfile_path": str(key_path),
        "profiles_path": str(profile_path)
    }


@router.post("/git")
async def setup_git(req: GitSetupRequest):
    """Clones an existing repo or initializes a new dbt project."""
    env = detect_environment()
    config = get_config()
    
    if req.is_new_project:
        if not req.project_name:
            raise HTTPException(400, "Project name required for new project")
            
        target_dir = config.data_path / req.project_name
        if target_dir.exists():
            raise HTTPException(400, f"Directory {target_dir} already exists")
            
        # Run dbt init
        if not env.dbt_path:
            raise HTTPException(500, "dbt executable not found")
            
        # dbt init is interactive, we can bypass it by creating a minimal dbt_project.yml
        target_dir.mkdir(parents=True)
        with open(target_dir / "dbt_project.yml", "w") as f:
            f.write(f"name: '{req.project_name}'\nversion: '1.0.0'\nconfig-version: 2\nprofile: '{req.project_name}'\n")
        
        # Git init
        if env.git_path:
            subprocess.run([env.git_path, "init"], cwd=target_dir)
            
        config.dbt.project_dir = str(target_dir)
        set_config(config)
        config.save_to_file(config.data_path.parent / "ams.config.yaml") # Root config
        
        return {"success": True, "message": "Created new dbt project", "path": str(target_dir)}
        
    else:
        # Clone repo
        if not req.url:
            raise HTTPException(400, "URL required to clone")
            
        clone_url = req.url
        if req.token:
            # Inject token securely for https cloning (Note: this modifies memory url)
            if "https://" in clone_url:
                clone_url = clone_url.replace("https://", f"https://x-access-token:{req.token}@")
                
            # Encrypt token to save for later use
            encrypted_token = encrypt_string(req.token)
            # Store it somewhere securely... (e.g. env vars in config)
            
        # Extract project name from repo url
        repo_name = req.url.split("/")[-1].replace(".git", "")
        target_dir = config.data_path / repo_name
        
        if target_dir.exists():
            # If it's not empty, fail
            if any(target_dir.iterdir()):
                raise HTTPException(400, "Target directory is not empty")
        
        if not env.git_path:
            raise HTTPException(500, "Git executable not found")
            
        process = await asyncio.create_subprocess_exec(
            env.git_path, "clone", clone_url, str(target_dir),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await process.communicate()
        
        if process.returncode != 0:
            raise HTTPException(500, f"Failed to clone repo: {stderr.decode()}")
            
        config.dbt.project_dir = str(target_dir)
        set_config(config)
        
        return {"success": True, "message": "Successfully cloned repository", "path": str(target_dir)}
