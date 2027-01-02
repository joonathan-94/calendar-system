"""Roles propios (RF-31, DR-51, TC-SEC)."""

from collections.abc import Callable

from fastapi.testclient import TestClient

from app.modules.identity.domain import ASSIGNABLE_PERMISSIONS, Permission, Role, with_required
from tests.conftest import PASSWORD, AddUser, FakeClock


def sign_in(api: Callable[[], TestClient], username: str) -> TestClient:
    client = api()
    response = client.post("/api/v1/auth/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return client


def new_role(admin: TestClient, name: str = "Recepción", *permissions: str) -> str:
    body = {"name": name, "permissions": list(permissions) or ["bookings.read_all"]}
    response = admin.post("/api/v1/roles", json=body)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def new_user(admin: TestClient, role_id: str, username: str = "rosa") -> dict[str, object]:
    body = {"username": username, "full_name": "Rosa", "role": "custom", "custom_role_id": role_id}
    response = admin.post("/api/v1/users", json=body)
    assert response.status_code == 201, response.text
    return dict(response.json())


def test_required_permissions_are_added() -> None:
    found = with_required([Permission.BOOKINGS_CHANGE_ALL])

    assert {Permission.BOOKINGS_READ_ALL, Permission.CATALOG_READ, Permission.SLOTS_READ} <= found
    assert Permission.USERS_MANAGE not in with_required(ASSIGNABLE_PERMISSIONS)


def test_a_person_with_a_custom_role_can_do_only_that(
    admin: TestClient, api: Callable[[], TestClient]
) -> None:
    role_id = new_role(admin, "Analista", "reports.read")
    created = new_user(admin, role_id)
    client = api()
    password = created["temporary_password"]
    login = client.post("/api/v1/auth/login", json={"username": "rosa", "password": password})
    client.headers["X-CSRF-Token"] = login.json()["csrf_token"]
    client.post(
        "/api/v1/auth/password",
        json={"current_password": password, "new_password": PASSWORD},
    )

    me = client.get("/api/v1/auth/me").json()

    assert me["user"]["role_name"] == "Analista"
    assert "reports.read" in me["permissions"]
    assert "bookings.create" not in me["permissions"]
    assert client.get("/api/v1/reports/summary?from=2026-05-01&to=2026-05-31").status_code == 200
    assert client.get("/api/v1/users").status_code == 403
    assert client.get("/api/v1/roles").status_code == 403


def test_reserved_permissions_cannot_be_given(admin: TestClient) -> None:
    for permission in ("users.manage", "settings.manage"):
        response = admin.post("/api/v1/roles", json={"name": "Jefe", "permissions": [permission]})

        assert response.status_code == 422, permission


def test_role_names_are_not_repeated(admin: TestClient) -> None:
    new_role(admin, "Bodega")

    response = admin.post("/api/v1/roles", json={"name": "bodega", "permissions": []})

    assert response.json()["code"] == "DUPLICATE_VALUE"


def test_changing_a_role_closes_the_sessions_of_its_people(
    admin: TestClient, api: Callable[[], TestClient], add_user: AddUser
) -> None:
    role_id = new_role(admin, "Portería", "display.read")
    add_user("rosa", Role.CUSTOM, custom_role_id=role_id)
    client = sign_in(api, "rosa")
    url = f"/api/v1/roles/{role_id}"

    renamed = admin.put(url, json={"name": "Acceso", "permissions": ["display.read"]})
    still_in = client.get("/api/v1/auth/me").status_code
    admin.put(url, json={"name": "Acceso", "permissions": ["bookings.read_all"]})

    assert renamed.json()["users"] == 1
    assert still_in == 200
    assert client.get("/api/v1/auth/me").status_code == 401


def test_a_role_in_use_is_not_deleted(admin: TestClient) -> None:
    role_id = new_role(admin)
    created = new_user(admin, role_id)
    url = f"/api/v1/roles/{role_id}"

    refused = admin.delete(url)
    user = dict(created["user"])  # type: ignore[call-overload]
    moved = admin.patch(f"/api/v1/users/{user['id']}", json={"role": "operator"})

    assert refused.json()["code"] == "ROLE_IN_USE"
    assert moved.json()["custom_role_id"] is None
    assert admin.delete(url).status_code == 204


def test_a_custom_role_must_exist(admin: TestClient) -> None:
    body = {"username": "rosa", "full_name": "Rosa", "role": "custom"}

    response = admin.post("/api/v1/users", json=body)

    assert response.status_code == 422


def test_the_list_counts_people_by_role(admin: TestClient) -> None:
    role_id = new_role(admin)
    new_user(admin, role_id)

    found = admin.get("/api/v1/roles").json()

    assert [(item["name"], item["users"]) for item in found["custom"]] == [("Recepción", 1)]
    assert {item["role"]: item["users"] for item in found["system"]}["admin"] == 1
    assert "users.manage" not in found["assignable"]


def test_users_are_filtered_and_unlocked(
    admin: TestClient, api: Callable[[], TestClient], add_user: AddUser, clock: FakeClock
) -> None:
    user = add_user("rosa", Role.OPERATOR)
    add_user("pablo", Role.SUPERVISOR, is_active=False)
    for _ in range(5):
        api().post("/api/v1/auth/login", json={"username": "rosa", "password": "otra clave larga"})

    def names(query: str) -> list[str]:
        return [item["username"] for item in admin.get(f"/api/v1/users?{query}").json()["items"]]

    assert names("status=locked") == ["rosa"]
    assert names("status=inactive") == ["pablo"]
    assert names("role=supervisor") == ["pablo"]
    assert admin.get("/api/v1/users?status=locked").json()["items"][0]["locked_until"]

    unlocked = admin.post(f"/api/v1/users/{user.id}/unlock")

    assert unlocked.json()["locked_until"] is None
    assert sign_in(api, "rosa")
    found = admin.get("/api/v1/users?q=rosa").json()["items"][0]
    assert found["last_login_at"].startswith(clock.now.date().isoformat())
