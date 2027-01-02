"""Marca de la empresa.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

INSTANT = sa.DateTime(timezone=True)
CHECKS = {
    "accent_color": "accent_color ~ '^#[0-9a-f]{6}$'",
    "default_theme": "default_theme IN ('system', 'light', 'dark')",
    "login_message": "char_length(login_message) <= 160",
}


def upgrade() -> None:
    table = "company_settings"
    op.add_column(table, sa.Column("accent_color", sa.Text()))
    op.add_column(
        table, sa.Column("default_theme", sa.Text(), nullable=False, server_default="system")
    )
    op.add_column(table, sa.Column("login_message", sa.Text()))
    op.add_column(
        table,
        sa.Column("show_logo_on_display", sa.Boolean(), nullable=False, server_default="true"),
    )
    for column, condition in CHECKS.items():
        op.create_check_constraint(f"ck_{table}_{column}", table, condition)
    op.create_table(
        "brand_assets",
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("content_type", sa.Text(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("sha256", sa.Text(), nullable=False),
        sa.Column("created_at", INSTANT, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", INSTANT, nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("kind", name="pk_brand_assets"),
        sa.CheckConstraint(
            "kind IN ('logo_light', 'logo_dark', 'icon')", name="ck_brand_assets_kind"
        ),
        sa.CheckConstraint(
            "content_type IN ('image/png', 'image/jpeg', 'image/webp')",
            name="ck_brand_assets_content_type",
        ),
        sa.CheckConstraint("octet_length(content) <= 524288", name="ck_brand_assets_content_size"),
    )


def downgrade() -> None:
    op.drop_table("brand_assets")
    for column in (*CHECKS, "show_logo_on_display"):
        op.drop_column("company_settings", column)
