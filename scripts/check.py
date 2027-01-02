"""Ejecuta todas las comprobaciones del proyecto: python scripts/check.py"""

import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
VENV_PYTHON = BACKEND / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run_group(directory: Path, commands: list[list[str]]) -> list[tuple[str, bool, str]]:
    results = []
    for command in commands:
        done = subprocess.run(
            command,
            cwd=directory,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        name = " ".join([directory.name, *command[1:]])
        results.append((name, done.returncode == 0, done.stdout + done.stderr))
        print(f"{'OK   ' if done.returncode == 0 else 'FALLA'} {name}", flush=True)
    return results


def main() -> int:
    npm = shutil.which("npm")
    if not VENV_PYTHON.exists() or not npm:
        print("Falta backend/.venv o npm (ver README).")
        return 1
    python = str(VENV_PYTHON)
    groups = [
        (
            BACKEND,
            [
                [python, "-m", "ruff", "format", "--check", "."],
                [python, "-m", "ruff", "check", "."],
                [python, "-m", "ruff", "check", "../scripts"],
                [python, "-m", "mypy"],
                [python, "-m", "pytest", "-q"],
            ],
        ),
        (
            FRONTEND,
            [
                [npm, "run", script]
                for script in ("format:check", "lint", "typecheck", "test", "e2e")
            ],
        ),
    ]
    with ThreadPoolExecutor() as pool:
        results = [item for group in pool.map(lambda g: run_group(*g), groups) for item in group]

    failed = [(name, output) for name, ok, output in results if not ok]
    for name, output in failed:
        print(f"\n===== {name} =====\n{output.strip()[-4000:]}")
    print(f"\n{len(results) - len(failed)}/{len(results)} comprobaciones correctas")
    return 1 if failed else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    sys.exit(main())
