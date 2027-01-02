import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.core.search import SearchText
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import Permission, Role, is_valid_username, normalize_username
from app.modules.identity.infrastructure import User
from app.modules.identity.users import UserChanges, UserService, UserStatus

router = APIRouter(
    prefix="/users", tags=["users"], dependencies=[Depends(require(Permission.USERS_MANAGE))]
)


def _username(value: str) -> str:
    username = normalize_username(value)
    if not is_valid_username(username):
        raise ValueError("El nombre de usuario no es válido")
    return username


Username = Annotated[str, AfterValidator(_username)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class UserCreateIn(StrictModel):
    username: Username
    full_name: Name
    role: Role
    custom_role_id: uuid.UUID | None = Field(default=None, description="Solo con `role=custom`")


class UserUpdateIn(StrictModel):
    username: Username | None = None
    full_name: Name | None = None
    role: Role | None = None
    is_active: bool | None = None
    custom_role_id: uuid.UUID | None = None


class ManagedUserOut(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    role: Role
    is_active: bool
    must_change_password: bool
    created_at: datetime
    custom_role_id: uuid.UUID | None
    role_name: str | None
    last_login_at: datetime | None
    locked_until: datetime | None = Field(description="Nulo si no está bloqueada ahora")


class UserListOut(BaseModel):
    items: list[ManagedUserOut]
    total: int


class TemporaryPasswordOut(BaseModel):
    temporary_password: str = Field(description="Se entrega una sola vez; no queda guardada")


class UserCreatedOut(TemporaryPasswordOut):
    user: ManagedUserOut


def get_users(request: Request) -> UserService:
    service: UserService = request.app.state.users
    return service


UsersDep = Annotated[UserService, Depends(get_users)]


def _output(user: User, users: UserService) -> ManagedUserOut:
    result = ManagedUserOut.model_validate(user, from_attributes=True)
    now = users.clock()
    locks = [at for at in (user.locked_until, user.origin_locked_until) if at and at > now]
    result.locked_until = max(locks, default=None)
    return result


@router.get("")
def list_users(
    users: UsersDep,
    text: Annotated[SearchText, Query(alias="q", description="Nombre o usuario")] = "",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    role: Role | None = None,
    custom_role_id: uuid.UUID | None = None,
    status: UserStatus | None = None,
) -> UserListOut:
    items, total = users.list(limit, offset, text, role, custom_role_id, status)
    return UserListOut(items=[_output(item, users) for item in items], total=total)


@router.post("", status_code=201, dependencies=[Depends(require_csrf)])
def create_user(data: UserCreateIn, users: UsersDep) -> UserCreatedOut:
    user, password = users.create(data.username, data.full_name, data.role, data.custom_role_id)
    return UserCreatedOut(user=_output(user, users), temporary_password=password)


@router.patch("/{user_id}", dependencies=[Depends(require_csrf)])
def update_user(user_id: uuid.UUID, data: UserUpdateIn, users: UsersDep) -> ManagedUserOut:
    return _output(users.update(user_id, UserChanges(**data.model_dump())), users)


@router.post("/{user_id}/unlock", dependencies=[Depends(require_csrf)])
def unlock_user(user_id: uuid.UUID, users: UsersDep) -> ManagedUserOut:
    return _output(users.unlock(user_id), users)


@router.post("/{user_id}/reset-password", dependencies=[Depends(require_csrf)])
def reset_password(user_id: uuid.UUID, users: UsersDep) -> TemporaryPasswordOut:
    return TemporaryPasswordOut(temporary_password=users.reset_password(user_id))
