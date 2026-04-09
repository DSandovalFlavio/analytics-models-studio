import os
import shutil
import subprocess
import sys
from pathlib import Path

def print_step(msg):
    print(f"\n\033[1;34m==>\033[0m \033[1m{msg}\033[0m")

def run(cmd, cwd=None):
    print(f"    Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=cwd, shell=(os.name == "nt"))
    if result.returncode != 0:
        print(f"\033[1;31mError executing command: {' '.join(cmd)}\033[0m")
        sys.exit(1)

def main():
    root_dir = Path(__file__).parent.resolve()
    frontend_dir = root_dir / "frontend"
    backend_dir = root_dir / "backend"
    ams_package_dir = backend_dir / "ams"
    static_dir = ams_package_dir / "static"

    print_step("Building Analytics Models Studio (AMS)")

    # 1. Build frontend
    print_step("Building React frontend...")
    run(["npm", "install"], cwd=frontend_dir)
    run(["npm", "run", "build"], cwd=frontend_dir)

    # 2. Copy to backend static dir
    print_step("Copying frontend build to backend package...")
    if static_dir.exists():
        shutil.rmtree(static_dir)
    
    shutil.copytree(frontend_dir / "dist", static_dir)
    print(f"    Copied {(frontend_dir / 'dist').resolve()} to {static_dir.resolve()}")

    # 3. Build Python package
    print_step("Building Python package (wheel/sdist)...")
    # Ensure build module is installed
    run([sys.executable, "-m", "pip", "install", "build"])
    run([sys.executable, "-m", "build"], cwd=backend_dir)

    print_step("Build complete!")
    print(f"    Package available in: {(backend_dir / 'dist').resolve()}")
    print("\nTo test locally:")
    print(f"    pip install backend/dist/analytics_models_studio-0.1.0-py3-none-any.whl --force-reinstall")
    print("    ams serve --port 8585")

if __name__ == "__main__":
    main()
