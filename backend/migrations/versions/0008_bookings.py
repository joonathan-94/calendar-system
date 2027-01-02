"""Reservas y su historial.

Revision ID: 0008
Revises: 0007
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def _instant(name: str, **options: object) -> sa.Column[object]:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, **options)  # type: ignore[arg-type]


def upgrade() -> None:
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("calendar_id", sa.Uuid(), nullable=False),
        sa.Column("resource_id", sa.Uuid(), nullable=False),
        sa.Column("requested_by_user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("subject", sa.Text(), nullable=False),
        _instant("start_at"),
        _instant("end_at"),
        _instant("occupied_until"),
        sa.Column("blocks", sa.SmallInteger(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("extra_data", JSONB(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        _instant("created_at", server_default=sa.func.now()),
        _instant("updated_at", server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["calendar_id", "resource_id"],
            ["calendar_resources.calendar_id", "calendar_resources.resource_id"],
            name="fk_bookings_calendar_resource",
        ),
        sa.CheckConstraint("char_length(subject) BETWEEN 1 AND 120", name="ck_bookings_subject"),
        sa.CheckConstraint(
            "end_at > start_at AND occupied_until >= end_at", name="ck_bookings_interval"
        ),
        sa.CheckConstraint("blocks >= 1", name="ck_bookings_blocks"),
        sa.CheckConstraint(
            "status IN ('confirmed', 'cancelled', 'completed', 'no_show')",
            name="ck_bookings_status",
        ),
        sa.CheckConstraint("jsonb_typeof(extra_data) = 'object'", name="ck_bookings_extra_data"),
    )
    for columns in (
        ["start_at"],
        ["resource_id", "start_at"],
        ["requested_by_user_id", "start_at"],
    ):
        op.create_index(f"ix_bookings_{'_'.join(columns)}", "bookings", columns)
    op.execute(
        "ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap"
        " EXCLUDE USING gist (resource_id WITH =,"
        " tstzrange(start_at, occupied_until, '[)') WITH &&) WHERE (status <> 'cancelled')"
    )

    op.create_table(
        "booking_events",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("booking_id", sa.Uuid(), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("event_type", sa.Text(), nullable=False),
        sa.Column("previous_values", JSONB(), nullable=False),
        sa.Column("reason", sa.Text()),
        sa.Column("outside_window", sa.Boolean(), nullable=False),
        _instant("occurred_at"),
    )
    op.create_index(
        "ix_booking_events_booking_id_occurred_at", "booking_events", ["booking_id", "occurred_at"]
    )


def downgrade() -> None:
    op.drop_table("booking_events")
    op.drop_table("bookings")
