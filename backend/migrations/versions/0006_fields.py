"""Campos extra, nombre del cliente o asunto y ubicación de los recursos.

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("calendars", sa.Column("subject_label", sa.Text()))
    op.add_column("resources", sa.Column("location", sa.Text()))
    op.drop_index("uq_resources_name_lower", "resources")
    op.create_index(
        "uq_resources_name_location",
        "resources",
        [sa.text("lower(name)"), sa.text("COALESCE(lower(location), '')")],
        unique=True,
    )
    flags = ("required", "show_in_summary", "visible_on_display", "is_active")
    op.create_table(
        "calendar_fields",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("calendar_id", sa.Uuid(), sa.ForeignKey("calendars.id"), nullable=False),
        sa.Column("key", sa.Text(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("options", JSONB()),
        *(sa.Column(name, sa.Boolean(), nullable=False) for name in flags),
        *(
            sa.Column(
                name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
            )
            for name in ("created_at", "updated_at")
        ),
        sa.UniqueConstraint("calendar_id", "key", name="uq_calendar_fields_calendar_id_key"),
        sa.CheckConstraint("key ~ '^[a-z][a-z0-9_]{0,39}$'", name="ck_calendar_fields_key"),
        sa.CheckConstraint(
            "type IN ('text', 'number', 'select', 'boolean', 'date')",
            name="ck_calendar_fields_type",
        ),
        sa.CheckConstraint(
            "(type = 'select') = (options IS NOT NULL)", name="ck_calendar_fields_options"
        ),
    )


def downgrade() -> None:
    op.drop_table("calendar_fields")
    op.drop_index("uq_resources_name_location", "resources")
    # Sin ubicación, el nombre debe volver a ser único por sí solo.
    op.execute(
        "UPDATE resources SET name = name || ' (' || location || ')' WHERE location IS NOT NULL"
    )
    op.create_index("uq_resources_name_lower", "resources", [sa.text("lower(name)")], unique=True)
    op.drop_column("resources", "location")
    op.drop_column("calendars", "subject_label")
