from sqlalchemy import CheckConstraint, LargeBinary, SmallInteger
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin
from app.modules.settings.domain import ThemeChoice


class CompanySettings(TimestampMixin, Base):
    """Datos y marca de la única empresa de la instancia (DR-01)."""

    __tablename__ = "company_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="single_row"),
        CheckConstraint("accent_color ~ '^#[0-9a-f]{6}$'", name="accent_color"),
        CheckConstraint("default_theme IN ('system', 'light', 'dark')", name="default_theme"),
        CheckConstraint("char_length(login_message) <= 160", name="login_message"),
    )

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    name: Mapped[str]
    timezone: Mapped[str]
    accent_color: Mapped[str | None]
    default_theme: Mapped[str] = mapped_column(
        default=ThemeChoice.SYSTEM, server_default=ThemeChoice.SYSTEM
    )
    login_message: Mapped[str | None]
    show_logo_on_display: Mapped[bool] = mapped_column(default=True, server_default="true")


class BrandAsset(TimestampMixin, Base):
    __tablename__ = "brand_assets"
    __table_args__ = (
        CheckConstraint("kind IN ('logo_light', 'logo_dark', 'icon')", name="kind"),
        CheckConstraint(
            "content_type IN ('image/png', 'image/jpeg', 'image/webp')", name="content_type"
        ),
        CheckConstraint("octet_length(content) <= 524288", name="content_size"),
    )

    kind: Mapped[str] = mapped_column(primary_key=True)
    content_type: Mapped[str]
    content: Mapped[bytes] = mapped_column(LargeBinary)
    sha256: Mapped[str]
