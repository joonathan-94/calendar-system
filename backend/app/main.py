from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, HTTPException
from starlette.middleware.gzip import GZipMiddleware

from app import __version__
from app.core import health
from app.core.config import Settings
from app.core.database import Clock, build_engine, build_session_factory, utc_now
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.core.static import serve_frontend
from app.modules.availability import api as availability_api
from app.modules.availability import blocks_api, slots_api
from app.modules.availability.application import AvailabilityService
from app.modules.availability.blocks import BlockService
from app.modules.availability.slot_search import SlotService
from app.modules.bookings import agenda_api, display_api
from app.modules.bookings import api as bookings_api
from app.modules.bookings.agenda import AgendaService
from app.modules.bookings.application import BookingService
from app.modules.bookings.display import DisplayService
from app.modules.catalog import api as catalog_api
from app.modules.catalog.application import CatalogService
from app.modules.identity import activity_api, roles_api, users_api
from app.modules.identity import api as identity_api
from app.modules.identity.application import IdentityService
from app.modules.identity.audit import ActivityService
from app.modules.identity.roles import RoleService
from app.modules.identity.users import UserService
from app.modules.reports import api as reports_api
from app.modules.reports.application import DashboardService, ReportService
from app.modules.settings import api as settings_api
from app.modules.settings import branding_api, security_api
from app.modules.settings.application import SettingsService
from app.modules.settings.branding import BrandingService

ALL_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"]


def create_app(settings: Settings | None = None, clock: Clock = utc_now) -> FastAPI:
    settings = settings or Settings()
    configure_logging(settings.log_level)
    engine = build_engine(settings.database_dsn())

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        engine.dispose()

    development = settings.app_env == "development"
    app = FastAPI(
        title="Calendar System",
        version=__version__,
        lifespan=lifespan,
        docs_url="/docs" if development else None,
        redoc_url=None,
        openapi_url="/openapi.json" if development else None,
    )
    app.state.engine = engine
    app.state.settings = settings
    sessions = build_session_factory(engine)
    app.state.identity = IdentityService(sessions, clock)
    app.state.users = UserService(sessions, clock)
    app.state.roles = RoleService(sessions, clock)
    app.state.activity = ActivityService(sessions)
    app.state.company_settings = SettingsService(sessions, clock)
    app.state.branding = BrandingService(sessions)
    app.state.catalog = CatalogService(sessions, clock)
    app.state.availability = AvailabilityService(sessions, clock)
    app.state.blocks = BlockService(sessions, clock)
    app.state.slots = SlotService(sessions, clock)
    app.state.agenda = AgendaService(sessions, clock)
    app.state.display = DisplayService(sessions, clock)
    app.state.bookings = BookingService(sessions, clock)
    app.state.reports = ReportService(sessions, clock)
    app.state.dashboard = DashboardService(sessions, clock)
    # Ninguna respuesta mezcla el token CSRF con datos que envíe quien la pide.
    app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)
    app.add_middleware(RequestContextMiddleware)
    register_error_handlers(app)
    app.include_router(health.router)
    api = APIRouter(prefix="/api/v1")
    for router in (
        identity_api.router,
        users_api.router,
        roles_api.router,
        activity_api.own_router,
        activity_api.router,
        security_api.router,
        security_api.defaults_router,
        settings_api.router,
        branding_api.public_router,
        branding_api.router,
        catalog_api.router,
        availability_api.router,
        blocks_api.router,
        slots_api.router,
        bookings_api.router,
        agenda_api.router,
        display_api.router,
        reports_api.router,
        reports_api.dashboard_router,
    ):
        api.include_router(router)
    app.include_router(api)

    @app.api_route("/api/{path:path}", methods=ALL_METHODS, include_in_schema=False)
    def unknown_api_route(path: str) -> None:
        raise HTTPException(404)

    if settings.frontend_dist_dir:
        serve_frontend(app, settings.frontend_dist_dir)
    return app
