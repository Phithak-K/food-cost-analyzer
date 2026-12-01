import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BASE_DIR / "menueng_local.db"


class Settings:
    APP_NAME: str = "MenuEng Pro — FastAPI Analytics & POS Engine"
    APP_VERSION: str = "2.0.0"
    PORT: int = int(os.getenv("PORT", "8000"))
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
