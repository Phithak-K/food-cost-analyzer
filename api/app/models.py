import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Ingredient(Base):
    __tablename__ = "ingredients"
    __table_args__ = (
        CheckConstraint("current_stock >= 0", name="ck_ingredients_current_stock_non_negative"),
        CheckConstraint("purchase_price > 0", name="ck_ingredients_purchase_price_positive"),
        CheckConstraint("purchase_quantity > 0", name="ck_ingredients_purchase_quantity_positive"),
        CheckConstraint("yield_percent > 0 AND yield_percent <= 100", name="ck_ingredients_yield_percent_range"),
        CheckConstraint("min_stock_alert >= 0", name="ck_ingredients_min_stock_non_negative"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="Specialty")
    purchase_price: Mapped[float] = mapped_column(Float, nullable=False)
    purchase_quantity: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    purchase_unit: Mapped[str] = mapped_column(String(32), nullable=False, default="kg")
    cost_per_base_unit: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    yield_percent: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    current_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    min_stock_alert: Mapped[float] = mapped_column(Float, nullable=False, default=5.0)
    supplier: Mapped[str] = mapped_column(String(255), nullable=False, default="General Supplier")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    recipe_items: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="ingredient", cascade="all, delete-orphan"
    )


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (
        CheckConstraint("selling_price > 0", name="ck_recipes_selling_price_positive"),
        CheckConstraint("target_cost_percent > 0 AND target_cost_percent <= 100", name="ck_recipes_target_cost_range"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="Main Course")
    selling_price: Mapped[float] = mapped_column(Float, nullable=False)
    target_cost_percent: Mapped[float] = mapped_column(Float, nullable=False, default=30.0)
    units_sold_monthly: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan"
    )
    sales_logs: Mapped[list["SalesLog"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan"
    )
    order_items: Mapped[list["OrderItem"]] = relationship(back_populates="recipe")


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"
    __table_args__ = (
        UniqueConstraint("recipe_id", "ingredient_id", name="uq_recipe_ingredient"),
        CheckConstraint("quantity_used > 0", name="ck_recipe_ingredients_qty_positive"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    recipe_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("recipes.id", ondelete="CASCADE"), index=True
    )
    ingredient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("ingredients.id", ondelete="CASCADE"), index=True
    )
    quantity_used: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    recipe: Mapped["Recipe"] = relationship(back_populates="ingredients")
    ingredient: Mapped["Ingredient"] = relationship(back_populates="recipe_items")


class SalesLog(Base):
    __tablename__ = "sales_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    recipe_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("recipes.id", ondelete="CASCADE"), index=True
    )
    quantity_sold: Mapped[int] = mapped_column(Integer, nullable=False)
    period: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    recipe: Mapped["Recipe"] = relationship(back_populates="sales_logs")


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint(
            "kds_status IN ('COOKING', 'READY', 'SERVED')",
            name="ck_orders_kds_status_valid",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    order_number: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    table_number: Mapped[str] = mapped_column(String(64), nullable=False, default="โต๊ะ 01")
    order_type: Mapped[str] = mapped_column(
        String(64), nullable=False, default="ทานที่ร้าน (Dine-In)"
    )
    total_amount: Mapped[float] = mapped_column(Float, nullable=False)
    total_cost: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="COMPLETED")
    kds_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="COOKING", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_items_qty_positive"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    order_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    recipe_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("recipes.id", ondelete="CASCADE"), index=True
    )
    recipe_name: Mapped[str] = mapped_column(String(255), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    price_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    cost_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    note: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    order: Mapped["Order"] = relationship(back_populates="items")
    recipe: Mapped["Recipe"] = relationship(back_populates="order_items")
