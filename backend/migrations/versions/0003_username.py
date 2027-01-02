"""Ingreso con nombre de usuario en lugar de correo.

Revision ID: 0003
Revises: 0002
"""

import re

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("username", sa.Text()))
    connection = op.get_bind()
    taken: set[str] = set()
    for row in connection.execute(sa.text("SELECT id, email FROM users ORDER BY created_at, id")):
        # La parte anterior a la arroba, ajustada al formato nuevo y sin repetir.
        base = re.sub(r"[^a-z0-9]+", ".", row.email.split("@")[0].lower()).strip(".")[:30]
        base = base.strip(".") if len(base.strip(".")) >= 3 else f"usuario.{base}".strip(".")
        username, number = base, 2
        while username in taken:
            username, number = f"{base}{number}", number + 1
        taken.add(username)
        connection.execute(
            sa.text("UPDATE users SET username = :username WHERE id = :id"),
            {"username": username, "id": row.id},
        )
    op.alter_column("users", "username", nullable=False)
    op.create_unique_constraint("uq_users_username", "users", ["username"])
    op.create_check_constraint("ck_users_username_lowercase", "users", "username = lower(username)")
    op.drop_index("uq_users_email_lower", "users")
    op.drop_column("users", "email")


def downgrade() -> None:
    # El correo original no se conserva: se usa un dominio reservado que no existe.
    op.add_column("users", sa.Column("email", sa.Text()))
    op.execute("UPDATE users SET email = username || '@example.invalid'")
    op.alter_column("users", "email", nullable=False)
    op.create_index("uq_users_email_lower", "users", [sa.text("lower(email)")], unique=True)
    op.drop_column("users", "username")
