from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy.orm import Session

from app.models import Ingredient, StockMovement
from app.schemas import (
    IngredientCreate,
    IngredientRestock,
    IngredientUpdate,
    IngredientWaste,
)
from app.services.calculator_service import CalculatorService
from app.utils.unit_converter import UnitConverter


class IngredientNotFoundError(Exception):
    pass


class ExcessiveWasteError(Exception):
    pass


def _dec2(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class IngredientsService:
    @staticmethod
    def serialize_movement(m: StockMovement) -> dict[str, Any]:
        return {
            "id": m.id,
            "ingredientId": m.ingredient_id,
            "ingredientName": m.ingredient_name,
            "movementType": m.movement_type,
            "quantityChange": round(float(m.quantity_change), 2),
            "unit": m.unit,
            "balanceBefore": round(float(m.balance_before), 2),
            "balanceAfter": round(float(m.balance_after), 2),
            "referenceCode": m.reference_code,
            "actorRole": m.actor_role,
            "note": m.note,
            "createdAt": m.created_at.isoformat() if m.created_at else "",
        }

    @staticmethod
    def _lock_ingredient_or_raise(db: Session, ingredient_id: str) -> Ingredient:
        ing = (
            db.query(Ingredient)
            .filter(Ingredient.id == ingredient_id)
            .with_for_update()
            .populate_existing()
            .first()
        )
        if not ing:
            raise IngredientNotFoundError("Ingredient not found")
        return ing

    @staticmethod
    def list_ingredients(
        db: Session, category: str | None = None, search: str | None = None
    ) -> list[dict[str, Any]]:
        rows = (
            db.query(Ingredient)
            .order_by(Ingredient.created_at.asc(), Ingredient.name.asc())
            .all()
        )
        if category and category.lower() != "all":
            rows = [r for r in rows if r.category.lower() == category.lower()]
        if search:
            q = search.strip().lower()
            rows = [
                r
                for r in rows
                if q in r.name.lower()
                or q in r.category.lower()
                or q in r.supplier.lower()
            ]
        return [CalculatorService.serialize_ingredient(r) for r in rows]

    @classmethod
    def list_stock_movements(
        cls,
        db: Session,
        movement_type: str | None = None,
        ingredient_id: str | None = None,
        search: str | None = None,
        limit: int = 150,
    ) -> dict[str, Any]:
        all_rows = (
            db.query(StockMovement)
            .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
            .limit(max(1, min(limit, 500)))
            .all()
        )

        summary = {
            "totalMovements": len(all_rows),
            "restockCount": sum(1 for r in all_rows if r.movement_type == "RESTOCK"),
            "orderDeductCount": sum(
                1 for r in all_rows if r.movement_type == "ORDER_DEDUCT"
            ),
            "wasteCount": sum(1 for r in all_rows if r.movement_type == "WASTE"),
            "adjustmentCount": sum(
                1 for r in all_rows if r.movement_type in ("ADJUSTMENT", "INITIAL")
            ),
        }

        rows = all_rows
        if movement_type and movement_type.upper() != "ALL":
            target = movement_type.upper()
            rows = [r for r in rows if r.movement_type == target]
        if ingredient_id:
            rows = [r for r in rows if r.ingredient_id == ingredient_id]
        if search:
            q = search.strip().lower()
            rows = [
                r
                for r in rows
                if q in r.ingredient_name.lower()
                or q in r.reference_code.lower()
                or q in r.note.lower()
                or q in r.actor_role.lower()
            ]

        return {
            "count": len(rows),
            "summary": summary,
            "data": [cls.serialize_movement(r) for r in rows],
        }

    @staticmethod
    def create_ingredient(db: Session, payload: IngredientCreate) -> dict[str, Any]:
        cost_per_base = UnitConverter.compute_cost_per_base_unit(
            payload.purchasePrice, payload.purchaseQuantity, payload.purchaseUnit
        )
        initial_stock = _dec2(payload.currentStock)
        ing = Ingredient(
            name=payload.name.strip(),
            category=payload.category.strip(),
            purchase_price=Decimal(str(payload.purchasePrice)),
            purchase_quantity=Decimal(str(payload.purchaseQuantity)),
            purchase_unit=payload.purchaseUnit.strip(),
            cost_per_base_unit=Decimal(str(cost_per_base)),
            yield_percent=Decimal(str(payload.yieldPercent)),
            current_stock=initial_stock,
            min_stock_alert=Decimal(str(payload.minStockAlert)),
            supplier=payload.supplier.strip(),
        )
        if payload.id:
            ing.id = payload.id
        db.add(ing)
        db.flush()

        if initial_stock > Decimal("0.00"):
            db.add(
                StockMovement(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    movement_type="INITIAL",
                    quantity_change=initial_stock,
                    unit=ing.purchase_unit,
                    balance_before=Decimal("0.00"),
                    balance_after=initial_stock,
                    reference_code="NEW-ITEM",
                    actor_role="Manager",
                    note=f"เพิ่มวัตถุดิบใหม่เข้าคลัง ({ing.supplier})",
                )
            )

        db.commit()
        db.refresh(ing)
        return CalculatorService.serialize_ingredient(ing)

    @classmethod
    def update_ingredient(
        cls, db: Session, ingredient_id: str, payload: IngredientUpdate
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)
        old_stock = _dec2(ing.current_stock)

        if payload.name is not None:
            ing.name = payload.name.strip()
        if payload.category is not None:
            ing.category = payload.category.strip()
        if payload.purchasePrice is not None:
            ing.purchase_price = Decimal(str(payload.purchasePrice))
        if payload.purchaseQuantity is not None:
            ing.purchase_quantity = Decimal(str(payload.purchaseQuantity))
        if payload.purchaseUnit is not None:
            ing.purchase_unit = payload.purchaseUnit.strip()
        if payload.yieldPercent is not None:
            ing.yield_percent = Decimal(str(payload.yieldPercent))
        if payload.currentStock is not None:
            ing.current_stock = _dec2(payload.currentStock)
        if payload.minStockAlert is not None:
            ing.min_stock_alert = Decimal(str(payload.minStockAlert))
        if payload.supplier is not None:
            ing.supplier = payload.supplier.strip()

        ing.cost_per_base_unit = Decimal(
            str(
                UnitConverter.compute_cost_per_base_unit(
                    float(ing.purchase_price),
                    float(ing.purchase_quantity),
                    ing.purchase_unit,
                )
            )
        )

        new_stock = _dec2(ing.current_stock)
        delta = _dec2(new_stock - old_stock)
        if delta != Decimal("0.00"):
            db.add(
                StockMovement(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    movement_type="ADJUSTMENT",
                    quantity_change=delta,
                    unit=ing.purchase_unit,
                    balance_before=old_stock,
                    balance_after=new_stock,
                    reference_code="MANUAL-EDIT",
                    actor_role="Manager",
                    note="ปรับปรุงยอดสต็อกคงเหลือด้วยตนเอง",
                )
            )

        db.commit()
        db.refresh(ing)
        return CalculatorService.serialize_ingredient(ing)

    @classmethod
    def restock_ingredient(
        cls, db: Session, ingredient_id: str, payload: IngredientRestock
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)

        balance_before = _dec2(ing.current_stock)
        add_amount = _dec2(payload.amount)
        new_stock = _dec2(balance_before + add_amount)
        ing.current_stock = new_stock

        movement = StockMovement(
            ingredient_id=ing.id,
            ingredient_name=ing.name,
            movement_type="RESTOCK",
            quantity_change=add_amount,
            unit=ing.purchase_unit,
            balance_before=balance_before,
            balance_after=new_stock,
            reference_code=payload.referenceCode.strip() or "RESTOCK",
            actor_role=payload.actorRole.strip() or "Manager",
            note=payload.note.strip() or "เติมสต็อกเข้าคลัง",
        )
        db.add(movement)
        db.commit()
        db.refresh(ing)
        db.refresh(movement)
        return {
            "ingredient": CalculatorService.serialize_ingredient(ing),
            "movement": cls.serialize_movement(movement),
        }

    @classmethod
    def log_waste(
        cls, db: Session, ingredient_id: str, payload: IngredientWaste
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)

        balance_before = _dec2(ing.current_stock)
        waste_amount = _dec2(payload.amount)
        if waste_amount > balance_before:
            db.rollback()
            raise ExcessiveWasteError(
                f"ปริมาณของเสีย ({waste_amount} {ing.purchase_unit}) "
                f"มากกว่าสต็อกคงเหลือ ({balance_before} {ing.purchase_unit})"
            )

        new_stock = _dec2(balance_before - waste_amount)
        ing.current_stock = new_stock

        movement = StockMovement(
            ingredient_id=ing.id,
            ingredient_name=ing.name,
            movement_type="WASTE",
            quantity_change=-waste_amount,
            unit=ing.purchase_unit,
            balance_before=balance_before,
            balance_after=new_stock,
            reference_code=payload.referenceCode.strip() or "WASTE-LOG",
            actor_role=payload.actorRole.strip() or "Manager",
            note=payload.note.strip() or "ตัดของเสีย/วัตถุดิบชำรุด",
        )
        db.add(movement)
        db.commit()
        db.refresh(ing)
        db.refresh(movement)
        return {
            "ingredient": CalculatorService.serialize_ingredient(ing),
            "movement": cls.serialize_movement(movement),
        }

    @staticmethod
    def delete_ingredient(db: Session, ingredient_id: str) -> None:
        ing = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
        if not ing:
            raise IngredientNotFoundError("Ingredient not found")
        db.delete(ing)
        db.commit()
