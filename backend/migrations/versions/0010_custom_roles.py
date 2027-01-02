"""Roles propios y último ingreso.

Revision ID: 0010
Revises: 0009
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

ROLES = "'admin', 'supervisor', 'operator', 'requester', 'viewer'"


def upgrade() -> None:
    op.create_table(
        "custom_roles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("permissions", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_custom_roles"),
    )
    op.create_index("uq_custom_roles_name", "custom_roles", [sa.text("lower(name)")], unique=True)
    op.add_column("users", sa.Column("custom_role_id", sa.Uuid()))
    op.add_column("users", sa.Column("last_login_at", sa.DateTime(timezone=True)))
    op.create_foreign_key(
        "fk_users_custom_role_id_custom_roles", "users", "custom_roles", ["custom_role_id"], ["id"]
    )
    op.create_index("ix_users_custom_role_id", "users", ["custom_role_id"])
    op.drop_constraint("ck_users_role", "users")
    op.create_check_constraint("ck_users_role", "users", f"role IN ({ROLES}, 'custom')")
    op.create_check_constraint(
        "ck_users_custom_role", "users", "(role = 'custom') = (custom_role_id IS NOT NULL)"
    )


def downgrade() -> None:
    # Quien tenía un rol propio queda con el de menos acceso.
    op.drop_constraint("ck_users_custom_role", "users")
    op.execute("UPDATE users SET role = 'viewer' WHERE role = 'custom'")
    op.drop_constraint("ck_users_role", "users")
    op.create_check_constraint("ck_users_role", "users", f"role IN ({ROLES})")
    op.drop_index("ix_users_custom_role_id", "users")
    op.drop_constraint("fk_users_custom_role_id_custom_roles", "users")
    op.drop_column("users", "custom_role_id")
    op.drop_column("users", "last_login_at")
    op.drop_index("uq_custom_roles_name", "custom_roles")
    op.drop_table("custom_roles")
