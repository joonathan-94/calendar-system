import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.core.search import SearchText
from app.modules.identity.api import StrictModel, require, require_csrf
from app.modules.identity.domain import Permission, Role, is_valid_username, normalize_username
from app.modules.identity.users import UserChanges, UserService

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


class UserUpdateIn(StrictModel):
    username: Username | None = None
    full_name: Name | None = None
    role: Role | None = None
    is_active: bool | None = None


class ManagedUserOut(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    role: Role
    is_active: bool
    must_change_password: bool
    created_at: datetime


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


@router.get("")
def list_users(
    users: UsersDep,
    text: Annotated[SearchText, Query(alias="q", description="Nombre o usuario")] = "",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> UserListOut:
    items, total = users.list(limit, offset, text)
    return UserListOut(
        items=[ManagedUserOut.model_validate(item, from_attributes=True) for item in items],
        total=total,
    )


@router.post("", status_code=201, dependencies=[Depends(require_csrf)])
def create_user(data: UserCreateIn, users: UsersDep) -> UserCreatedOut:
    user, password = users.create(data.username, data.full_name, data.role)
    return UserCreatedOut(
        user=ManagedUserOut.model_validate(user, from_attributes=True), temporary_password=password
    )


@router.patch("/{user_id}", dependencies=[Depends(require_csrf)])
def update_user(user_id: uuid.UUID, data: UserUpdateIn, users: UsersDep) -> ManagedUserOut:
    user = users.update(user_id, UserChanges(**data.model_dump()))
    return ManagedUserOut.model_validate(user, from_attributes=True)


@router.post("/{user_id}/reset-password", dependencies=[Depends(require_csrf)])
def reset_password(user_id: uuid.UUID, users: UsersDep) -> TemporaryPasswordOut:
    return TemporaryPasswordOut(temporary_password=users.reset_password(user_id))
