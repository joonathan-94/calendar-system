from pathlib import Path
from typing import Literal, Self

from pydantic import Field, PostgresDsn, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Configuración leída solo de variables de entorno (y de backend/.env si existe)."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", extra="ignore", hide_input_in_errors=True
    )

    app_env: Literal["development", "production"] = "production"
    database_url: SecretStr
    secret_key: SecretStr = Field(min_length=32)
    public_origin: str = Field(pattern=r"^https?://[^/]+$")
    session_cookie_secure: bool = True
    session_ttl_hours: int = Field(default=12, gt=0)
    session_idle_minutes: int = Field(default=120, gt=0)
    display_session_ttl_days: int = Field(default=30, gt=0)
    default_timezone: str = "America/Santiago"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    frontend_dist_dir: Path | None = None

    @model_validator(mode="after")
    def require_secure_cookie_in_production(self) -> Self:
        if self.app_env == "production" and not self.session_cookie_secure:
            raise ValueError("SESSION_COOKIE_SECURE=false solo se admite en desarrollo")
        return self

    def database_dsn(self) -> str:
        url = self.database_url.get_secret_value()
        PostgresDsn(url)
        return url

    @property
    def session_cookie_name(self) -> str:
        # El prefijo __Host- exige Secure y evita compartir la cookie entre subdominios.
        return "__Host-cs_session" if self.session_cookie_secure else "cs_session"
