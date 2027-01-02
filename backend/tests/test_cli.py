"""TC-CLI: inicialización y recuperación de acceso (RF-19)."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app import cli
from app.modules.identity.domain import Role
from tests.conftest import PASSWORD, AddUser, make_settings
from tests.test_auth import NEW_PASSWORD, login, me

INIT_ANSWERS = ["Clínica Ficticia", "", "Ana Ficticia", "Ana@Example.com"]
Run = Callable[..., int]


@pytest.fixture
def run(engine: Engine, test_database_url: str, monkeypatch: pytest.MonkeyPatch) -> Run:
    def execute(command: str, answers: list[str], passwords: tuple[str, str]) -> int:
        texts, secrets = iter(answers), iter(passwords)
        monkeypatch.setattr("builtins.input", lambda _: next(texts))
        monkeypatch.setattr(cli, "getpass", lambda _: next(secrets))
        return cli.main([command], make_settings(database_url=test_database_url))

    return execute


def test_init_creates_company_and_admin_only_once(
    run: Run, engine: Engine, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run("init", INIT_ANSWERS, (PASSWORD, PASSWORD)) == 0
    assert run("init", INIT_ANSWERS, (PASSWORD, PASSWORD)) == 1
    assert "ya está inicializada" in capsys.readouterr().err

    with engine.connect() as connection:
        users = connection.execute(text("SELECT email, role FROM users")).all()
        company = connection.execute(text("SELECT name, timezone FROM company_settings")).one()
    assert [tuple(user) for user in users] == [("ana@example.com", "admin")]
    assert tuple(company) == ("Clínica Ficticia", "America/Santiago")


@pytest.mark.parametrize(
    ("answers", "passwords"),
    [
        (INIT_ANSWERS, (PASSWORD, "distinta")),
        (INIT_ANSWERS, ("corta", "corta")),
        (["Empresa", "Marte/Base", "Ana", "ana@example.com"], (PASSWORD, PASSWORD)),
        (["Empresa", "", "Ana", "sin-arroba"], (PASSWORD, PASSWORD)),
        ([" ", "", "Ana", "ana@example.com"], (PASSWORD, PASSWORD)),
    ],
)
def test_init_rejects_invalid_data(
    run: Run, engine: Engine, answers: list[str], passwords: tuple[str, str]
) -> None:
    assert run("init", answers, passwords) == 1
    with engine.connect() as connection:
        assert connection.execute(text("SELECT count(*) FROM users")).scalar_one() == 0


def test_recover_admin_restores_access_and_closes_sessions(
    run: Run, api: Callable[[], TestClient], add_user: AddUser, engine: Engine
) -> None:
    add_user(role=Role.ADMIN)
    client = api()
    login(client)
    with engine.begin() as connection:
        connection.execute(text("UPDATE users SET is_active = false"))

    assert run("recover-admin", ["ana@example.com"], (NEW_PASSWORD, NEW_PASSWORD)) == 0

    assert me(client).status_code == 401
    assert login(api(), NEW_PASSWORD).status_code == 200


def test_recover_admin_rejects_other_roles(run: Run, add_user: AddUser) -> None:
    add_user(role=Role.OPERATOR)

    assert run("recover-admin", ["ana@example.com"], (NEW_PASSWORD, NEW_PASSWORD)) == 1
