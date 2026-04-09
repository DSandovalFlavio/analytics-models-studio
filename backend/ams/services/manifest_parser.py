"""Enhanced manifest parser — extracts columns, tests, and rich metadata for the Data Catalog."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class ColumnInfo:
    name: str
    description: str = ""
    data_type: str = ""
    tests: list[str] = field(default_factory=list)


@dataclass
class CatalogModel:
    unique_id: str
    name: str
    resource_type: str
    package_name: str = ""
    schema_name: str = ""
    database: str = ""
    materialization: str = ""
    path: str = ""
    description: str = ""
    tags: list[str] = field(default_factory=list)
    columns: list[ColumnInfo] = field(default_factory=list)
    tests: list[str] = field(default_factory=list)  # test unique_ids
    test_count: int = 0
    depends_on: list[str] = field(default_factory=list)
    depended_by: list[str] = field(default_factory=list)
    raw_code: str = ""
    compiled_code: str = ""
    owner: str = ""


@dataclass
class TestInfo:
    unique_id: str
    name: str
    test_type: str  # generic, singular
    model_unique_id: str = ""
    model_name: str = ""
    column_name: str = ""
    severity: str = "ERROR"
    status: str = ""  # will be filled from model_results
    tags: list[str] = field(default_factory=list)


@dataclass
class CatalogData:
    models: list[CatalogModel] = field(default_factory=list)
    tests: list[TestInfo] = field(default_factory=list)
    total_models: int = 0
    models_with_tests: int = 0
    models_with_descriptions: int = 0
    total_columns: int = 0
    documented_columns: int = 0


def parse_manifest_for_catalog(project_dir: str | Path) -> Optional[CatalogData]:
    """Parse manifest.json to extract rich catalog data including columns and tests."""
    target_dir = Path(project_dir) / "target"
    manifest_file = target_dir / "manifest.json"

    if not manifest_file.exists():
        return None

    try:
        with open(manifest_file, "r", encoding="utf-8") as f:
            manifest = json.load(f)
    except (json.JSONDecodeError, IOError):
        return None

    models_dict: dict[str, CatalogModel] = {}
    tests_list: list[TestInfo] = []
    test_to_model: dict[str, list[str]] = {}  # test_id -> [model_ids]

    # --- Parse nodes (models, seeds, snapshots) ---
    for unique_id, node_data in manifest.get("nodes", {}).items():
        resource_type = node_data.get("resource_type", "")

        if resource_type == "test":
            # Parse test info
            test_name = node_data.get("name", "")
            test_type = node_data.get("test_metadata", {}).get("name", "singular") if node_data.get("test_metadata") else "singular"
            column_name = node_data.get("column_name", "") or node_data.get("test_metadata", {}).get("kwargs", {}).get("column_name", "")
            severity = node_data.get("config", {}).get("severity", "ERROR")

            # Find which model this test depends on
            deps = node_data.get("depends_on", {}).get("nodes", [])
            model_id = ""
            model_name = ""
            for dep in deps:
                if dep.startswith("model.") or dep.startswith("source.") or dep.startswith("seed."):
                    model_id = dep
                    model_name = dep.split(".")[-1]
                    break

            test_info = TestInfo(
                unique_id=unique_id,
                name=test_name,
                test_type=test_type,
                model_unique_id=model_id,
                model_name=model_name,
                column_name=column_name,
                severity=severity,
                tags=node_data.get("tags", []),
            )
            tests_list.append(test_info)

            if model_id:
                test_to_model.setdefault(model_id, []).append(unique_id)
            continue

        if resource_type in ("analysis", "operation", "rpc_call", "sql_operation"):
            continue

        config = node_data.get("config", {})
        materialization = config.get("materialized", "") if isinstance(config, dict) else ""

        # Parse columns
        columns = []
        columns_data = node_data.get("columns", {})
        for col_name, col_data in columns_data.items():
            col_tests = []
            # Tests will be linked later
            columns.append(ColumnInfo(
                name=col_name,
                description=col_data.get("description", ""),
                data_type=col_data.get("data_type", col_data.get("type", "")),
                tests=col_tests,
            ))

        model = CatalogModel(
            unique_id=unique_id,
            name=node_data.get("name", ""),
            resource_type=resource_type,
            package_name=node_data.get("package_name", ""),
            schema_name=node_data.get("schema", ""),
            database=node_data.get("database", ""),
            materialization=materialization,
            path=node_data.get("original_file_path", node_data.get("path", "")),
            description=node_data.get("description", ""),
            tags=node_data.get("tags", []),
            columns=columns,
            depends_on=node_data.get("depends_on", {}).get("nodes", []),
            raw_code=node_data.get("raw_code") or node_data.get("raw_sql") or "",
            compiled_code=node_data.get("compiled_code") or node_data.get("compiled_sql") or "",
            owner=node_data.get("config", {}).get("meta", {}).get("owner", ""),
        )
        models_dict[unique_id] = model

    # --- Parse sources ---
    for unique_id, source_data in manifest.get("sources", {}).items():
        columns = []
        for col_name, col_data in source_data.get("columns", {}).items():
            columns.append(ColumnInfo(
                name=col_name,
                description=col_data.get("description", ""),
                data_type=col_data.get("data_type", ""),
            ))

        model = CatalogModel(
            unique_id=unique_id,
            name=f"{source_data.get('source_name', '')}.{source_data.get('name', '')}",
            resource_type="source",
            package_name=source_data.get("package_name", ""),
            schema_name=source_data.get("schema", ""),
            database=source_data.get("database", ""),
            path=source_data.get("original_file_path", ""),
            description=source_data.get("description", ""),
            tags=source_data.get("tags", []),
            columns=columns,
        )
        models_dict[unique_id] = model

    # --- Link tests to models ---
    for model_id, test_ids in test_to_model.items():
        if model_id in models_dict:
            models_dict[model_id].tests = test_ids
            models_dict[model_id].test_count = len(test_ids)

    # Link column tests
    for test in tests_list:
        if test.model_unique_id in models_dict and test.column_name:
            model = models_dict[test.model_unique_id]
            for col in model.columns:
                if col.name.lower() == test.column_name.lower():
                    col.tests.append(test.test_type or test.name)

    # --- Build depended_by via child_map ---
    child_map = manifest.get("child_map", {})
    for parent_id, child_ids in child_map.items():
        if parent_id in models_dict:
            models_dict[parent_id].depended_by = [
                cid for cid in child_ids
                if cid in models_dict and not cid.startswith("test.")
            ]

    # --- Compute stats ---
    all_models = [m for m in models_dict.values() if m.resource_type in ("model", "seed", "snapshot")]
    total_models = len(all_models)
    models_with_tests = sum(1 for m in all_models if m.test_count > 0)
    models_with_desc = sum(1 for m in all_models if m.description.strip())
    total_columns = sum(len(m.columns) for m in models_dict.values())
    documented_columns = sum(
        sum(1 for c in m.columns if c.description.strip())
        for m in models_dict.values()
    )

    return CatalogData(
        models=list(models_dict.values()),
        tests=tests_list,
        total_models=total_models,
        models_with_tests=models_with_tests,
        models_with_descriptions=models_with_desc,
        total_columns=total_columns,
        documented_columns=documented_columns,
    )
