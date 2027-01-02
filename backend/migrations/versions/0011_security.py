"""Reglas de seguridad, bloqueo por origen, registro de actividad y reglas por defecto.

Revision ID: 0011
Revises: 0010
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

RULES = (
    ("password_min_length", 12, 12, 64),
    ("max_failed_logins", 5, 3, 10),
    ("lock_minutes", 15, 5, 1440),
    ("session_idle_minutes", 120, 5, 480),
    ("session_ttl_hours", 12, 1, 24),
    ("display_session_days", 30, 1, 90),
)


def upgrade() -> None:
    for name, default, low, high in RULES:
        column = sa.Column(name, sa.Integer(), server_default=str(default), nullable=False)
        op.add_column("company_settings", column)
        op.create_check_constraint(
            f"ck_company_settings_{name}", "company_settings", f"{name} BETWEEN {low} AND {high}"
        )
    op.add_column("company_settings", sa.Column("calendar_defaults", postgresql.JSONB()))
    op.create_table(
        "login_locks",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("origin", sa.Text(), nullable=False),
        sa.Column("failures", sa.Integer(), nullable=False),
        sa.Column("locked_until", sa.DateTime(timezone=True)),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_login_locks_user_id_users"),
        sa.PrimaryKeyConstraint("user_id", "origin", name="pk_login_locks"),
    )
    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("actor_user_id", sa.Uuid()),
        sa.Column("actor", sa.Text()),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("target", sa.Text()),
        sa.Column("ip_address", postgresql.INET()),
        sa.ForeignKeyConstraint(
            ["actor_user_id"], ["users.id"], name="fk_audit_events_actor_user_id_users"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_audit_events"),
    )
    op.create_index("ix_audit_events_at", "audit_events", ["at"])
    op.create_index("ix_audit_events_ip_address_at", "audit_events", ["ip_address", "at"])


def downgrade() -> None:
    op.drop_table("audit_events")
    op.drop_table("login_locks")
    op.drop_column("company_settings", "calendar_defaults")
    for name, *_ in RULES:
        op.drop_constraint(f"ck_company_settings_{name}", "company_settings")
        op.drop_column("company_settings", name)
