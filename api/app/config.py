from datetime import datetime, timedelta, timezone, tzinfo
import os
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BASE_DIR / "menueng_local.db"


def _resolve_business_tz(tz_name: str, fallback_offset_hours: float = 7.0) -> tzinfo:
    try:
        return ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return timezone(timedelta(hours=fallback_offset_hours))


class Settings:
    APP_NAME: str = "MenuEng Pro — FastAPI Analytics & POS Engine"
    APP_VERSION: str = "2.0.0"
    PORT: int = int(os.getenv("PORT", "8000"))
    APP_TIMEZONE: str = os.getenv("APP_TIMEZONE", "Asia/Bangkok")
    APP_TZ_OFFSET_HOURS: float = float(os.getenv("APP_TZ_OFFSET_HOURS", "7"))
    BUSINESS_TZ: tzinfo = _resolve_business_tz(APP_TIMEZONE, APP_TZ_OFFSET_HOURS)
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://dev_user:dev_password@localhost:5434/menueng_v2_db",
    )
    SQLITE_FALLBACK_URL: str = f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
    ALLOW_SQLITE_FALLBACK: bool = (
        os.getenv("ALLOW_SQLITE_FALLBACK", "true").lower() == "true"
    )
    JWT_SECRET: str = os.getenv(
        "JWT_SECRET", "menueng-pro-v2-dev-jwt-secret-key-change-in-prod"
    )
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))
    ROLE_PINS: dict[str, str] = {
        "manager": os.getenv("MANAGER_PIN", "1234"),
        "cashier": os.getenv("CASHIER_PIN", "2222"),
        "kitchen": os.getenv("KITCHEN_PIN", "3333"),
    }
    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
        ).split(",")
        if origin.strip()
    ]


settings = Settings()


def business_now() -> datetime:
    """Returns current timestamp converted to the configured restaurant business timezone (default Asia/Bangkok UTC+7)."""
    return datetime.now(timezone.utc).astimezone(settings.BUSINESS_TZ)
