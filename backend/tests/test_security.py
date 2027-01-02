"""Reglas de seguridad, sesiones, registro de actividad y bloqueo por origen (RF-32 a RF-34)."""

from collections.abc import Callable

from fastapi.testclient import TestClient

from app.modules.identity.domain import Role
from tests.conftest import ADMIN, PASSWORD, AddUser, FakeClock

LOGIN = "/api/v1/auth/login"
RULES = {
    "password_min_length": 16,
    "max_failed_logins": 3,
    "lock_minutes": 30,
    "session_idle_minutes": 10,
    "session_ttl_hours": 2,
    "display_session_days": 7,
}
Api = Callable[[], TestClient]


def enter(client: TestClient, username: str, password: str = PASSWORD) -> int:
    response = client.post(LOGIN, json={"username": username, "password": password})
    if response.status_code == 200:
        client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return response.status_code


def from_address(api: Api, address: str) -> TestClient:
    base = api()
    return TestClient(
        base.app,
        base_url=str(base.base_url),
        headers=dict(base.headers),
        client=(address, 50000),
    )


def actions(admin: TestClient, query: str = "") -> list[str]:
    return [item["action"] for item in admin.get(f"/api/v1/activity?{query}").json()["items"]]


def test_rules_cannot_go_below_the_safe_floor(admin: TestClient) -> None:
    for name, value in (("password_min_length", 11), ("max_failed_logins", 99)):
        response = admin.put("/api/v1/settings/security", json=RULES | {name: value})

        assert response.status_code == 422, name


def test_new_rules_apply_at_once(
    admin: TestClient, api: Api, add_user: AddUser, clock: FakeClock
) -> None:
    add_user("rosa")
    assert admin.put("/api/v1/settings/security", json=RULES).json() == RULES
    client = api()
    enter(client, "rosa")

    weak = client.post(
        "/api/v1/auth/password",
        json={"current_password": PASSWORD, "new_password": "catorce letras"},
    )
    assert weak.json()["code"] == "PASSWORD_REJECTED"
    assert client.get("/api/v1/auth/me").json()["password_min_length"] == 16

    clock.advance(minutes=11)
    assert client.get("/api/v1/auth/me").status_code == 401


def test_a_stranger_cannot_lock_out_the_owner(api: Api, add_user: AddUser) -> None:
    add_user("rosa")
    stranger, owner = from_address(api, "10.0.0.66"), from_address(api, "10.0.0.7")
    for _ in range(5):
        enter(stranger, "rosa", "clave inventada larga")

    assert enter(stranger, "rosa") == 401
    assert enter(owner, "rosa") == 200


def test_attempts_from_many_places_lock_the_whole_account(api: Api, add_user: AddUser) -> None:
    add_user("rosa")
    for number in range(4):
        stranger = from_address(api, f"10.0.1.{number}")
        for _ in range(5):
            enter(stranger, "rosa", "clave inventada larga")

    assert enter(from_address(api, "10.0.0.7"), "rosa") == 401


def test_one_computer_trying_many_accounts_is_slowed_down(
    api: Api, add_user: AddUser, clock: FakeClock
) -> None:
    add_user("rosa")
    stranger = from_address(api, "10.0.0.66")
    for number in range(30):
        enter(stranger, f"nadie{number}", "clave inventada larga")

    slowed = stranger.post(LOGIN, json={"username": "rosa", "password": PASSWORD})

    assert slowed.json()["code"] == "TOO_MANY_ATTEMPTS"
    assert enter(from_address(api, "10.0.0.7"), "rosa") == 200
    clock.advance(minutes=16)
    assert enter(stranger, "rosa") == 200


def test_sessions_are_listed_and_closed(admin: TestClient, api: Api, add_user: AddUser) -> None:
    add_user("rosa")
    first, second = api(), api()
    enter(first, "rosa")
    enter(second, "rosa")

    own = first.get("/api/v1/auth/sessions").json()["items"]
    assert sorted(item["current"] for item in own) == [False, True]
    assert first.delete("/api/v1/auth/sessions").status_code == 204
    assert second.get("/api/v1/auth/me").status_code == 401

    everyone = admin.get("/api/v1/sessions").json()["items"]
    target = next(item["id"] for item in everyone if item["username"] == "rosa")
    assert admin.delete(f"/api/v1/sessions/{target}").status_code == 204
    assert first.get("/api/v1/auth/me").status_code == 401


def test_nobody_closes_the_session_of_another(
    admin: TestClient, api: Api, add_user: AddUser
) -> None:
    add_user("rosa", Role.SUPERVISOR)
    client = api()
    enter(client, "rosa")
    mine = admin.get("/api/v1/auth/sessions").json()["items"][0]["id"]

    assert client.delete(f"/api/v1/auth/sessions/{mine}").status_code == 404
    assert client.get("/api/v1/sessions").status_code == 403
    assert client.get("/api/v1/activity").status_code == 403
    assert client.get("/api/v1/settings/security").status_code == 403


def test_the_activity_log_says_who_did_what(admin: TestClient, api: Api, add_user: AddUser) -> None:
    admin.post("/api/v1/users", json={"username": "rosa", "full_name": "R", "role": "operator"})
    enter(api(), "rosa", "clave inventada larga")
    enter(api(), "miclavesecreta99", "x")

    created = admin.get("/api/v1/activity?action=user_created").json()["items"][0]
    failed = admin.get("/api/v1/activity?action=login_failed").json()["items"]

    assert (created["actor"], created["target"]) == (ADMIN, "rosa")
    # Lo escrito como usuario inexistente no se guarda: puede ser una contraseña.
    assert [item["target"] for item in failed] == [None, "rosa"]
    assert actions(admin, "q=rosa") == ["login_failed", "user_created"]


def test_calendar_defaults_are_saved(admin: TestClient) -> None:
    assert admin.get("/api/v1/calendar-defaults").json()["block_minutes"] == 30

    admin.put("/api/v1/calendar-defaults", json={"block_minutes": 45})

    assert admin.get("/api/v1/calendar-defaults").json()["block_minutes"] == 45
    assert "calendar_defaults_updated" in actions(admin)


def test_security_headers(admin: TestClient) -> None:
    headers = admin.get("/api/v1/auth/me").headers

    assert headers["X-Frame-Options"] == "DENY"
    assert "camera=()" in headers["Permissions-Policy"]
