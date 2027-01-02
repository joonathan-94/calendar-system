"""TC-SEC: administración de usuarios y permisos por endpoint (RF-03, RF-04)."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.modules.identity.domain import ROLE_PERMISSIONS, Role, password_problem
from tests.conftest import ADMIN, AddUser
from tests.test_auth import NEW_PASSWORD, Api, change_password, login, me

URL = "/api/v1/users"
NEW_USER = {"username": "  Luis.Ficticio ", "full_name": " Luis Ficticio ", "role": "operator"}


ENDPOINTS = [
    ("GET", URL, None),
    ("POST", URL, {**NEW_USER}),
    ("PATCH", f"{URL}/{uuid.uuid4()}", {}),
    ("POST", f"{URL}/{uuid.uuid4()}/reset-password", None),
    ("GET", "/api/v1/settings", None),
    ("PATCH", "/api/v1/settings", {}),
    ("GET", "/api/v1/settings/branding", None),
    ("PATCH", "/api/v1/settings/branding", {}),
    ("PUT", "/api/v1/settings/branding/assets/icon", None),
    ("DELETE", "/api/v1/settings/branding/assets/icon", None),
    ("DELETE", "/api/v1/settings/branding", None),
]


@pytest.mark.parametrize("role", list(ROLE_PERMISSIONS))
def test_only_admin_manages_users_and_company(api: Api, add_user: AddUser, role: Role) -> None:
    add_user(role=role)
    client = api()
    for method, url, body in ENDPOINTS:
        assert client.request(method, url, json=body).status_code == 401
    login(client)

    for method, url, body in ENDPOINTS:
        status = client.request(method, url, json=body).status_code
        assert (status != 403) is (role is Role.ADMIN), (method, url, status)


def test_writes_require_csrf(admin: TestClient) -> None:
    del admin.headers["X-CSRF-Token"]
    for method, url, body in ENDPOINTS:
        if method != "GET":
            assert admin.request(method, url, json=body).json()["code"] == "CSRF_FAILED"


def test_temporary_password_blocks_everything_else(api: Api, add_user: AddUser) -> None:
    add_user(role=Role.ADMIN, must_change_password=True)
    client = api()
    login(client)

    assert client.get(URL).json()["code"] == "PASSWORD_CHANGE_REQUIRED"


def test_created_user_enters_with_a_temporary_password(admin: TestClient, api: Api) -> None:
    created = admin.post(URL, json=NEW_USER)

    assert created.status_code == 201
    body = created.json()
    assert (body["user"]["username"], body["user"]["full_name"]) == (
        "luis.ficticio",
        "Luis Ficticio",
    )
    password = body["temporary_password"]
    assert password_problem(password) is None
    client = api()
    assert login(client, password, "luis.ficticio").json()["user"]["must_change_password"]
    assert change_password(client, password, NEW_PASSWORD).status_code == 204

    listed = admin.get(URL, params={"limit": 1, "offset": 1}).json()
    assert listed["total"] == 2
    assert [item["username"] for item in listed["items"]] == ["luis.ficticio"]
    assert "password_hash" not in str(listed)


@pytest.mark.parametrize(
    "username", ["ab", "a b", "ana@example.com", "ñandú", ".ana", "ana..b", "a" * 41]
)
def test_invalid_username_is_rejected(admin: TestClient, username: str) -> None:
    response = admin.post(URL, json={**NEW_USER, "username": username})

    assert response.json()["code"] == "VALIDATION_ERROR"
    assert response.json()["errors"][0]["field"] == "body.username"


def test_duplicate_username_ignores_case(admin: TestClient, add_user: AddUser) -> None:
    user = add_user("otra")

    created = admin.post(URL, json={**NEW_USER, "username": ADMIN.upper()})
    updated = admin.patch(f"{URL}/{user.id}", json={"username": ADMIN.upper()})

    for response in (created, updated):
        assert response.status_code == 409
        assert response.json()["code"] == "DUPLICATE_VALUE"


@pytest.mark.parametrize("changes", [{"role": "supervisor"}, {"is_active": False}])
def test_changing_access_closes_sessions(
    admin: TestClient, api: Api, add_user: AddUser, changes: dict[str, object]
) -> None:
    user = add_user()
    client = api()
    login(client)

    assert admin.patch(f"{URL}/{user.id}", json={"full_name": "Otro Nombre"}).status_code == 200
    assert me(client).json()["user"]["full_name"] == "Otro Nombre"

    assert admin.patch(f"{URL}/{user.id}", json=changes).status_code == 200
    assert me(client).status_code == 401


def test_reset_password_closes_sessions_and_unlocks(
    admin: TestClient, api: Api, add_user: AddUser
) -> None:
    user = add_user()
    client = api()
    login(client)
    for _ in range(5):
        login(api(), "incorrecta")

    password = admin.post(f"{URL}/{user.id}/reset-password").json()["temporary_password"]

    assert me(client).status_code == 401
    assert login(api(), password).json()["user"]["must_change_password"] is True


def test_unknown_user(admin: TestClient) -> None:
    for method, url in (("PATCH", ""), ("POST", "/reset-password")):
        response = admin.request(method, f"{URL}/{uuid.uuid4()}{url}", json={})
        assert response.json()["code"] == "NOT_FOUND"


@pytest.mark.parametrize("changes", [{"role": "operator"}, {"is_active": False}])
def test_last_admin_cannot_be_removed(
    admin: TestClient, add_user: AddUser, changes: dict[str, object]
) -> None:
    add_user("inactiva", Role.ADMIN, is_active=False)
    own_id = me(admin).json()["user"]["id"]

    assert admin.patch(f"{URL}/{own_id}", json=changes).json()["code"] == "LAST_ADMIN"
    assert me(admin).json()["user"]["role"] == "admin"


def test_simultaneous_changes_keep_one_admin(api: Api, add_user: AddUser, engine: Engine) -> None:
    usernames = ["uno", "dos"]
    clients = []
    for username in usernames:
        add_user(username, Role.ADMIN)
        client = api()
        login(client, username=username)
        clients.append(client)
    # Cada administrador se quita a sí mismo, al mismo tiempo.
    urls = [f"{URL}/{me(client).json()['user']['id']}" for client in clients]

    with ThreadPoolExecutor(2) as pool:
        codes = list(
            pool.map(
                lambda pair: pair[0].patch(pair[1], json={"is_active": False}).status_code,
                zip(clients, urls, strict=True),
            )
        )

    assert sorted(codes) == [200, 409]
    with engine.connect() as connection:
        query = text("SELECT count(*) FROM users WHERE role = 'admin' AND is_active")
        assert connection.execute(query).scalar_one() == 1


def test_company_settings(admin: TestClient) -> None:
    url = "/api/v1/settings"
    expected = {"name": "Nuevo Nombre", "timezone": "America/Punta_Arenas"}

    assert admin.patch(url, json={**expected, "name": " Nuevo Nombre "}).json() == {
        **expected,
        "affected": 0,
    }
    assert admin.get(url).json() == expected
    assert me(admin).json()["company"] == expected
    for invalid in ({"timezone": "Marte/Base"}, {"name": " "}, {"id": 2}):
        assert admin.patch(url, json=invalid).json()["code"] == "VALIDATION_ERROR"


def test_users_are_found_by_name_or_username(admin: TestClient, add_user: AddUser) -> None:
    for username, name in (("angela.ruiz", "Ángela Ruiz"), ("pedro_9", "Pedro Muñoz")):
        created = {"username": username, "full_name": name, "role": "operator"}
        assert admin.post(URL, json=created).status_code == 201

    def found(text: str) -> list[str]:
        answer = admin.get(URL, params={"q": text}).json()
        assert answer["total"] == len(answer["items"])
        return [item["username"] for item in answer["items"]]

    assert found("ANGELA") == found("ruiz ángela") == found("angela.r") == ["angela.ruiz"]
    assert found("munoz") == found("o_9") == ["pedro_9"]
    assert found("%") == found("nadie") == []
    assert admin.get(URL, params={"q": "a\x00"}).status_code == 422
