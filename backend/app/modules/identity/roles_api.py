import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, StringConstraints

from app.core.search import NO_CONTROL
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import (
    ASSIGNABLE_PERMISSIONS,
    PERMISSION_REQUIRES,
    ROLE_PERMISSIONS,
    Permission,
    Role,
)
from app.modules.identity.infrastructure import CustomRole
from app.modules.identity.roles import RoleData, RoleService

router = APIRouter(
    prefix="/roles", tags=["roles"], dependencies=[Depends(require(Permission.USERS_MANAGE))]
)


class RoleIn(StrictModel):
    name: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=40, pattern=NO_CONTROL),
    ]
    description: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=160, pattern=NO_CONTROL)]
        | None
    ) = None
    permissions: frozenset[Permission]


class SystemRoleOut(BaseModel):
    role: Role
    permissions: list[Permission]
    users: int


class CustomRoleOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    permissions: list[Permission]
    users: int


class RequirementOut(BaseModel):
    permission: Permission
    requires: list[Permission]


class RoleListOut(BaseModel):
    system: list[SystemRoleOut]
    custom: list[CustomRoleOut]
    assignable: list[Permission]
    requirements: list[RequirementOut]


def get_roles(request: Request) -> RoleService:
    service: RoleService = request.app.state.roles
    return service


RolesDep = Annotated[RoleService, Depends(get_roles)]


def _output(role: CustomRole, users: int) -> CustomRoleOut:
    return CustomRoleOut(
        id=role.id,
        name=role.name,
        description=role.description,
        permissions=[Permission(value) for value in role.permissions],
        users=users,
    )


def _data(data: RoleIn) -> RoleData:
    return RoleData(data.name, data.description or None, data.permissions)


@router.get("")
def list_roles(service: RolesDep) -> RoleListOut:
    roles, system, custom = service.list()
    return RoleListOut(
        system=[
            SystemRoleOut(role=role, permissions=sorted(allowed), users=system.get(role, 0))
            for role, allowed in ROLE_PERMISSIONS.items()
        ],
        custom=[_output(role, custom.get(role.id, 0)) for role in roles],
        # En el orden de la matriz de docs/04.
        assignable=[item for item in Permission if item in ASSIGNABLE_PERMISSIONS],
        requirements=[
            RequirementOut(permission=permission, requires=sorted(required))
            for permission, required in PERMISSION_REQUIRES.items()
        ],
    )


@router.post("", status_code=201, dependencies=[Depends(require_csrf)])
def create_role(data: RoleIn, service: RolesDep) -> CustomRoleOut:
    return _output(service.create(_data(data)), 0)


@router.put("/{role_id}", dependencies=[Depends(require_csrf)])
def update_role(role_id: uuid.UUID, data: RoleIn, service: RolesDep) -> CustomRoleOut:
    return _output(*service.update(role_id, _data(data)))


@router.delete("/{role_id}", status_code=204, dependencies=[Depends(require_csrf)])
def delete_role(role_id: uuid.UUID, service: RolesDep) -> None:
    service.delete(role_id)
