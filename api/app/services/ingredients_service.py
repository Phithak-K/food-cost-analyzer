from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.config import business_now
from app.models import Ingredient, RecipeIngredient, StockMovement
from app.schemas import (
    IngredientCreate,
    IngredientRestock,
    IngredientUpdate,
    IngredientWaste,
    ReceivePurchaseOrderInput,
)
from app.services.calculator_service import CalculatorService
from app.services.forecast_service import ForecastService
from app.utils.unit_converter import IncompatibleUnitError, UnitConverter


class IngredientNotFoundError(Exception):
    pass


class ExcessiveWasteError(Exception):
    pass


class IngredientInUseError(Exception):
    def __init__(self, message: str, recipe_names: list[str]):
        super().__init__(message)
        self.recipe_names = recipe_names


def _dec3(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


class IngredientsService:
    @staticmethod
    def serialize_movement(m: StockMovement) -> dict[str, Any]:
        return {
            "id": m.id,
            "ingredientId": m.ingredient_id,
            "ingredientName": m.ingredient_name,
            "movementType": m.movement_type,
            "quantityChange": round(float(m.quantity_change), 3),
            "unit": m.unit,
            "balanceBefore": round(float(m.balance_before), 3),
            "balanceAfter": round(float(m.balance_after), 3),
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
        # 1. Compute full-table summary counts via SQL GROUP BY (not truncated by limit)
        counts_by_type: dict[str, int] = {
            row[0]: int(row[1])
            for row in db.query(StockMovement.movement_type, func.count(StockMovement.id))
            .group_by(StockMovement.movement_type)
            .all()
        }
        total_all = sum(counts_by_type.values())
        summary = {
            "totalMovements": total_all,
            "restockCount": counts_by_type.get("RESTOCK", 0),
            "orderDeductCount": counts_by_type.get("ORDER_DEDUCT", 0),
            "orderVoidCount": counts_by_type.get("ORDER_VOID", 0),
            "wasteCount": counts_by_type.get("WASTE", 0),
            "adjustmentCount": counts_by_type.get("ADJUSTMENT", 0)
            + counts_by_type.get("INITIAL", 0),
        }

        # 2. Apply filters in SQL WHERE *before* LIMIT so older matching entries are always found
        query = db.query(StockMovement)
        if movement_type and movement_type.upper() != "ALL":
            query = query.filter(StockMovement.movement_type == movement_type.upper())
        if ingredient_id:
            query = query.filter(StockMovement.ingredient_id == ingredient_id)
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    StockMovement.ingredient_name.ilike(pattern),
                    StockMovement.reference_code.ilike(pattern),
                    StockMovement.note.ilike(pattern),
                    StockMovement.actor_role.ilike(pattern),
                )
            )

        rows = (
            query.order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
            .limit(max(1, min(limit, 500)))
            .all()
        )

        return {
            "count": len(rows),
            "summary": summary,
            "data": [cls.serialize_movement(r) for r in rows],
        }

    @staticmethod
    def create_ingredient(
        db: Session, payload: IngredientCreate, actor_role: str = "Manager"
    ) -> dict[str, Any]:
        cost_per_base = UnitConverter.compute_cost_per_base_unit(
            payload.purchasePrice, payload.purchaseQuantity, payload.purchaseUnit
        )
        initial_stock = _dec3(payload.currentStock)
        resolved_shelf_life = (
            int(payload.shelfLifeDays)
            if payload.shelfLifeDays is not None
            else ForecastService.get_estimated_shelf_life(payload.name, payload.category)
        )
        ing = Ingredient(
            name=payload.name.strip(),
            category=payload.category.strip(),
            purchase_price=Decimal(str(payload.purchasePrice)),
            purchase_quantity=Decimal(str(payload.purchaseQuantity)),
            purchase_unit=payload.purchaseUnit.strip(),
            cost_per_base_unit=Decimal(str(cost_per_base)),
            yield_percent=Decimal(str(payload.yieldPercent)),
            current_stock=initial_stock,
            min_stock_alert=_dec3(payload.minStockAlert),
            shelf_life_days=resolved_shelf_life,
            supplier=payload.supplier.strip(),
        )
        if payload.id:
            ing.id = payload.id
        db.add(ing)
        db.flush()

        if initial_stock > Decimal("0.000"):
            db.add(
                StockMovement(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    movement_type="INITIAL",
                    quantity_change=initial_stock,
                    unit=ing.purchase_unit,
                    balance_before=Decimal("0.000"),
                    balance_after=initial_stock,
                    reference_code="NEW-ITEM",
                    actor_role=actor_role,
                    note=f"เพิ่มวัตถุดิบใหม่เข้าคลัง ({ing.supplier})",
                )
            )

        db.commit()
        db.refresh(ing)
        return CalculatorService.serialize_ingredient(ing)

    @classmethod
    def update_ingredient(
        cls,
        db: Session,
        ingredient_id: str,
        payload: IngredientUpdate,
        actor_role: str = "Manager",
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)
        old_stock = _dec3(ing.current_stock)

        if payload.purchaseUnit is not None:
            new_unit = payload.purchaseUnit.strip()
            linked_ris = (
                db.query(RecipeIngredient)
                .filter(RecipeIngredient.ingredient_id == ing.id)
                .all()
            )
            for ri in linked_ris:
                if not UnitConverter.are_units_compatible(ri.unit, new_unit):
                    db.rollback()
                    raise IncompatibleUnitError(
                        f"ไม่สามารถเปลี่ยนหน่วยคลังเป็น '{new_unit}' ได้ เนื่องจากมีสูตรอาหารใช้หน่วย '{ri.unit}' ผูกอยู่"
                    )
            ing.purchase_unit = new_unit

        if payload.name is not None:
            ing.name = payload.name.strip()
        if payload.category is not None:
            ing.category = payload.category.strip()
        if payload.purchasePrice is not None:
            ing.purchase_price = Decimal(str(payload.purchasePrice))
        if payload.purchaseQuantity is not None:
            ing.purchase_quantity = Decimal(str(payload.purchaseQuantity))
        if payload.yieldPercent is not None:
            ing.yield_percent = Decimal(str(payload.yieldPercent))
        if payload.currentStock is not None:
            ing.current_stock = _dec3(payload.currentStock)
        if payload.minStockAlert is not None:
            ing.min_stock_alert = _dec3(payload.minStockAlert)
        if payload.shelfLifeDays is not None:
            ing.shelf_life_days = int(payload.shelfLifeDays)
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

        new_stock = _dec3(ing.current_stock)
        delta = _dec3(new_stock - old_stock)
        if delta != Decimal("0.000"):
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
                    actor_role=actor_role,
                    note="ปรับปรุงยอดสต็อกคงเหลือด้วยตนเอง",
                )
            )

        db.commit()
        db.refresh(ing)
        return CalculatorService.serialize_ingredient(ing)

    @classmethod
    def restock_ingredient(
        cls,
        db: Session,
        ingredient_id: str,
        payload: IngredientRestock,
        actor_role: str | None = None,
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)

        balance_before = _dec3(ing.current_stock)
        add_amount = _dec3(payload.amount)
        new_stock = _dec3(balance_before + add_amount)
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
            actor_role=actor_role or payload.actorRole.strip() or "Manager",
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
        cls,
        db: Session,
        ingredient_id: str,
        payload: IngredientWaste,
        actor_role: str | None = None,
    ) -> dict[str, Any]:
        ing = cls._lock_ingredient_or_raise(db, ingredient_id)

        balance_before = _dec3(ing.current_stock)
        waste_amount = _dec3(payload.amount)
        if waste_amount > balance_before:
            db.rollback()
            raise ExcessiveWasteError(
                f"ปริมาณของเสีย ({waste_amount} {ing.purchase_unit}) "
                f"มากกว่าสต็อกคงเหลือ ({balance_before} {ing.purchase_unit})"
            )

        new_stock = _dec3(balance_before - waste_amount)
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
            actor_role=actor_role or payload.actorRole.strip() or "Manager",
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
    def generate_auto_purchase_orders(db: Session) -> dict[str, Any]:
        """
        Generates ready-to-issue Purchase Orders grouped by supplier using
        NumPy AI Forecast perishable-safe restock quantities and low-stock alerts.
        Never over-orders fresh perishables beyond what can be consumed within shelf life.
        """
        forecast = ForecastService.get_demand_and_waste_forecast(db)
        ingredients = db.query(Ingredient).order_by(Ingredient.name.asc()).all()
        ing_map = {i.id: i for i in ingredients}

        grouped: dict[str, list[dict[str, Any]]] = {}
        for item in forecast["items"]:
            ing = ing_map.get(item["ingredientId"])
            if not ing:
                continue
            serialized = CalculatorService.serialize_ingredient(ing)
            suggested_qty = float(item.get("suggestedOrder7Days") or 0.0)
            shelf_life = int(item.get("shelfLifeDays") or ing.shelf_life_days or 7)
            daily_consumption = float(item.get("dailyConsumption") or 0.0)
            curr_stock = float(ing.current_stock)

            min_replenish = max(0.0, float(ing.min_stock_alert) * 2.0 - curr_stock)
            # Perishable-safe cap: never top up fresh items beyond usable stock during shelf life
            if shelf_life <= 14 and daily_consumption > 0:
                max_safe_addition = max(0.0, daily_consumption * shelf_life - curr_stock)
                min_replenish = min(min_replenish, max_safe_addition)

            order_qty = (
                max(suggested_qty, min_replenish)
                if (
                    suggested_qty > 0
                    or serialized["isLowStock"]
                    or serialized["isCriticalStock"]
                )
                else 0.0
            )

            if order_qty <= 0:
                continue

            order_qty = round(order_qty, 2)
            unit_price = (
                float(ing.purchase_price) / float(ing.purchase_quantity)
                if float(ing.purchase_quantity) > 0
                else float(ing.purchase_price)
            )
            est_cost = round(order_qty * unit_price, 2)
            supplier = ing.supplier or "General Supplier"
            grouped.setdefault(supplier, []).append(
                {
                    "ingredientId": ing.id,
                    "ingredientName": ing.name,
                    "category": ing.category,
                    "unit": ing.purchase_unit,
                    "currentStock": round(curr_stock, 3),
                    "minStockAlert": round(float(ing.min_stock_alert), 3),
                    "suggestedQty": order_qty,
                    "unitPrice": round(unit_price, 2),
                    "estimatedCost": est_cost,
                    "riskLevel": item["riskLevel"],
                    "isCriticalStock": serialized["isCriticalStock"],
                }
            )

        now_local = business_now()
        date_stamp = now_local.strftime("%y%m%d")
        purchase_orders: list[dict[str, Any]] = []
        for idx, supplier in enumerate(sorted(grouped.keys()), start=1):
            po_items = sorted(
                grouped[supplier],
                key=lambda x: (not x["isCriticalStock"], -x["estimatedCost"]),
            )
            po_total = round(sum(it["estimatedCost"] for it in po_items), 2)
            purchase_orders.append(
                {
                    "poNumber": f"PO-{date_stamp}-{idx:02d}",
                    "supplier": supplier,
                    "itemCount": len(po_items),
                    "estimatedTotalCost": po_total,
                    "criticalCount": sum(
                        1 for it in po_items if it["isCriticalStock"] or it["riskLevel"] == "CRITICAL"
                    ),
                    "items": po_items,
                }
            )

        purchase_orders.sort(key=lambda po: (-po["criticalCount"], -po["estimatedTotalCost"]))
        return {
            "generatedAt": now_local.isoformat(),
            "supplierCount": len(purchase_orders),
            "totalItems": sum(po["itemCount"] for po in purchase_orders),
            "grandTotalCost": round(
                sum(po["estimatedTotalCost"] for po in purchase_orders), 2
            ),
            "purchaseOrders": purchase_orders,
        }

    @classmethod
    def receive_purchase_order(
        cls,
        db: Session,
        payload: ReceivePurchaseOrderInput,
        actor_role: str = "Manager",
    ) -> dict[str, Any]:
        """
        Atomically receives a full Purchase Order (1-click multi-item restock)
        under deadlock-safe ORDER BY id ASC FOR UPDATE locks and logs RESTOCK audit rows.
        """
        # Combine duplicate ingredient IDs if any
        qty_by_id: dict[str, Decimal] = {}
        for item in payload.items:
            amt = _dec3(item.amount)
            qty_by_id[item.ingredientId] = _dec3(
                qty_by_id.get(item.ingredientId, Decimal("0.000")) + amt
            )

        sorted_ids = sorted(qty_by_id.keys())
        locked_ings = (
            db.query(Ingredient)
            .filter(Ingredient.id.in_(sorted_ids))
            .order_by(Ingredient.id.asc())
            .with_for_update()
            .populate_existing()
            .all()
        )
        ing_map = {ing.id: ing for ing in locked_ings}
        for ing_id in sorted_ids:
            if ing_id not in ing_map:
                db.rollback()
                raise IngredientNotFoundError(f"Ingredient not found: {ing_id}")

        po_num = payload.poNumber.strip()
        clean_note = payload.note.strip() or "รับสินค้าตามใบสั่งซื้ออัตโนมัติ (Auto-PO)"
        if payload.supplier.strip() and payload.supplier.strip() not in clean_note:
            clean_note = f"{clean_note} ({payload.supplier.strip()})"

        updated_ings: list[Ingredient] = []
        created_movements: list[StockMovement] = []
        try:
            for ing_id in sorted_ids:
                ing = ing_map[ing_id]
                add_amt = qty_by_id[ing_id]
                balance_before = _dec3(ing.current_stock)
                balance_after = _dec3(balance_before + add_amt)
                ing.current_stock = balance_after
                mv = StockMovement(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    movement_type="RESTOCK",
                    quantity_change=add_amt,
                    unit=ing.purchase_unit,
                    balance_before=balance_before,
                    balance_after=balance_after,
                    reference_code=po_num,
                    actor_role=actor_role,
                    note=clean_note,
                )
                db.add(mv)
                updated_ings.append(ing)
                created_movements.append(mv)
            db.commit()
            for ing in updated_ings:
                db.refresh(ing)
            for mv in created_movements:
                db.refresh(mv)
        except Exception:
            db.rollback()
            raise

        return {
            "poNumber": po_num,
            "receivedCount": len(updated_ings),
            "ingredients": [
                CalculatorService.serialize_ingredient(ing) for ing in updated_ings
            ],
            "movements": [cls.serialize_movement(mv) for mv in created_movements],
        }

    @staticmethod
    def delete_ingredient(db: Session, ingredient_id: str) -> None:
        ing = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
        if not ing:
            raise IngredientNotFoundError("Ingredient not found")
        linked = (
            db.query(RecipeIngredient)
            .options(joinedload(RecipeIngredient.recipe))
            .filter(RecipeIngredient.ingredient_id == ingredient_id)
            .all()
        )
        if linked:
            recipe_names = sorted(
                {ri.recipe.name for ri in linked if ri.recipe is not None}
            )
            preview = ", ".join(recipe_names[:3])
            more = f" และอีก {len(recipe_names) - 3} เมนู" if len(recipe_names) > 3 else ""
            raise IngredientInUseError(
                f"ไม่สามารถลบวัตถุดิบ '{ing.name}' ได้ เนื่องจากถูกใช้งานอยู่ในสูตรอาหาร {len(recipe_names)} เมนู ({preview}{more})",
                recipe_names,
            )
        db.delete(ing)
        db.commit()
