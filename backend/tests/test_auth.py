"""TC-AUTH: ingreso, sesiones, CSRF y contraseñas (DR-04, DR-43)."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import Engine, text

from app.modules.identity.domain import Role, password_problem
from tests.conftest import PASSWORD, AddUser, FakeClock

Api = Callable[[], TestClient]
NEW_PASSWORD = "otra frase larga 77"


def login(client: TestClient, password: str = PASSWORD, email: str = "ana@example.com") -> Response:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    if response.status_code == 200:
        client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return response


def me(client: TestClient) -> Response:
    return client.get("/api/v1/auth/me")


def change_password(client: TestClient, current: str, new: str) -> Response:
    body = {"current_password": current, "new_password": new}
    return client.post("/api/v1/auth/password", json=body)


def test_login_returns_profile_and_secure_cookie(
    api: Api, add_user: AddUser, engine: Engine
) -> None:
    add_user()
    client = api()

    response = login(client, email=" ANA@example.com ")

    assert response.status_code == 200
    body = response.json()
    assert body["user"]["role"] == "operator"
    assert body["company"] == {"name": "Empresa Ficticia", "timezone": "America/Santiago"}
    assert "bookings.create" in body["permissions"]
    assert "users.manage" not in body["permissions"]
    assert "password" not in response.text.replace("must_change_password", "")
    cookie = response.headers["set-cookie"]
    assert cookie.startswith("__Host-cs_session=")
    for attribute in ("HttpOnly", "Secure", "SameSite=lax", "Path=/", "Max-Age=43200"):
        assert attribute in cookie
    assert "Domain" not in cookie
    assert response.headers["cache-control"] == "no-store"
    assert me(client).json() == body

    token = client.cookies["__Host-cs_session"]
    with engine.connect() as connection:
        stored = connection.execute(text("SELECT token_hash FROM sessions")).scalar_one()
    assert token.encode() not in bytes(stored)


def test_rejections_are_indistinguishable(api: Api, add_user: AddUser) -> None:
    add_user()
    add_user("inactiva@example.com", is_active=False)
    add_user("bloqueada@example.com")
    for _ in range(5):
        login(api(), "incorrecta", "bloqueada@example.com")

    responses = [
        login(api(), "incorrecta"),
        login(api(), PASSWORD, "nadie@example.com"),
        login(api(), PASSWORD, "inactiva@example.com"),
        login(api(), PASSWORD, "bloqueada@example.com"),
    ]

    bodies = [{**response.json(), "request_id": None} for response in responses]
    assert {response.status_code for response in responses} == {401}
    assert all(body == bodies[0] for body in bodies)
    assert bodies[0]["code"] == "INVALID_CREDENTIALS"


def test_lock_expires_after_15_minutes(api: Api, add_user: AddUser, clock: FakeClock) -> None:
    add_user()
    for _ in range(5):
        login(api(), "incorrecta")

    clock.advance(minutes=14, seconds=59)
    assert login(api()).status_code == 401
    clock.advance(seconds=1)
    assert login(api()).status_code == 200


def test_simultaneous_failures_are_all_counted(api: Api, add_user: AddUser, engine: Engine) -> None:
    add_user()
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(lambda client: login(client, "incorrecta"), [api() for _ in range(5)]))

    with engine.connect() as connection:
        locked = connection.execute(text("SELECT locked_until IS NOT NULL FROM users"))
        assert locked.scalar_one() is True


def test_session_expires_after_12_hours(api: Api, add_user: AddUser, clock: FakeClock) -> None:
    add_user()
    client = api()
    login(client)
    for _ in range(11):
        clock.advance(hours=1)
        assert me(client).status_code == 200

    clock.advance(hours=1)
    assert me(client).json()["code"] == "UNAUTHENTICATED"


def test_session_expires_after_2_idle_hours(api: Api, add_user: AddUser, clock: FakeClock) -> None:
    add_user()
    client = api()
    login(client)
    clock.advance(hours=2)

    assert me(client).status_code == 401


def test_display_session_lasts_30_days_without_activity(
    api: Api, add_user: AddUser, clock: FakeClock
) -> None:
    add_user(role=Role.VIEWER)
    client = api()
    login(client)

    clock.advance(days=29, hours=23)
    assert me(client).status_code == 200
    clock.advance(hours=1)
    assert me(client).status_code == 401


def test_logout_revokes_the_session(api: Api, add_user: AddUser) -> None:
    add_user()
    client = api()
    login(client)
    token = client.cookies["__Host-cs_session"]

    assert client.post("/api/v1/auth/logout").status_code == 204

    client.cookies.set("__Host-cs_session", token)
    assert me(client).status_code == 401


def test_deactivated_user_loses_access(api: Api, add_user: AddUser, engine: Engine) -> None:
    add_user()
    client = api()
    login(client)
    with engine.begin() as connection:
        connection.execute(text("UPDATE users SET is_active = false"))

    assert me(client).status_code == 401


@pytest.mark.parametrize(
    "headers", [{"X-CSRF-Token": ""}, {"X-CSRF-Token": "ñ"}, {"Origin": "https://otro.example"}]
)
def test_writes_require_csrf_token_and_origin(
    api: Api, add_user: AddUser, headers: dict[str, str]
) -> None:
    add_user()
    client = api()
    login(client)
    encoded = {key: value.encode() for key, value in headers.items()}

    response = client.post("/api/v1/auth/logout", headers=encoded)  # type: ignore[arg-type]

    assert response.status_code == 403
    assert response.json()["code"] == "CSRF_FAILED"
    assert me(client).status_code == 200


def test_csrf_token_of_another_session_is_rejected(api: Api, add_user: AddUser) -> None:
    add_user()
    first, second = api(), api()
    login(first)
    login(second)

    first.headers["X-CSRF-Token"] = second.headers["X-CSRF-Token"]
    assert first.post("/api/v1/auth/logout").json()["code"] == "CSRF_FAILED"


def test_login_checks_origin_and_content_type(api: Api, add_user: AddUser) -> None:
    add_user()
    client = api()
    url, body = "/api/v1/auth/login", {"email": "ana@example.com", "password": PASSWORD}

    other_origin = client.post(url, json=body, headers={"Origin": "https://otro.example"})
    form = client.post(url, data=body)

    assert other_origin.json()["code"] == "CSRF_FAILED"
    assert form.json()["code"] == "CSRF_FAILED"


def test_unknown_attributes_are_rejected_without_echoing_values(api: Api) -> None:
    body = {"email": "ana@example.com", "password": PASSWORD, "role": "admin"}
    response = api().post("/api/v1/auth/login", json=body)

    assert response.status_code == 422
    assert PASSWORD not in response.text


def test_changing_password_closes_only_the_other_sessions(api: Api, add_user: AddUser) -> None:
    add_user(must_change_password=True)
    current, other = api(), api()
    assert login(current).json()["user"]["must_change_password"] is True
    login(other)

    assert change_password(current, PASSWORD, NEW_PASSWORD).status_code == 204

    assert me(current).json()["user"]["must_change_password"] is False
    assert me(other).status_code == 401
    assert login(api(), PASSWORD).status_code == 401
    assert login(api(), NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize(
    ("current", "new", "code"),
    [
        ("incorrecta", NEW_PASSWORD, "CURRENT_PASSWORD_INVALID"),
        (PASSWORD, "corta", "PASSWORD_REJECTED"),
        (PASSWORD, "Contraseña123", "PASSWORD_REJECTED"),
        (PASSWORD, PASSWORD, "PASSWORD_REJECTED"),
    ],
)
def test_rejected_password_changes(
    api: Api, add_user: AddUser, current: str, new: str, code: str
) -> None:
    add_user()
    client = api()
    login(client)

    response = change_password(client, current, new)

    assert response.status_code == 422
    assert response.json()["code"] == code
    assert login(api(), PASSWORD).status_code == 200


def test_guessing_the_current_password_locks_the_account(api: Api, add_user: AddUser) -> None:
    add_user()
    client = api()
    login(client)
    for _ in range(5):
        change_password(client, "incorrecta", NEW_PASSWORD)

    assert change_password(client, PASSWORD, NEW_PASSWORD).status_code == 422


@pytest.mark.parametrize("password", ["a" * 20, "x" * 129, "123456789012", "ADMINISTRADOR"])
def test_weak_passwords(password: str) -> None:
    assert password_problem(password) is not None
