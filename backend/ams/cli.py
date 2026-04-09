"""CLI — command-line interface for AMS (ams serve, ams init)."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

import typer
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from ams import __version__

app = typer.Typer(
    name="ams",
    help="Analytics Models Studio — dbt Core pipeline scheduler and monitor",
    no_args_is_help=True,
)
console = Console()


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", help="Host to bind to"),
    port: int = typer.Option(8585, help="Port to listen on"),
    project_dir: Optional[str] = typer.Option(None, help="Path to dbt project directory"),
    profiles_dir: Optional[str] = typer.Option(None, help="Path to profiles.yml directory"),
    config_file: Optional[str] = typer.Option(None, help="Path to ams.config.yaml"),
    reload: bool = typer.Option(False, help="Enable auto-reload for development"),
):
    """Start the AMS web server."""
    import uvicorn
    from ams.config import AMSConfig, set_config

    # Load config
    config_path = Path(config_file) if config_file else Path.cwd() / "ams.config.yaml"
    config = AMSConfig.load_from_file(config_path)

    # Override with CLI args
    config.server.host = host
    config.server.port = port
    config.server.reload = reload
    if project_dir:
        config.dbt.project_dir = project_dir
    if profiles_dir:
        config.dbt.profiles_dir = profiles_dir

    set_config(config)

    console.print(
        Panel(
            f"[bold green]Analytics Models Studio v{__version__}[/bold green]\n\n"
            f"🌐 Server: [link=http://{host}:{port}]http://{host}:{port}[/link]\n"
            f"📁 Project: {config.project_path or 'Not configured'}\n"
            f"💾 Data: {config.data_path}\n"
            f"📖 API Docs: [link=http://{host}:{port}/docs]http://{host}:{port}/docs[/link]",
            title="AMS",
            border_style="blue",
        )
    )

    uvicorn.run(
        "ams.main:create_app",
        factory=True,
        host=host,
        port=port,
        reload=reload,
        log_level="info",
    )


@app.command()
def init(
    project_dir: str = typer.Option(
        ".", help="Path to the dbt project directory"
    ),
    profiles_dir: Optional[str] = typer.Option(
        None, help="Path to profiles.yml directory"
    ),
):
    """Initialize AMS configuration for a dbt project."""
    from ams.config import AMSConfig, set_config
    from ams.services.dbt_detector import detect_environment

    project_path = Path(project_dir).resolve()

    if not project_path.exists():
        console.print(f"[red]Error: Directory {project_path} does not exist[/red]")
        raise typer.Exit(1)

    # Check for dbt_project.yml
    dbt_project_file = project_path / "dbt_project.yml"
    if not dbt_project_file.exists():
        console.print(f"[yellow]Warning: No dbt_project.yml found in {project_path}[/yellow]")

    # Detect environment
    console.print("\n[bold]🔍 Detecting environment...[/bold]\n")
    env = detect_environment()

    table = Table(title="Environment Detection")
    table.add_column("Component", style="cyan")
    table.add_column("Status", style="green")
    table.add_column("Details", style="dim")

    # Python
    if env.python_path:
        table.add_row("Python", f"✅ {env.python_version}", env.python_path)
    else:
        table.add_row("Python", "❌ Not found", "")

    # dbt
    if env.dbt_path:
        table.add_row("dbt-core", f"✅ {env.dbt_version}", env.dbt_path)
        for adapter in env.dbt_adapters:
            table.add_row(f"  └ {adapter.name}", f"  {adapter.version}", "")
    else:
        table.add_row("dbt-core", "❌ Not found", "pip install dbt-core")

    # Git
    if env.git_path:
        table.add_row("Git", f"✅ {env.git_version}", env.git_path)
    else:
        table.add_row("Git", "❌ Not found", "")

    console.print(table)

    # Create config
    config = AMSConfig()
    config.dbt.project_dir = str(project_path)
    if profiles_dir:
        config.dbt.profiles_dir = profiles_dir

    config_file = project_path / "ams.config.yaml"
    config.save_to_file(config_file)
    config.ensure_directories()

    console.print(f"\n[green]✅ Configuration saved to {config_file}[/green]")
    console.print(f"[green]✅ Data directory created at {config.data_path}[/green]")
    console.print(f"\n[bold]To start the server, run:[/bold]")
    console.print(f"  [cyan]ams serve --project-dir {project_path}[/cyan]\n")


@app.command()
def version():
    """Show the AMS version."""
    console.print(f"Analytics Models Studio v{__version__}")


@app.command()
def info():
    """Show system environment information."""
    from ams.services.dbt_detector import detect_environment

    env = detect_environment()

    console.print(Panel(
        f"OS: {env.os_name} {env.os_version}\n"
        f"Python: {env.python_version} ({env.python_path})\n"
        f"dbt: {env.dbt_version or 'Not found'} ({env.dbt_path or 'N/A'})\n"
        f"Git: {env.git_version or 'Not found'} ({env.git_path or 'N/A'})\n"
        f"Adapters: {', '.join(a.name for a in env.dbt_adapters) or 'None'}",
        title="System Info",
        border_style="cyan",
    ))


if __name__ == "__main__":
    app()
