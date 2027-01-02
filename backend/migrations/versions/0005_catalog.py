"""Calendarios, recursos y horario semanal.

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _timestamps() -> list[sa.Column[object]]:
    return [
        sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())
        for name in ("created_at", "updated_at")
    ]


def _integers(*names: str) -> list[sa.Column[int]]:
    return [sa.Column(name, sa.Integer(), nullable=False) for name in names]


def _booleans(*names: str) -> list[sa.Column[bool]]:
    return [sa.Column(name, sa.Boolean(), nullable=False) for name in names]


def upgrade() -> None:
    op.create_table(
        "calendars",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("color", sa.Text(), nullable=False),
        *_integers(
            "block_minutes",
            "slot_step_minutes",
            "buffer_minutes",
            "max_blocks",
            "change_window_minutes",
            "min_notice_minutes",
            "max_advance_days",
        ),
        *_booleans("allow_no_show", "day_flow_enabled", "show_subject_on_display", "is_active"),
        *_timestamps(),
        sa.CheckConstraint(
            "block_minutes BETWEEN 5 AND 480 AND block_minutes % 5 = 0", name="ck_calendars_block"
        ),
        sa.CheckConstraint(
            "slot_step_minutes BETWEEN 5 AND 480 AND slot_step_minutes % 5 = 0",
            name="ck_calendars_step",
        ),
        sa.CheckConstraint(
            "buffer_minutes BETWEEN 0 AND 240 AND buffer_minutes % 5 = 0",
            name="ck_calendars_buffer",
        ),
        sa.CheckConstraint("max_blocks BETWEEN 1 AND 12", name="ck_calendars_max_blocks"),
        sa.CheckConstraint("change_window_minutes >= 0", name="ck_calendars_change_window"),
        sa.CheckConstraint("min_notice_minutes >= 0", name="ck_calendars_min_notice"),
        sa.CheckConstraint("max_advance_days BETWEEN 1 AND 730", name="ck_calendars_max_advance"),
    )
    op.create_table(
        "resources",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("timezone", sa.Text()),
        *_booleans("is_active"),
        *_timestamps(),
    )
    for table in ("calendars", "resources"):
        op.create_index(f"uq_{table}_name_lower", table, [sa.text("lower(name)")], unique=True)

    op.create_table(
        "calendar_resources",
        sa.Column("calendar_id", sa.Uuid(), sa.ForeignKey("calendars.id"), primary_key=True),
        sa.Column("resource_id", sa.Uuid(), sa.ForeignKey("resources.id"), primary_key=True),
        *_booleans("is_active"),
        *_timestamps(),
    )
    op.create_index("ix_calendar_resources_resource_id", "calendar_resources", ["resource_id"])

    op.create_table(
        "availability_rules",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("resource_id", sa.Uuid(), sa.ForeignKey("resources.id"), nullable=False),
        sa.Column("weekday", sa.SmallInteger(), nullable=False),
        sa.Column("start_minute", sa.SmallInteger(), nullable=False),
        sa.Column("end_minute", sa.SmallInteger(), nullable=False),
        *_timestamps(),
        sa.CheckConstraint("weekday BETWEEN 1 AND 7", name="ck_availability_rules_weekday"),
        sa.CheckConstraint(
            "start_minute >= 0 AND end_minute <= 1440 AND start_minute < end_minute",
            name="ck_availability_rules_minutes",
        ),
    )
    op.create_index(
        "ix_availability_rules_resource_id_weekday",
        "availability_rules",
        ["resource_id", "weekday"],
    )
    op.execute(
        "ALTER TABLE availability_rules ADD CONSTRAINT availability_rules_no_overlap"
        " EXCLUDE USING gist (resource_id WITH =, weekday WITH =,"
        " int4range(start_minute, end_minute) WITH &&)"
    )


def downgrade() -> None:
    for table in ("availability_rules", "calendar_resources", "resources", "calendars"):
        op.drop_table(table)
