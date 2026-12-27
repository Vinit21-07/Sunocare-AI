from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.rate_limit import (
    guest_resume_rate_limiter,
    guest_start_rate_limiter,
    login_rate_limiter,
    file_upload_rate_limiter,
    reply_file_rate_limiter,
    stt_rate_limiter,
    translate_rate_limiter,
    tts_rate_limiter,
)
from app.db.session import get_db
from app.main import app


def _test_database_url() -> str:
    settings = get_settings()
    url = make_url(settings.DATABASE_URL)
    return url.set(database="sunocare_test").render_as_string(hide_password=False)


def _admin_database_url() -> str:
    settings = get_settings()
    url = make_url(settings.DATABASE_URL)
    return url.set(database="postgres").render_as_string(hide_password=False)


@pytest.fixture(scope="session")
def test_engine():
    """Create the isolated sunocare_test database and apply Alembic migrations."""
    admin_engine = create_engine(_admin_database_url(), isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_database WHERE datname = 'sunocare_test'")
        ).scalar()
        if not exists:
            conn.execute(text("CREATE DATABASE sunocare_test"))
    admin_engine.dispose()

    test_url = _test_database_url()
    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic" / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", test_url)

    # Use a fresh schema so every run verifies the complete migration chain.
    engine = create_engine(test_url, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP SCHEMA public CASCADE")
        connection.exec_driver_sql("CREATE SCHEMA public")
    command.upgrade(alembic_cfg, "head")

    yield engine
    engine.dispose()


@pytest.fixture()
def db_session(test_engine) -> Generator[Session, None, None]:
    """Provide a clean database session per test, truncating tables afterwards."""
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        with test_engine.begin() as conn:
            conn.execute(
                text("TRUNCATE TABLE patient_profiles, consultations, users RESTART IDENTITY CASCADE")
            )


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to sunocare_test with clean rate limits."""
    login_rate_limiter.clear_all()
    stt_rate_limiter.clear_all()
    translate_rate_limiter.clear_all()
    tts_rate_limiter.clear_all()
    guest_start_rate_limiter.clear_all()
    guest_resume_rate_limiter.clear_all()
    file_upload_rate_limiter.clear_all()
    reply_file_rate_limiter.clear_all()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    login_rate_limiter.clear_all()
    stt_rate_limiter.clear_all()
    translate_rate_limiter.clear_all()
    tts_rate_limiter.clear_all()
    guest_start_rate_limiter.clear_all()
    guest_resume_rate_limiter.clear_all()
    file_upload_rate_limiter.clear_all()
    reply_file_rate_limiter.clear_all()
