import logging
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

logger = logging.getLogger("menueng.database")


class Base(DeclarativeBase):
    pass


def _normalize_db_url(raw_url: str) -> str:
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw_url


def _create_resilient_engine() -> tuple[Engine, str]:
    primary_url = _normalize_db_url(settings.DATABASE_URL)

    # Direct SQLite URL (e.g., pytest or explicit local mode)
    if primary_url.startswith("sqlite"):
        eng = create_engine(
            primary_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
        return eng, "SQLite"

    # Attempt PostgreSQL connection first
    try:
        pg_engine = create_engine(
            primary_url,
            pool_pre_ping=True,
            connect_args={"connect_timeout": 2},
            future=True,
        )
        with pg_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        logger.info("Connected to PostgreSQL successfully.")
        return pg_engine, "PostgreSQL"
    except Exception as exc:
        if not settings.ALLOW_SQLITE_FALLBACK:
            raise
        logger.warning(
            "PostgreSQL unreachable (%s). Falling back to local SQLite database at %s",
            exc,
            settings.SQLITE_FALLBACK_URL,
        )
        sqlite_engine = create_engine(
            settings.SQLITE_FALLBACK_URL,
            connect_args={"check_same_thread": False},
            future=True,
        )
        return sqlite_engine, "SQLite (Local Fallback)"


engine, active_database_driver = _create_resilient_engine()

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)
