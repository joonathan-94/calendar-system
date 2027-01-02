"""Bloqueos de disponibilidad.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "availability_blocks",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("resource_id", sa.Uuid(), sa.ForeignKey("resources.id")),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column("start_minute", sa.SmallInteger()),
        sa.Column("end_minute", sa.SmallInteger()),
        sa.Column("reason", sa.Text()),
        sa.Column("created_by_user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        *(
            sa.Column(
                name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
            )
            for name in ("created_at", "updated_at")
        ),
        sa.CheckConstraint("ends_on >= starts_on", name="ck_availability_blocks_dates"),
        # Sin COALESCE, una sola hora nula dejaría la condición en nulo y se aceptaría.
        sa.CheckConstraint(
            "(start_minute IS NULL AND end_minute IS NULL) OR COALESCE("
            "start_minute >= 0 AND end_minute <= 1440 AND start_minute < end_minute, false)",
            name="ck_availability_blocks_minutes",
        ),
    )
    op.create_index(
        "ix_availability_blocks_starts_on_ends_on", "availability_blocks", ["starts_on", "ends_on"]
    )


def downgrade() -> None:
    op.drop_table("availability_blocks")
