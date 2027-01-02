from alembic import context

from app.core.config import Settings
from app.core.database import build_engine

url = context.config.attributes.get("database_url") or Settings().database_dsn()
engine = build_engine(url)

with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()
