"""Flujo del día: llegada e inicio de la atención.

Revision ID: 0009
Revises: 0008
"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for name in ("arrived_at", "service_started_at"):
        op.add_column("bookings", sa.Column(name, sa.DateTime(timezone=True)))
    op.create_check_constraint(
        "ck_bookings_day_flow",
        "bookings",
        "service_started_at IS NULL OR arrived_at IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_constraint("ck_bookings_day_flow", "bookings", type_="check")
    op.drop_column("bookings", "service_started_at")
    op.drop_column("bookings", "arrived_at")
