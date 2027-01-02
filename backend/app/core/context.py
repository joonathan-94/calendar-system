"""Quién hace la petición en curso y desde dónde, para el registro de actividad."""

import uuid
from contextvars import ContextVar
from dataclasses import dataclass
from ipaddress import ip_address


@dataclass
class RequestContext:
    ip: str | None = None
    # Los completa la dependencia de sesión; el objeto se comparte entre hilos de la petición.
    actor_id: uuid.UUID | None = None
    actor: str | None = None


_current: ContextVar[RequestContext | None] = ContextVar("request_context", default=None)


def request_context() -> RequestContext:
    return _current.get() or RequestContext()


def start_context(host: str | None) -> None:
    try:
        ip = str(ip_address(host)) if host else None
    except ValueError:
        ip = None
    _current.set(RequestContext(ip=ip))
