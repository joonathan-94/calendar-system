from sqlalchemy import CheckConstraint, LargeBinary, SmallInteger
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin
from app.modules.identity.domain import SECURITY_LIMITS, SecurityPolicy
from app.modules.settings.domain import ThemeChoice


class CompanySettings(TimestampMixin, Base):
    """Datos y marca de la única empresa de la instancia (DR-01)."""

    __tablename__ = "company_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="single_row"),
        CheckConstraint("accent_color ~ '^#[0-9a-f]{6}$'", name="accent_color"),
        CheckConstraint("default_theme IN ('system', 'light', 'dark')", name="default_theme"),
        CheckConstraint("char_length(login_message) <= 160", name="login_message"),
        *(
            CheckConstraint(f"{column} BETWEEN {low} AND {high}", name=column)
            for column, (low, high) in SECURITY_LIMITS.items()
        ),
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
    password_min_length: Mapped[int] = mapped_column(server_default="12")
    max_failed_logins: Mapped[int] = mapped_column(server_default="5")
    lock_minutes: Mapped[int] = mapped_column(server_default="15")
    session_idle_minutes: Mapped[int] = mapped_column(server_default="120")
    session_ttl_hours: Mapped[int] = mapped_column(server_default="12")
    display_session_days: Mapped[int] = mapped_column(server_default="30")
    # Lo que se propone al crear un calendario; sin valor, lo de fábrica.
    calendar_defaults: Mapped[dict[str, object] | None] = mapped_column(JSONB(none_as_null=True))

    @property
    def security(self) -> SecurityPolicy:
        return SecurityPolicy(**{name: getattr(self, name) for name in SECURITY_LIMITS})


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
