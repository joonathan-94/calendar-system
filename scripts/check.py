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


def run(directory: Path, command: list[str]) -> tuple[str, bool, str]:
    done = subprocess.run(
        command,
        cwd=directory,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    name = " ".join([directory.name, *command[1:]])
    ok = done.returncode == 0
    print(f"{'OK   ' if ok else 'FALLA'} {name}", flush=True)
    return name, ok, done.stdout + done.stderr


def main() -> int:
    npm = shutil.which("npm")
    if not VENV_PYTHON.exists() or not npm:
        print("Falta backend/.venv o npm (ver README).")
        return 1
    python = str(VENV_PYTHON)
    # Las más largas primero. Son independientes: solo pytest usa la base de pruebas.
    jobs = [
        (FRONTEND, [npm, "run", "e2e"]),
        (BACKEND, [python, "-m", "pytest", "-q"]),
        (FRONTEND, [npm, "run", "test"]),
        (BACKEND, [python, "-m", "mypy"]),
        (FRONTEND, [npm, "run", "typecheck"]),
        (FRONTEND, [npm, "run", "lint"]),
        (FRONTEND, [npm, "run", "format:check"]),
        (BACKEND, [python, "-m", "ruff", "format", "--check", ".", "../scripts"]),
        (BACKEND, [python, "-m", "ruff", "check", ".", "../scripts"]),
    ]
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(lambda job: run(*job), jobs))

    failed = [(name, output) for name, ok, output in results if not ok]
    for name, output in failed:
        print(f"\n===== {name} =====\n{output.strip()[-4000:]}")
    print(f"\n{len(results) - len(failed)}/{len(results)} comprobaciones correctas")
    return 1 if failed else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    sys.exit(main())
