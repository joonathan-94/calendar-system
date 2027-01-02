import json
import logging
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import BACKEND_DIR, Settings
from app.core.logging import JsonFormatter
from app.main import create_app
from tests.conftest import make_settings


def test_live_does_not_need_the_database(client: TestClient) -> None:
    response = client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ready_without_database_hides_details(client: TestClient) -> None:
    response = client.get("/health/ready")

    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["code"] == "NOT_READY"
    assert "127.0.0.1" not in response.text
    assert response.json()["request_id"] == response.headers["x-request-id"]


@pytest.mark.parametrize("method", ["get", "post", "delete"])
def test_unknown_api_route_is_a_problem(client: TestClient, method: str) -> None:
    response = client.request(method, "/api/v1/nada")

    assert response.status_code == 404
    assert response.json()["code"] == "NOT_FOUND"


def test_security_headers(client: TestClient) -> None:
    headers = client.get("/health/live").headers

    assert headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]


def test_unexpected_error_does_not_leak(client: TestClient) -> None:
    app = client.app

    @app.get("/boom")  # type: ignore[attr-defined]
    def boom() -> None:
        raise RuntimeError("dato secreto")

    response = client.get("/boom")

    assert response.status_code == 500
    assert response.json()["code"] == "INTERNAL_ERROR"
    assert "secreto" not in response.text


def test_log_omits_exception_message() -> None:
    message = " ".join(["dato", "secreto"])
    try:
        raise RuntimeError(message)
    except RuntimeError:
        record = logging.LogRecord("app", logging.ERROR, "", 0, "fallo", None, sys.exc_info())
    line = JsonFormatter().format(record)

    assert json.loads(line)["error"] == "RuntimeError"
    assert message not in line


def test_docs_are_disabled_in_production(client: TestClient) -> None:
    assert client.get("/openapi.json").status_code == 404


def test_missing_database_url_stops_startup(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)  # type: ignore[call-arg]


def test_invalid_database_url_stops_startup() -> None:
    with pytest.raises(ValidationError):
        create_app(make_settings(database_url="mysql://x"))


def test_frontend_is_served_from_the_same_origin(tmp_path: Path) -> None:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app</html>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("1", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("secreto", encoding="utf-8")

    with TestClient(create_app(make_settings(frontend_dist_dir=dist))) as client:
        assert "app" in client.get("/").text
        assert "app" in client.get("/reservas/nueva").text
        assert "immutable" in client.get("/assets/app.js").headers["cache-control"]
        assert client.get("/assets/otro.js").status_code == 404
        assert client.get("/api/v1/nada").json()["code"] == "NOT_FOUND"
        assert client.get("/health/otra").status_code == 404
        assert "secreto" not in client.get("/%2e%2e/secret.txt").text


def test_production_requires_a_secure_cookie() -> None:
    with pytest.raises(ValidationError):
        make_settings(session_cookie_secure=False)


def test_openapi_file_used_by_the_frontend_is_up_to_date(client: TestClient) -> None:
    path = BACKEND_DIR.parent / "frontend" / "openapi.json"

    assert json.loads(path.read_text(encoding="utf-8")) == client.app.openapi()  # type: ignore[attr-defined]
