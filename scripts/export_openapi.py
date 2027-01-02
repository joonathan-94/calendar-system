"""Exporta el contrato de la API para generar los tipos del frontend.

Uso, desde backend y con su entorno activo: python ../scripts/export_openapi.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.main import create_app  # noqa: E402

schema = json.dumps(create_app().openapi(), ensure_ascii=False, indent=2)
(ROOT / "frontend" / "openapi.json").write_text(schema + "\n", encoding="utf-8", newline="\n")
