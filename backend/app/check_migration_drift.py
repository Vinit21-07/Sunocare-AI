"""Fresh-migration/schema-drift CI command (run only against sunocare_ci)."""
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url

from app.core.config import get_settings


def main() -> None:
    settings = get_settings()
    url = make_url(settings.DATABASE_URL)
    if url.database != "sunocare_ci":
        raise SystemExit("Refusing to reset schema: DATABASE_URL must target sunocare_ci.")

    engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP SCHEMA public CASCADE")
        connection.exec_driver_sql("CREATE SCHEMA public")
    engine.dispose()

    config = Config("alembic/alembic.ini")
    config.set_main_option("sqlalchemy.url", settings.DATABASE_URL.replace("%", "%%"))
    command.upgrade(config, "head")
    command.check(config)


if __name__ == "__main__":
    main()
