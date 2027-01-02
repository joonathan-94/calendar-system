import re

import pytest

from app.core.config import BACKEND_DIR
from app.modules.identity.domain import ROLE_PERMISSIONS, Permission, Role

SECURITY_DOC = BACKEND_DIR.parent / "docs" / "04_ROLES_AND_SECURITY.md"


def documented_matrix() -> dict[tuple[str, str], bool]:
    lines = SECURITY_DOC.read_text(encoding="utf-8").splitlines()
    header = next(line for line in lines if line.startswith("| Permiso |"))
    roles = [cell.strip() for cell in header.strip("|").split("|")][1:]
    matrix = {}
    for line in lines:
        if match := re.match(r"\| `([a-z]+\.[a-z_]+)`", line):
            marks = [cell.strip() for cell in line.strip("|").split("|")][1:]
            matrix.update(
                {(role, match[1]): mark == "✔" for role, mark in zip(roles, marks, strict=True)}
            )
    return matrix


MATRIX = documented_matrix()


def test_every_permission_is_documented() -> None:
    assert set(MATRIX) == {(str(role), str(p)) for role in ROLE_PERMISSIONS for p in Permission}


@pytest.mark.parametrize(("role", "permission"), sorted(MATRIX))
def test_role_matches_the_documented_matrix(role: str, permission: str) -> None:
    allowed = Permission(permission) in ROLE_PERMISSIONS[Role(role)]

    assert allowed is MATRIX[role, permission]
