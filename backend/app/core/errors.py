from collections.abc import Mapping, Sequence

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException

from app.core.logging import request_id_var


class AppError(Exception):
    """Error con código estable; se traduce a HTTP solo en este módulo."""

    def __init__(self, status: int, code: str, title: str) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.title = title


def problem(
    status: int,
    code: str,
    title: str,
    errors: Sequence[Mapping[str, str]] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, object] = {
        "type": "about:blank",
        "title": title,
        "status": status,
        "code": code,
        "request_id": request_id_var.get(),
    }
    if errors:
        body["errors"] = errors
    return JSONResponse(
        body, status_code=status, media_type="application/problem+json", headers=headers
    )


UNIQUE_VIOLATION = "23505"
HTTP_ERRORS = {
    404: ("NOT_FOUND", "No encontrado"),
    405: ("METHOD_NOT_ALLOWED", "Método no permitido"),
}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    def app_error(_: Request, exc: AppError) -> JSONResponse:
        return problem(exc.status, exc.code, exc.title)

    @app.exception_handler(RequestValidationError)
    def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [
            {"field": ".".join(str(part) for part in error["loc"]), "message": error["msg"]}
            for error in exc.errors()
        ]
        return problem(422, "VALIDATION_ERROR", "Petición no válida", errors)

    @app.exception_handler(IntegrityError)
    def integrity_error(_: Request, exc: IntegrityError) -> JSONResponse:
        if getattr(exc.orig, "sqlstate", None) != UNIQUE_VIOLATION:
            raise exc
        return problem(409, "DUPLICATE_VALUE", "El valor ya está en uso")

    @app.exception_handler(HTTPException)
    def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        code, title = HTTP_ERRORS.get(exc.status_code, ("VALIDATION_ERROR", "Petición no válida"))
        return problem(exc.status_code, code, title, headers=exc.headers)
