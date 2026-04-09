<p align="center">
  <strong>Analytics Models Studio (AMS)</strong><br>
  <em>Open-source, self-hosted orchestrator for dbt Core pipelines</em>
</p>

<p align="center">
  <a href="#-installation"><img src="https://img.shields.io/badge/python-3.10+-blue?logo=python&logoColor=white" alt="Python 3.10+"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"></a>
  <a href="#-installation"><img src="https://img.shields.io/badge/version-0.1.0-orange" alt="Version 0.1.0"></a>
  <a href="#-installation"><img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-lightgrey" alt="Cross-platform"></a>
</p>

---

**Analytics Models Studio** is a modern, self-hosted GUI that brings scheduling, monitoring, observability, and data cataloging to your **dbt Core** projects — no cloud dependency required.

Install it with `pip`, point it at your dbt project, and get a full-featured web platform to orchestrate your data transformation pipelines.

```bash
pip install analytics-models-studio
ams serve --port 8585
```

---

## 📑 Table of Contents

- [Features](#-features)
- [Installation](#-installation)
- [Quick Start](#-quick-start)
- [CLI Reference](#-cli-reference)
- [Configuration](#%EF%B8%8F-configuration)
- [Architecture](#-architecture)
- [Requirements](#-requirements)
- [Troubleshooting](#-troubleshooting)
- [License](#-license)

---

## ✨ Features

### 📅 Advanced Job Scheduling

Create and manage cron-based dbt jobs through an intuitive UI — no crontab editing or Airflow DAGs needed.

- **Cron expressions**: Schedule any dbt command using standard 5-field cron syntax (`0 2 * * *`) or use the visual dropdown builder.
- **Multiple dbt commands**: `dbt run`, `dbt build`, `dbt test`, `dbt seed`, `dbt snapshot`, or any custom dbt command.
- **Model selection**: Use `--select` and `--exclude` flags to target specific models, tags, or paths (e.g., `tag:daily`, `+stg_orders+`).
- **Auto-Git pull**: Enable automatic `git fetch → checkout → pull` before each execution to always run the latest code.
- **Branch targeting**: Specify which Git branch to checkout per job (e.g., `main`, `production`, `feature/new-models`).
- **Post-run tests**: Automatically run `dbt test` after a successful `dbt run` if configured.
- **Timeout protection**: Set per-job timeout limits (default: 120 minutes) to prevent runaway processes.
- **Job-level environment variables**: Define custom env vars per job, with support for secrets (encrypted values).
- **Pause / Resume**: Temporarily disable a job's schedule without deleting it.

---

### 📊 Real-Time Execution Monitoring

Watch your dbt pipelines execute live — logs stream directly into your browser as they happen.

- **WebSocket log streaming**: Real-time, line-by-line log output via WebSocket (`/ws/logs/{execution_id}`).
- **Global event feed**: Receive instant notifications when jobs are queued, started, or finished (`/ws/events`).
- **Execution queue**: Visual queue showing the currently running job and all pending jobs.
- **Cancel running jobs**: Stop any in-progress execution from the UI — cross-platform process termination (SIGTERM/taskkill).
- **Granular model results**: After each execution, see per-model status (✅ pass, ❌ fail, ⏭️ skip, ⚠️ warn), execution time, and rows affected.
- **Execution history**: Full log of every execution with status, duration, trigger type (scheduled vs. manual), Git commit info, and dbt version used.
- **Log persistence**: All execution logs are persisted to disk with automatic date-based organization (`logs/YYYY-MM-DD/exec_*.log`).

---

### 🕸️ Interactive Lineage Explorer

Visualize your entire dbt project as an interactive Directed Acyclic Graph (DAG).

- **Full manifest parsing**: Reads `manifest.json` to display models, sources, seeds, snapshots, tests, exposures, and metrics.
- **Interactive React Flow graph**: Pan, zoom, and drag nodes across the canvas. Auto-layout via Dagre algorithm.
- **Resource type filtering**: Toggle visibility by type — show only models, hide tests, isolate sources, etc.
- **Search & highlight**: Find any node by name instantly and center the viewport on it.
- **Node detail panel**: Click any node to inspect its SQL code (raw + compiled), description, tags, schema, materialization, and dependency counts.
- **Execution overlay**: Color DAG nodes by their last execution status (green = pass, red = fail, gray = not run).
- **Saved Views**: Save named sub-graph configurations (e.g., "Finance Pipeline", "Staging Models") for quick access.
- **Export as image**: Download the current graph view as a PNG/SVG image.

---

### 📖 Centralized Data Catalog

Browse your data warehouse schema with a searchable, filterable data dictionary.

- **Column-level metadata**: View every column's name, data type, description, and applied dbt tests.
- **SQL code viewer**: Side-by-side raw vs. compiled SQL with syntax highlighting.
- **Test coverage summary**: See which models have tests, which don't, and overall test coverage percentage.
- **Documentation coverage**: Track how many models and columns have descriptions defined.
- **Quality scores**: At-a-glance metrics — test coverage %, documentation coverage %, column documentation %.
- **Filterable model list**: Filter by resource type, tags, test status, or free-text search.
- **Performance analytics**: View execution time trends per model — avg, min, max duration across historical runs.
- **Slowest models ranking**: Identify bottleneck models sorted by average execution time.

---

### 📈 Comprehensive Dashboard

A productivity hub that surfaces the most important metrics at a glance.

- **14-day execution trend chart**: Visualize daily success/error/cancelled counts over the last 2 weeks.
- **Success rate metrics**: 24-hour and 7-day success rates calculated in real-time from execution data.
- **Active jobs counter**: See how many jobs are currently active vs. total configured.
- **Live running indicator**: Know immediately if any job is currently executing.
- **Average & longest run times**: 7-day performance averages and peak durations.
- **Calendar view**: Browse scheduled runs in list, week, and fullscreen month views.
- **dbt Docs integration**: Generate and serve `dbt docs` directly from the AMS interface.

---

### 🔀 Git Integration

Full Git awareness built into every part of the platform.

- **Repository status**: View current branch, remote URL, ahead/behind counts, and working tree status.
- **Branch listing**: See all local and remote branches.
- **Commit history**: Browse the last N commits (SHA, message, author, date).
- **Auto sync before runs**: Configure jobs to automatically `fetch → checkout → pull` before executing.
- **Commit tracking**: Every execution records the exact Git commit SHA, message, and author at the time of run.

---

### 🌡️ Source Freshness Monitoring

Keep track of how fresh your source data is.

- **Run freshness checks**: Execute `dbt source freshness` from the UI and view parsed results.
- **Source-level status**: See each source table's freshness status (✅ fresh, ⚠️ warning, ❌ stale).
- **Freshness criteria**: View configured `warn_after` and `error_after` thresholds per source.
- **Last loaded timestamp**: See when each source table was last loaded.

---

### 🔧 Onboarding Wizard (First Flight)

Get started quickly with the guided setup flow.

- **Environment detection**: Automatically detects Python, dbt-core, installed adapters, Git, and conda environments.
- **Adapter installation**: Install dbt adapters (`dbt-bigquery`, `dbt-snowflake`, `dbt-postgres`, etc.) directly from the UI.
- **Credential management**: Upload BigQuery service account JSON files with at-rest encryption (Fernet).
- **Git cloning**: Clone an existing dbt project from a Git URL with optional token authentication.
- **New project scaffolding**: Initialize a fresh dbt project with `dbt_project.yml` and Git init.

---

### 🖥️ System & Environment

Advanced environment management for flexible deployments.

- **System info panel**: View OS, Python version, dbt version, Git version, and all installed adapters.
- **Conda environment support**: Configure AMS to use a specific conda environment for dbt execution — no manual activation needed.
- **Virtualenv support**: Point AMS to a virtualenv/venv directory for isolated dbt execution.
- **Cross-platform**: Works on Windows (including Windows Server), Linux, and macOS.
- **YAML configuration**: All settings are stored in `ams.config.yaml` — version-controllable and portable.

---

### 🔐 Security

- **Encrypted credential storage**: Service account keys and tokens are encrypted at rest using Fernet symmetric encryption.
- **Auto-generated encryption key**: A unique encryption key (`.ams_key`) is generated per installation and stored locally.
- **No external network calls**: AMS never phones home — all data stays on your infrastructure.
- **Job-level secrets**: Environment variables marked as secrets are stored securely.

---

### 🧩 API-First Design

Every feature is exposed through a documented REST API.

- **FastAPI + OpenAPI**: Full Swagger/ReDoc documentation available at `/docs` and `/redoc`.
- **Async architecture**: Built on async SQLAlchemy + aiosqlite for non-blocking database operations.
- **WebSocket endpoints**: Real-time log streaming and event broadcasting.
- **Pydantic validation**: All request/response schemas are strictly typed with Pydantic v2.

| Endpoint Group | Prefix | Description |
|---|---|---|
| Jobs | `/api/jobs` | CRUD operations for scheduled jobs |
| Executions | `/api/executions` | Execution history and details |
| Dashboard | `/api/dashboard` | Stats, trends, and dbt docs |
| Lineage | `/api/lineage` | DAG parsing and project manifest |
| Lineage Views | `/api/lineage-views` | Saved graph view configurations |
| Catalog | `/api/catalog` | Data catalog, quality, performance |
| Freshness | `/api/freshness` | Source freshness checks |
| Git | `/api/git` | Repository status and branches |
| System | `/api/system` | Environment info and settings |
| Setup | `/api/setup` | Onboarding and adapter installation |
| WebSocket | `/ws/logs`, `/ws/events` | Real-time streaming |

---

## 🚀 Installation

### From PyPI

```bash
pip install analytics-models-studio
```

### From Source (Wheel)

```bash
# Clone the repository
git clone https://github.com/analytics-models-studio/ams.git
cd ams

# Build the package (compiles frontend + packages backend)
python build_package.py

# Install the generated wheel
pip install backend/dist/analytics_models_studio-0.1.0-py3-none-any.whl
```

---

## ⚡ Quick Start

### 1. Initialize your project

```bash
cd /path/to/your/dbt/project
ams init
```

This will detect your environment (Python, dbt, Git, adapters) and create an `ams.config.yaml`.

### 2. Start the server

```bash
ams serve --port 8585
```

### 3. Open the UI

Navigate to [http://localhost:8585](http://localhost:8585) in your browser.

> **First-time users**: The onboarding wizard will guide you through connecting your dbt project, configuring credentials, and setting up your first job.

---

## 💻 CLI Reference

AMS provides a `typer`-based CLI with the following commands:

### `ams serve`

Start the AMS web server.

```bash
ams serve [OPTIONS]
```

| Option | Default | Description |
|---|---|---|
| `--host` | `127.0.0.1` | Host to bind to |
| `--port` | `8585` | Port to listen on |
| `--project-dir` | — | Path to dbt project directory |
| `--profiles-dir` | — | Path to profiles.yml directory |
| `--config-file` | `./ams.config.yaml` | Path to AMS config file |
| `--reload` | `false` | Enable auto-reload for development |

### `ams init`

Initialize AMS configuration for a dbt project.

```bash
ams init [OPTIONS]
```

| Option | Default | Description |
|---|---|---|
| `--project-dir` | `.` | Path to the dbt project directory |
| `--profiles-dir` | — | Path to profiles.yml directory |

### `ams version`

Display the installed AMS version.

### `ams info`

Show detected system environment information (OS, Python, dbt, Git, adapters).

---

## ⚙️ Configuration

AMS uses a YAML configuration file (`ams.config.yaml`) with the following structure:

```yaml
server:
  host: "127.0.0.1"
  port: 8585
  reload: false

dbt:
  project_dir: "/path/to/your/dbt/project"
  profiles_dir: "~/.dbt"
  python_path: null       # Override Python executable
  dbt_path: null           # Override dbt executable
  conda_env: null          # Conda environment name or path
  venv_path: null          # Virtualenv path

git:
  enabled: true
  default_branch: "main"

scheduler:
  max_concurrent_jobs: 1
  heartbeat_interval_seconds: 60

storage:
  data_dir: null           # Auto-detected (LOCALAPPDATA on Windows, XDG on Linux)
  log_retention_days: 90
```

### Data Storage

AMS stores its metadata in a local SQLite database with WAL mode enabled:

| Platform | Default Location |
|---|---|
| Windows | `%LOCALAPPDATA%\ams\ams.db` |
| Linux | `~/.local/share/ams/ams.db` |
| macOS | `~/.local/share/ams/ams.db` |

Execution logs are stored in date-organized directories under the data directory.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Browser (React SPA)              │
│  Dashboard │ Jobs │ Executions │ Lineage │ Catalog  │
└────────────────────────┬────────────────────────────┘
                         │  HTTP + WebSocket
┌────────────────────────┴────────────────────────────┐
│                 FastAPI Application                  │
│  REST API │ WebSocket │ Static File Server (SPA)     │
├──────────────────────────────────────────────────────┤
│                   Service Layer                      │
│  Scheduler     │ Executor     │ Git Service          │
│  (APScheduler) │ (subprocess) │ (git CLI)            │
│  Result Parser │ Manifest Parser │ Crypto Service    │
├──────────────────────────────────────────────────────┤
│                 Data Layer                           │
│  SQLAlchemy Async + aiosqlite (SQLite WAL mode)     │
│  Jobs │ Executions │ ModelResults │ Settings          │
└──────────────────────────────────────────────────────┘
```

### Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python 3.10+, FastAPI, Uvicorn, SQLAlchemy 2.x (async), aiosqlite |
| **Frontend** | React 19, TypeScript, Vite, React Router, Zustand, Recharts, React Flow |
| **Scheduler** | APScheduler (BackgroundScheduler + CronTrigger) |
| **Database** | SQLite with WAL mode (zero-config, embedded) |
| **Packaging** | Hatchling (PEP 517), single `.whl` with embedded frontend |

---

## 📋 Requirements

- **Python** ≥ 3.10
- **dbt-core** ≥ 1.7 (with your adapter installed)
- **Git** ≥ 2.30 (for Git integration features)

AMS is packaged as a single Python wheel that includes the compiled React frontend — no Node.js is needed at runtime.

---

## 🔧 Troubleshooting

### dbt / Git not found

Check your system PATH or supply explicit paths via `ams.config.yaml`:

```yaml
dbt:
  dbt_path: "/usr/local/bin/dbt"
  python_path: "/usr/bin/python3"
```

### Database credentials

Ensure your `profiles.yml` is correctly placed (typically `~/.dbt/profiles.yml`) and that the profile matches your dbt project's target.

### Port already in use

```bash
ams serve --port 8586
```

### Reset the metadata database

Delete the SQLite file to start fresh (it will be recreated on next launch):

```bash
# Windows
del %LOCALAPPDATA%\ams\ams.db

# Linux / macOS
rm ~/.local/share/ams/ams.db
```

### Conda environment not detected

Ensure conda is in your PATH, or specify the full conda env path:

```yaml
dbt:
  conda_env: "C:/Users/you/miniconda3/envs/dbt-env"
```

---

## 📝 License

[MIT](LICENSE) — free for personal and commercial use.

---

## ⚖️ Trademark Notice

> dbt is a trademark of [dbt Labs, Inc.](https://www.getdbt.com/) All dbt trademarks and logos are owned by dbt Labs. Analytics Models Studio is not affiliated with, endorsed by, or sponsored by dbt Labs, Inc.

---

<p align="center">
  <strong>Analytics Models Studio</strong> — Your dbt Core command center.<br>
  <em>Schedule. Monitor. Explore. Govern.</em>
</p>

