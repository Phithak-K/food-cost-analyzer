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
    from sqlalchemy import inspect

    Base.metadata.create_all(bind=engine)

    # Defensive schema sync: ensure v2 columns exist even if pointed at an existing DB
    required_columns: dict[str, list[tuple[str, str]]] = {
        "ingredients": [
            ("supplier", "VARCHAR(255) NOT NULL DEFAULT 'General Supplier'"),
            ("shelf_life_days", "INTEGER NOT NULL DEFAULT 7"),
        ],
        "recipes": [
            ("units_sold_monthly", "INTEGER NOT NULL DEFAULT 100"),
        ],
        "orders": [
            ("order_number", "VARCHAR(64) NOT NULL DEFAULT 'ORD-0000'"),
            ("table_number", "VARCHAR(64) NOT NULL DEFAULT 'โต๊ะ 01'"),
            ("order_type", "VARCHAR(64) NOT NULL DEFAULT 'ทานที่ร้าน (Dine-In)'"),
            ("kds_status", "VARCHAR(32) NOT NULL DEFAULT 'COOKING'"),
        ],
        "order_items": [
            ("recipe_name", "VARCHAR(255) NOT NULL DEFAULT ''"),
            ("note", "VARCHAR(255) NOT NULL DEFAULT ''"),
        ],
    }

    inspector = inspect(engine)
    with engine.begin() as conn:
        for table_name, cols in required_columns.items():
            if not inspector.has_table(table_name):
                continue
            existing = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_def in cols:
                if col_name not in existing:
                    logger.info("Adding missing column %s.%s", table_name, col_name)
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                    )

        # Apply CHECK constraints on existing PostgreSQL tables idempotently
        if engine.dialect.name == "postgresql":
            pg_checks: list[tuple[str, str, str]] = [
                ("ingredients", "ck_ingredients_current_stock_non_negative", "current_stock >= 0"),
                ("ingredients", "ck_ingredients_purchase_price_positive", "purchase_price > 0"),
                ("ingredients", "ck_ingredients_purchase_quantity_positive", "purchase_quantity > 0"),
                ("ingredients", "ck_ingredients_yield_percent_range", "yield_percent > 0 AND yield_percent <= 100"),
                ("ingredients", "ck_ingredients_min_stock_non_negative", "min_stock_alert >= 0"),
                ("ingredients", "ck_ingredients_shelf_life_positive", "shelf_life_days >= 1"),
                ("recipes", "ck_recipes_selling_price_positive", "selling_price > 0"),
                ("recipes", "ck_recipes_target_cost_range", "target_cost_percent > 0 AND target_cost_percent <= 100"),
                ("recipe_ingredients", "ck_recipe_ingredients_qty_positive", "quantity_used > 0"),
                ("orders", "ck_orders_kds_status_valid", "kds_status IN ('COOKING', 'READY', 'SERVED')"),
                ("order_items", "ck_order_items_qty_positive", "quantity > 0"),
                (
                    "stock_movements",
                    "ck_stock_movements_type_valid",
                    "movement_type IN ('RESTOCK', 'ORDER_DEDUCT', 'ORDER_VOID', 'ADJUSTMENT', 'WASTE', 'INITIAL')",
                ),
            ]
            existing_constraints = {
                row[0]
                for row in conn.execute(
                    text("SELECT conname FROM pg_constraint WHERE contype = 'c'")
                ).fetchall()
            }
            for table_name, con_name, expr in pg_checks:
                if inspector.has_table(table_name) and con_name not in existing_constraints:
                    logger.info("Adding CHECK constraint %s on %s", con_name, table_name)
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD CONSTRAINT {con_name} CHECK ({expr})")
                    )

            # Upgrade legacy DOUBLE PRECISION or lower-scale NUMERIC columns to exact fixed-point NUMERIC(p, s)
            numeric_migrations: list[tuple[str, str, int, int]] = [
                ("ingredients", "purchase_price", 12, 2),
                ("ingredients", "purchase_quantity", 12, 3),
                ("ingredients", "cost_per_base_unit", 12, 6),
                ("ingredients", "yield_percent", 5, 2),
                ("ingredients", "current_stock", 12, 3),
                ("ingredients", "min_stock_alert", 12, 3),
                ("recipes", "selling_price", 12, 2),
                ("recipes", "target_cost_percent", 5, 2),
                ("recipe_ingredients", "quantity_used", 12, 3),
                ("orders", "total_amount", 12, 2),
                ("orders", "total_cost", 12, 2),
                ("order_items", "price_per_unit", 12, 2),
                ("order_items", "cost_per_unit", 12, 2),
                ("stock_movements", "quantity_change", 12, 3),
                ("stock_movements", "balance_before", 12, 3),
                ("stock_movements", "balance_after", 12, 3),
            ]
            col_meta = {
                (row[0], row[1]): (row[2], row[3])
                for row in conn.execute(
                    text(
                        "SELECT table_name, column_name, data_type, numeric_scale "
                        "FROM information_schema.columns "
                        "WHERE table_schema = 'public'"
                    )
                ).fetchall()
            }
            for table_name, col_name, precision, scale in numeric_migrations:
                meta = col_meta.get((table_name, col_name))
                if not meta:
                    continue
                current_type, current_scale = meta
                if current_type != "numeric" or current_scale != scale:
                    logger.info(
                        "Migrating %s.%s from %s(scale=%s) to NUMERIC(%d,%d)",
                        table_name,
                        col_name,
                        current_type,
                        current_scale,
                        precision,
                        scale,
                    )
                    conn.execute(
                        text(
                            f"ALTER TABLE {table_name} "
                            f"ALTER COLUMN {col_name} TYPE NUMERIC({precision}, {scale}) "
                            f"USING ROUND({col_name}::numeric, {scale})"
                        )
                    )

            # Ensure stock_movements preserves audit trail if an ingredient is deleted (SET NULL)
            # and supports ORDER_VOID in ck_stock_movements_type_valid
            if inspector.has_table("stock_movements"):
                sm_check = conn.execute(
                    text(
                        "SELECT pg_get_constraintdef(oid) "
                        "FROM pg_constraint "
                        "WHERE conrelid = 'stock_movements'::regclass "
                        "AND conname = 'ck_stock_movements_type_valid'"
                    )
                ).scalar()
                if sm_check and "ORDER_VOID" not in sm_check:
                    logger.info("Upgrading ck_stock_movements_type_valid to allow ORDER_VOID")
                    conn.execute(
                        text(
                            "ALTER TABLE stock_movements "
                            "DROP CONSTRAINT ck_stock_movements_type_valid, "
                            "ADD CONSTRAINT ck_stock_movements_type_valid "
                            "CHECK (movement_type IN ('RESTOCK', 'ORDER_DEDUCT', 'ORDER_VOID', 'ADJUSTMENT', 'WASTE', 'INITIAL'))"
                        )
                    )

                sm_fk = conn.execute(
                    text(
                        "SELECT pg_get_constraintdef(oid) "
                        "FROM pg_constraint "
                        "WHERE conrelid = 'stock_movements'::regclass "
                        "AND conname = 'stock_movements_ingredient_id_fkey'"
                    )
                ).scalar()
                if sm_fk and "ON DELETE SET NULL" not in sm_fk:
                    logger.info("Upgrading stock_movements.ingredient_id FK to ON DELETE SET NULL")
                    conn.execute(
                        text("ALTER TABLE stock_movements ALTER COLUMN ingredient_id DROP NOT NULL")
                    )
                    conn.execute(
                        text(
                            "ALTER TABLE stock_movements "
                            "DROP CONSTRAINT stock_movements_ingredient_id_fkey, "
                            "ADD CONSTRAINT stock_movements_ingredient_id_fkey "
                            "FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE SET NULL"
                        )
                    )

            # Ensure composite and partial performance indexes exist on PostgreSQL
            pg_indexes = [
                "CREATE INDEX IF NOT EXISTS ix_orders_status_created_at ON orders (status, created_at DESC)",
                "CREATE INDEX IF NOT EXISTS ix_orders_kds_status_created_at ON orders (kds_status, created_at DESC)",
                "CREATE INDEX IF NOT EXISTS ix_sales_logs_recipe_period ON sales_logs (recipe_id, period DESC)",
                "CREATE INDEX IF NOT EXISTS ix_ingredients_low_stock ON ingredients (current_stock) WHERE current_stock <= min_stock_alert",
                "CREATE INDEX IF NOT EXISTS ix_stock_movements_ing_created ON stock_movements (ingredient_id, created_at DESC)",
                "CREATE INDEX IF NOT EXISTS ix_stock_movements_type_created ON stock_movements (movement_type, created_at DESC)",
            ]
            for idx_sql in pg_indexes:
                conn.execute(text(idx_sql))

            # Add UNIQUE index on orders.order_number defensively if no duplicate rows exist
            if inspector.has_table("orders"):
                dup_count = conn.execute(
                    text(
                        "SELECT COUNT(*) FROM ("
                        "SELECT order_number FROM orders GROUP BY order_number HAVING COUNT(*) > 1"
                        ") AS dups"
                    )
                ).scalar()
                if dup_count == 0:
                    conn.execute(
                        text(
                            "CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_order_number "
                            "ON orders (order_number)"
                        )
                    )
