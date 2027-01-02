"""Administración de la instancia: python -m app.cli --help"""

import argparse
import sys
from collections.abc import Sequence
from getpass import getpass

from app.core.config import Settings
from app.core.database import build_engine, build_session_factory, utc_now
from app.modules.identity.application import IdentityError, IdentityService, build_session_policy


def _ask_password() -> str:
    # Nunca se recibe como argumento: quedaría en el historial de la terminal.
    password = getpass("Contraseña (mínimo 12 caracteres; no se ve al escribir): ")
    if password != getpass("Repita la contraseña: "):
        raise IdentityError("Las contraseñas no coinciden")
    return password


def main(argv: Sequence[str] | None = None, settings: Settings | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init", help="crear la empresa y el primer administrador")
    commands.add_parser("recover-admin", help="recuperar el acceso de un administrador")
    args = parser.parse_args(argv)

    settings = settings or Settings()
    engine = build_engine(settings.database_dsn())
    service = IdentityService(
        build_session_factory(engine), build_session_policy(settings), utc_now
    )
    try:
        if args.command == "init":
            company = input("Nombre de la empresa: ")
            default = settings.default_timezone
            timezone = input(f"Zona horaria [{default}]: ").strip() or default
            full_name = input("Nombre del administrador: ")
            username = input("Nombre de usuario para ingresar (ej. tony.soprano): ")
            service.initialize(company, timezone, full_name, username, _ask_password())
            print(f"Instancia inicializada. Ingrese con el usuario: {username.strip().lower()}")
        else:
            username = input("Nombre de usuario del administrador: ")
            service.recover_admin(username, _ask_password())
            print("Acceso recuperado. Se cerraron las sesiones anteriores.")
    except IdentityError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()
    return 0


if __name__ == "__main__":
    sys.exit(main())
