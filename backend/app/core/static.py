from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

RESERVED_PREFIXES = ("api", "health")


def serve_frontend(app: FastAPI, directory: Path) -> None:
    """Sirve el frontend compilado en el mismo origen que la API. Se registra al final."""
    root = directory.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise RuntimeError(f"FRONTEND_DIST_DIR no contiene index.html: {root}")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path.split("/")[0] in RESERVED_PREFIXES:
            raise HTTPException(404)
        candidate = (root / path).resolve()
        if candidate.is_relative_to(root) and candidate.is_file() and candidate != index:
            immutable = candidate.is_relative_to(root / "assets")
            cache = "public, max-age=31536000, immutable" if immutable else "no-cache"
            return FileResponse(candidate, headers={"Cache-Control": cache})
        if Path(path).suffix and path != "index.html":
            raise HTTPException(404)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
