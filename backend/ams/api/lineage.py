"""Lineage API — parse dbt manifest.json and return DAG structure for visualization."""

from __future__ import annotations

import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ams.config import get_config

router = APIRouter(prefix="/api/lineage", tags=["lineage"])


# ─── Schemas ─────────────────────────────────────────────

class DagNode(BaseModel):
    id: str
    name: str
    resource_type: str       # model, source, seed, test, snapshot, exposure, metric
    package_name: str = ""
    schema_name: str = ""
    materialization: str = ""
    path: str = ""
    description: str = ""
    tags: list[str] = []
    raw_code: str = ""
    compiled_code: str = ""
    depends_on_count: int = 0
    depended_by_count: int = 0


class DagEdge(BaseModel):
    source: str
    target: str


class DagMetadata(BaseModel):
    total_nodes: int
    total_edges: int
    generated_at: Optional[str] = None
    dbt_version: Optional[str] = None
    project_name: Optional[str] = None


class DagResponse(BaseModel):
    nodes: list[DagNode]
    edges: list[DagEdge]
    metadata: DagMetadata


# ─── Manifest Parser ────────────────────────────────────

def _parse_manifest(manifest_path: Path) -> DagResponse:
    """Parse a dbt manifest.json into a DAG structure."""
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    nodes_dict: dict[str, DagNode] = {}
    edges: list[DagEdge] = []

    # Extract metadata
    metadata = manifest.get("metadata", {})
    generated_at = metadata.get("generated_at")
    dbt_version = metadata.get("dbt_version")
    project_name = metadata.get("project_name")

    # --- Process nodes (models, seeds, snapshots, tests) ---
    for unique_id, node_data in manifest.get("nodes", {}).items():
        resource_type = node_data.get("resource_type", "")

        # Skip analysis, operation, and rpc nodes
        if resource_type in ("analysis", "operation", "rpc_call", "sql_operation"):
            continue

        config = node_data.get("config", {})
        materialization = config.get("materialized", "") if isinstance(config, dict) else ""

        dag_node = DagNode(
            id=unique_id,
            name=node_data.get("name", ""),
            resource_type=resource_type,
            package_name=node_data.get("package_name", ""),
            schema_name=node_data.get("schema", ""),
            materialization=materialization,
            path=node_data.get("original_file_path", node_data.get("path", "")),
            description=node_data.get("description", ""),
            tags=node_data.get("tags", []),
            raw_code=node_data.get("raw_code") or node_data.get("raw_sql") or "",
            compiled_code=node_data.get("compiled_code") or node_data.get("compiled_sql") or "",
        )
        nodes_dict[unique_id] = dag_node

    # --- Process sources ---
    for unique_id, source_data in manifest.get("sources", {}).items():
        dag_node = DagNode(
            id=unique_id,
            name=f"{source_data.get('source_name', '')}.{source_data.get('name', '')}",
            resource_type="source",
            package_name=source_data.get("package_name", ""),
            schema_name=source_data.get("schema", ""),
            materialization="",
            path=source_data.get("original_file_path", source_data.get("path", "")),
            description=source_data.get("description", ""),
            tags=source_data.get("tags", []),
        )
        nodes_dict[unique_id] = dag_node

    # --- Process exposures ---
    for unique_id, exposure_data in manifest.get("exposures", {}).items():
        dag_node = DagNode(
            id=unique_id,
            name=exposure_data.get("name", ""),
            resource_type="exposure",
            package_name=exposure_data.get("package_name", ""),
            path=exposure_data.get("original_file_path", ""),
            description=exposure_data.get("description", ""),
            tags=exposure_data.get("tags", []),
        )
        nodes_dict[unique_id] = dag_node

    # --- Process metrics ---
    for unique_id, metric_data in manifest.get("metrics", {}).items():
        dag_node = DagNode(
            id=unique_id,
            name=metric_data.get("name", ""),
            resource_type="metric",
            package_name=metric_data.get("package_name", ""),
            path=metric_data.get("original_file_path", ""),
            description=metric_data.get("description", ""),
            tags=metric_data.get("tags", []),
        )
        nodes_dict[unique_id] = dag_node

    # --- Build edges from parent_map (most reliable) ---
    parent_map = manifest.get("parent_map", {})
    child_map = manifest.get("child_map", {})

    for child_id, parent_ids in parent_map.items():
        if child_id not in nodes_dict:
            continue
        for parent_id in parent_ids:
            if parent_id in nodes_dict:
                edges.append(DagEdge(source=parent_id, target=child_id))

    # If no parent_map, fall back to depends_on in nodes
    if not parent_map:
        for unique_id, node_data in {**manifest.get("nodes", {}), **manifest.get("exposures", {}), **manifest.get("metrics", {})}.items():
            if unique_id not in nodes_dict:
                continue
            deps = node_data.get("depends_on", {}).get("nodes", [])
            for dep_id in deps:
                if dep_id in nodes_dict:
                    edges.append(DagEdge(source=dep_id, target=unique_id))

    # Count dependencies
    for edge in edges:
        if edge.target in nodes_dict:
            nodes_dict[edge.target].depends_on_count += 1
        if edge.source in nodes_dict:
            nodes_dict[edge.source].depended_by_count += 1

    return DagResponse(
        nodes=list(nodes_dict.values()),
        edges=edges,
        metadata=DagMetadata(
            total_nodes=len(nodes_dict),
            total_edges=len(edges),
            generated_at=generated_at,
            dbt_version=dbt_version,
            project_name=project_name,
        ),
    )


# ─── Endpoints ───────────────────────────────────────────

@router.get("/dag", response_model=DagResponse)
async def get_dag():
    """Parse the dbt manifest.json and return DAG structure."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    manifest_path = config.project_path / "target" / "manifest.json"
    if not manifest_path.exists():
        raise HTTPException(
            404,
            "manifest.json not found. Run 'dbt parse' or click 'Parse Project' to generate it.",
        )

    try:
        return _parse_manifest(manifest_path)
    except json.JSONDecodeError as e:
        raise HTTPException(500, f"Failed to parse manifest.json: {e}")
    except Exception as e:
        raise HTTPException(500, f"Error reading manifest: {e}")


@router.post("/parse")
async def parse_dbt_project():
    """Run 'dbt parse' to generate/update the manifest.json."""
    config = get_config()
    if not config.project_path:
        raise HTTPException(400, "No dbt project configured")

    # Build execution environment (respects conda_env / venv_path config)
    env = {**os.environ}

    if config.dbt.conda_env:
        from ams.services.dbt_detector import get_conda_env_paths, build_conda_env
        paths = get_conda_env_paths(config.dbt.conda_env)
        if paths.get("python_path"):
            conda_prefix = str(Path(paths["python_path"]).parent)
            if os.name != "nt":
                conda_prefix = str(Path(paths["python_path"]).parent.parent)
            env = build_conda_env(conda_prefix)
    elif config.dbt.venv_path:
        venv = Path(config.dbt.venv_path)
        if venv.is_dir():
            bin_dir = str(venv / "Scripts") if os.name == "nt" else str(venv / "bin")
            env["PATH"] = bin_dir + os.pathsep + env.get("PATH", "")
            env["VIRTUAL_ENV"] = str(venv)
            env.pop("PYTHONHOME", None)

    if config.dbt.profiles_dir:
        env["DBT_PROFILES_DIR"] = str(Path(config.dbt.profiles_dir).expanduser())

    try:
        result = subprocess.run(
            ["dbt", "parse"],
            cwd=str(config.project_path),
            capture_output=True,
            text=True,
            timeout=120,
            env=env,
            shell=(os.name == "nt"),
        )
        if result.returncode == 0:
            return {"success": True, "message": "Project parsed successfully. manifest.json updated."}
        else:
            error_msg = result.stderr or result.stdout or "Unknown error"
            return {"success": False, "message": error_msg}
    except FileNotFoundError:
        raise HTTPException(404, "dbt not found. Ensure dbt-core is installed in your configured environment.")
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "dbt parse timed out after 2 minutes")
