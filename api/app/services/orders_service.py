from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
import uuid

from sqlalchemy.orm import Session, joinedload

from app.config import business_now
from app.models import Ingredient, Order, OrderItem, Recipe, SalesLog, StockMovement
from app.schemas import CreateOrderInput
from app.utils.unit_converter import UnitConverter


class InsufficientStockError(Exception):
    def __init__(self, message: str, insufficient_items: list[dict[str, Any]]):
        super().__init__(message)
        self.message = message
        self.insufficient_items = insufficient_items


class OrderNotFoundError(Exception):
    pass


class OrderAlreadyVoidedError(Exception):
    pass


def _dec2(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _dec3(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


class OrdersService:
    @staticmethod
    def serialize_order(order: Order) -> dict[str, Any]:
        total_amount = float(order.total_amount)
        total_cost = float(order.total_cost)
        total_profit = total_amount - total_cost
        food_cost_pct = (total_cost / total_amount) * 100.0 if total_amount > 0 else 0.0

        return {
            "id": order.id,
            "orderNumber": order.order_number,
            "tableNumber": order.table_number,
            "orderType": order.order_type,
            "totalAmount": round(total_amount, 2),
            "totalCost": round(total_cost, 2),
            "totalProfit": round(total_profit, 2),
            "foodCostPercentage": round(food_cost_pct, 2),
            "status": order.status,
            "kdsStatus": order.kds_status,
            "createdAt": (
                order.created_at.isoformat()
                if order.created_at
                else datetime.now(timezone.utc).isoformat()
            ),
            "items": [
                {
                    "id": item.id,
                    "recipeId": item.recipe_id,
                    "recipeName": item.recipe_name,
                    "quantity": int(item.quantity),
                    "pricePerUnit": round(float(item.price_per_unit), 2),
                    "costPerUnit": round(float(item.cost_per_unit), 2),
                    "subtotal": round(
                        float(item.price_per_unit) * int(item.quantity), 2
                    ),
                    "profit": round(
                        (float(item.price_per_unit) - float(item.cost_per_unit))
                        * int(item.quantity),
                        2,
                    ),
                }
                for item in order.items
            ],
        }

    @staticmethod
    def serialize_kds_ticket(
        order: Order,
        category_map: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        return {
            "id": f"kds_{order.id[:8]}",
            "orderId": order.id,
            "orderNumber": order.order_number,
            "tableNumber": order.table_number,
            "orderType": order.order_type,
            "createdAt": (
                order.created_at.isoformat()
                if order.created_at
                else datetime.now(timezone.utc).isoformat()
            ),
            "status": order.kds_status,
            "items": [
                {
                    "recipeId": item.recipe_id,
                    "recipeName": item.recipe_name,
                    "category": (
                        category_map.get(item.recipe_id)
                        if category_map and item.recipe_id in category_map
                        else (item.recipe.category if item.recipe else "Main Course")
                    ),
                    "quantity": int(item.quantity),
                    "note": item.note or "",
                }
                for item in order.items
            ],
        }

    @staticmethod
    def _load_recipes_and_lock_ingredients(
        db: Session, payload: CreateOrderInput
    ) -> tuple[dict[str, Recipe], dict[str, Ingredient]]:
        """
        Loads ordered recipes and acquires deadlock-safe Pessimistic Row-Level Locks
        (ORDER BY ingredients.id ASC ... FOR UPDATE) on every required ingredient.
        """
        recipe_ids = sorted({i.recipeId for i in payload.items})
        recipes = (
            db.query(Recipe)
            .options(joinedload(Recipe.ingredients))
            .filter(Recipe.id.in_(recipe_ids))
            .order_by(Recipe.id.asc())
            .all()
        )
        recipe_map = {r.id: r for r in recipes}

        for rid in recipe_ids:
            if rid not in recipe_map:
                raise ValueError(f"Recipe not found with ID: {rid}")

        sorted_ing_ids = sorted(
            {
                ri.ingredient_id
                for item in payload.items
                for ri in recipe_map[item.recipeId].ingredients
            }
        )

        locked_ing_map: dict[str, Ingredient] = {}
        if sorted_ing_ids:
            locked_ingredients = (
                db.query(Ingredient)
                .filter(Ingredient.id.in_(sorted_ing_ids))
                .order_by(Ingredient.id.asc())
                .with_for_update()
                .populate_existing()
                .all()
            )
            locked_ing_map = {ing.id: ing for ing in locked_ingredients}

        return recipe_map, locked_ing_map

    @staticmethod
    def _aggregate_bom_and_totals(
        payload: CreateOrderInput,
        recipe_map: dict[str, Recipe],
        locked_ing_map: dict[str, Ingredient],
    ) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]], Decimal, Decimal]:
        """Explodes recipe BOMs into ingredient demand and computes exact order totals."""
        ingredient_consumption: dict[str, dict[str, Any]] = {}
        prepared_items: list[dict[str, Any]] = []
        total_order_amount = Decimal("0.00")
        total_order_cost = Decimal("0.00")

        for item in payload.items:
            recipe = recipe_map[item.recipeId]
            selling_price = Decimal(str(recipe.selling_price))
            single_recipe_cost = Decimal("0.00")

            for ri in recipe.ingredients:
                ing = locked_ing_map.get(ri.ingredient_id)
                if not ing:
                    continue
                item_cost = UnitConverter.calculate_item_cost(
                    float(ing.cost_per_base_unit),
                    float(ri.quantity_used),
                    ri.unit,
                    float(ing.yield_percent),
                )
                single_recipe_cost += Decimal(str(item_cost))

                total_qty_used = float(ri.quantity_used) * int(item.quantity)
                qty_in_stock_unit = UnitConverter.calculate_raw_stock_required(
                    total_qty_used,
                    ri.unit,
                    ing.purchase_unit,
                    float(ing.yield_percent),
                )

                if ing.id in ingredient_consumption:
                    ingredient_consumption[ing.id]["requiredStock"] += qty_in_stock_unit
                else:
                    ingredient_consumption[ing.id] = {
                        "ingredient": ing,
                        "id": ing.id,
                        "name": ing.name,
                        "purchaseUnit": ing.purchase_unit,
                        "currentStock": float(ing.current_stock),
                        "requiredStock": qty_in_stock_unit,
                    }

            price_per_unit = _dec2(selling_price)
            cost_per_unit = _dec2(single_recipe_cost)
            total_order_amount += price_per_unit * Decimal(item.quantity)
            total_order_cost += cost_per_unit * Decimal(item.quantity)

            prepared_items.append(
                {
                    "recipeId": recipe.id,
                    "recipeName": recipe.name,
                    "category": recipe.category,
                    "quantity": int(item.quantity),
                    "pricePerUnit": price_per_unit,
                    "costPerUnit": cost_per_unit,
                    "note": item.note,
                }
            )

        return (
            ingredient_consumption,
            prepared_items,
            total_order_amount,
            total_order_cost,
        )

    @staticmethod
    def _validate_stock_sufficiency(
        db: Session, ingredient_consumption: dict[str, dict[str, Any]]
    ) -> None:
        """Validates locked ingredient balances and releases locks immediately on shortage."""
        insufficient_list: list[dict[str, Any]] = []
        for entry in ingredient_consumption.values():
            if entry["currentStock"] + 1e-9 < entry["requiredStock"]:
                insufficient_list.append(
                    {
                        "ingredientId": entry["id"],
                        "name": entry["name"],
                        "availableStock": round(entry["currentStock"], 3),
                        "requiredStock": round(entry["requiredStock"], 3),
                        "unit": entry["purchaseUnit"],
                    }
                )

        if insufficient_list:
            db.rollback()
            descriptions = ", ".join(
                f'"{i["name"]}" (คงเหลือ {i["availableStock"]} {i["unit"]}, ต้องการ {i["requiredStock"]} {i["unit"]})'
                for i in insufficient_list
            )
            raise InsufficientStockError(
                f"วัตถุดิบไม่เพียงพอสำหรับการตัดสต็อก: {descriptions}",
                insufficient_list,
            )

    @staticmethod
    def _deduct_stock_and_record_movements(
        db: Session,
        ingredient_consumption: dict[str, dict[str, Any]],
        order_number: str,
        table_number: str,
        actor_role: str = "Cashier (POS)",
    ) -> None:
        """Atomically deducts locked stock using 3-decimal Decimal math (gram/ml precision) and writes audit rows."""
        for entry in ingredient_consumption.values():
            ing: Ingredient = entry["ingredient"]
            balance_before = _dec3(ing.current_stock)
            req_dec = _dec3(entry["requiredStock"])
            remaining_dec = _dec3(balance_before - req_dec)
            if remaining_dec < Decimal("0.000") and abs(remaining_dec) <= Decimal("0.001"):
                remaining_dec = Decimal("0.000")
            ing.current_stock = remaining_dec
            actual_delta = _dec3(remaining_dec - balance_before)
            db.add(
                StockMovement(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    movement_type="ORDER_DEDUCT",
                    quantity_change=actual_delta,
                    unit=ing.purchase_unit,
                    balance_before=balance_before,
                    balance_after=remaining_dec,
                    reference_code=f"#{order_number}",
                    actor_role=actor_role,
                    note=f"ตัดสต็อกอัตโนมัติตามสูตร BOM + Yield ({table_number})",
                )
            )

    @staticmethod
    def _persist_order_and_sales_logs(
        db: Session,
        payload: CreateOrderInput,
        order_number: str,
        table_number: str,
        total_amount: Decimal,
        total_cost: Decimal,
        prepared_items: list[dict[str, Any]],
        recipe_map: dict[str, Recipe],
    ) -> Order:
        """Persists Order, OrderItems, and updated SalesLog rows inside the active transaction."""
        order = Order(
            order_number=order_number,
            table_number=table_number,
            order_type=payload.orderType,
            total_amount=_dec2(total_amount),
            total_cost=_dec2(total_cost),
            status="COMPLETED",
            kds_status="COOKING",
        )
        db.add(order)
        db.flush()

        for pi in prepared_items:
            db.add(
                OrderItem(
                    order_id=order.id,
                    recipe_id=pi["recipeId"],
                    recipe_name=pi["recipeName"],
                    quantity=pi["quantity"],
                    price_per_unit=pi["pricePerUnit"],
                    cost_per_unit=pi["costPerUnit"],
                    note=pi.get("note") or "",
                )
            )
            rec = recipe_map[pi["recipeId"]]
            rec.units_sold_monthly = int(rec.units_sold_monthly) + pi["quantity"]
            db.add(
                SalesLog(
                    recipe_id=rec.id,
                    quantity_sold=int(rec.units_sold_monthly),
                    period=datetime.now(timezone.utc),
                )
            )
        return order

    @classmethod
    def create_order(
        cls,
        db: Session,
        payload: CreateOrderInput,
        actor_role: str = "Cashier (POS)",
    ) -> dict[str, Any]:
        recipe_map, locked_ing_map = cls._load_recipes_and_lock_ingredients(db, payload)
        (
            ingredient_consumption,
            prepared_items,
            total_order_amount,
            total_order_cost,
        ) = cls._aggregate_bom_and_totals(payload, recipe_map, locked_ing_map)
        cls._validate_stock_sufficiency(db, ingredient_consumption)

        try:
            now_local = business_now()
            if payload.orderNumber and payload.orderNumber.strip():
                order_number = payload.orderNumber.strip()
            else:
                date_tag = now_local.strftime("%y%m%d")
                order_number = f"ORD-{date_tag}-{uuid.uuid4().hex[:5].upper()}"
                while (
                    db.query(Order.id)
                    .filter(Order.order_number == order_number)
                    .first()
                    is not None
                ):
                    order_number = f"ORD-{date_tag}-{uuid.uuid4().hex[:5].upper()}"
            table_number = (
                "รับกลับบ้าน (Takeaway)"
                if "กลับบ้าน" in payload.orderType
                or "takeaway" in payload.orderType.lower()
                else payload.tableNumber
            )

            cls._deduct_stock_and_record_movements(
                db,
                ingredient_consumption,
                order_number,
                table_number,
                actor_role=actor_role,
            )
            order = cls._persist_order_and_sales_logs(
                db,
                payload,
                order_number,
                table_number,
                total_order_amount,
                total_order_cost,
                prepared_items,
                recipe_map,
            )
            db.commit()
            db.refresh(order)
        except Exception:
            db.rollback()
            raise

        category_map = {r.id: r.category for r in recipe_map.values()}
        return {
            "order": cls.serialize_order(order),
            "kdsTicket": cls.serialize_kds_ticket(order, category_map=category_map),
        }

    @classmethod
    def void_order(
        cls,
        db: Session,
        order_id: str,
        reason: str = "ลูกค้าขอยกเลิกรายการ",
        actor_role: str = "Manager",
        restore_stock: bool = True,
    ) -> dict[str, Any]:
        """
        Compensating ACID Transaction:
        Locks the Order row and all target Ingredient rows in deterministic ASC order,
        marks the order CANCELLED, updates Recipe.units_sold_monthly + SalesLog, and
        (when restore_stock=True) restores the EXACT historical quantities from
        stock_movements (ORDER_DEDUCT) so post-order BOM edits cannot distort refunds.
        """
        order = (
            db.query(Order)
            .filter(Order.id == order_id)
            .with_for_update()
            .populate_existing()
            .first()
        )
        if not order:
            raise OrderNotFoundError("ไม่พบบิลขายที่ต้องการยกเลิก")
        if order.status == "CANCELLED":
            db.rollback()
            raise OrderAlreadyVoidedError(
                f"บิล #{order.order_number} ถูกยกเลิกและคืนสต็อกไปแล้ว"
            )

        order_items = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == order.id)
            .all()
        )
        recipe_ids = sorted({oi.recipe_id for oi in order_items})
        recipes = (
            db.query(Recipe)
            .options(joinedload(Recipe.ingredients))
            .filter(Recipe.id.in_(recipe_ids))
            .order_by(Recipe.id.asc())
            .all()
            if recipe_ids
            else []
        )
        recipe_map = {r.id: r for r in recipes}

        restore_dec_map: dict[str, Decimal] = {}
        locked_ing_map: dict[str, Ingredient] = {}

        if restore_stock:
            # Prefer exact historical ORDER_DEDUCT ledger rows for this order (immune to BOM edits!)
            historical_deducts = (
                db.query(StockMovement)
                .filter(
                    StockMovement.movement_type == "ORDER_DEDUCT",
                    StockMovement.reference_code == f"#{order.order_number}",
                    StockMovement.ingredient_id.isnot(None),
                )
                .all()
            )
            if historical_deducts:
                for mv in historical_deducts:
                    if not mv.ingredient_id:
                        continue
                    deducted = _dec3(abs(Decimal(str(mv.quantity_change))))
                    if deducted > Decimal("0.000"):
                        restore_dec_map[mv.ingredient_id] = _dec3(
                            restore_dec_map.get(mv.ingredient_id, Decimal("0.000"))
                            + deducted
                        )
                sorted_ing_ids = sorted(restore_dec_map.keys())
                if sorted_ing_ids:
                    locked_ings = (
                        db.query(Ingredient)
                        .filter(Ingredient.id.in_(sorted_ing_ids))
                        .order_by(Ingredient.id.asc())
                        .with_for_update()
                        .populate_existing()
                        .all()
                    )
                    locked_ing_map = {ing.id: ing for ing in locked_ings}
            else:
                # Fallback for legacy seeded orders without ORDER_DEDUCT ledger rows
                sorted_ing_ids = sorted(
                    {
                        ri.ingredient_id
                        for oi in order_items
                        if oi.recipe_id in recipe_map
                        for ri in recipe_map[oi.recipe_id].ingredients
                    }
                )
                if sorted_ing_ids:
                    locked_ings = (
                        db.query(Ingredient)
                        .filter(Ingredient.id.in_(sorted_ing_ids))
                        .order_by(Ingredient.id.asc())
                        .with_for_update()
                        .populate_existing()
                        .all()
                    )
                    locked_ing_map = {ing.id: ing for ing in locked_ings}
                bom_totals: dict[str, float] = {}
                for oi in order_items:
                    rec = recipe_map.get(oi.recipe_id)
                    if not rec:
                        continue
                    for ri in rec.ingredients:
                        ing = locked_ing_map.get(ri.ingredient_id)
                        if not ing:
                            continue
                        qty_in_stock_unit = UnitConverter.calculate_raw_stock_required(
                            float(ri.quantity_used) * int(oi.quantity),
                            ri.unit,
                            ing.purchase_unit,
                            float(ing.yield_percent),
                        )
                        bom_totals[ing.id] = bom_totals.get(ing.id, 0.0) + qty_in_stock_unit
                for ing_id, amt in bom_totals.items():
                    dec_amt = _dec3(amt)
                    if dec_amt > Decimal("0.000"):
                        restore_dec_map[ing_id] = dec_amt

        restored_summary: list[dict[str, Any]] = []
        clean_reason = reason.strip() or "ลูกค้าขอยกเลิกรายการ"
        try:
            for ing_id in sorted(restore_dec_map.keys()):
                ing = locked_ing_map.get(ing_id)
                if not ing:
                    continue
                restore_dec = restore_dec_map[ing_id]
                if restore_dec <= Decimal("0.000"):
                    continue
                balance_before = _dec3(ing.current_stock)
                balance_after = _dec3(balance_before + restore_dec)
                ing.current_stock = balance_after
                db.add(
                    StockMovement(
                        ingredient_id=ing.id,
                        ingredient_name=ing.name,
                        movement_type="ORDER_VOID",
                        quantity_change=restore_dec,
                        unit=ing.purchase_unit,
                        balance_before=balance_before,
                        balance_after=balance_after,
                        reference_code=f"VOID-#{order.order_number}",
                        actor_role=actor_role,
                        note=f"คืนสต็อกจากการยกเลิกบิล: {clean_reason}",
                    )
                )
                restored_summary.append(
                    {
                        "ingredientId": ing.id,
                        "name": ing.name,
                        "restoredAmount": float(restore_dec),
                        "unit": ing.purchase_unit,
                        "newStock": float(balance_after),
                    }
                )

            now_utc = datetime.now(timezone.utc)
            for oi in order_items:
                rec = recipe_map.get(oi.recipe_id)
                if rec:
                    rec.units_sold_monthly = max(
                        0, int(rec.units_sold_monthly) - int(oi.quantity)
                    )
                    db.add(
                        SalesLog(
                            recipe_id=rec.id,
                            quantity_sold=int(rec.units_sold_monthly),
                            period=now_utc,
                        )
                    )

            order.status = "CANCELLED"
            order.kds_status = "SERVED"
            db.commit()
            db.refresh(order)
        except Exception:
            db.rollback()
            raise

        refreshed = (
            db.query(Order)
            .options(joinedload(Order.items))
            .filter(Order.id == order.id)
            .first()
        )
        return {
            "order": cls.serialize_order(refreshed or order),
            "restoredItems": restored_summary,
            "stockRestored": restore_stock,
            "kdsTicketId": f"kds_{order.id[:8]}",
            "orderNumber": order.order_number,
        }

    @classmethod
    def list_kds_tickets(cls, db: Session, limit: int = 50) -> list[dict[str, Any]]:
        orders = (
            db.query(Order)
            .options(joinedload(Order.items).joinedload(OrderItem.recipe))
            .filter(Order.status != "CANCELLED")
            .order_by(Order.created_at.desc())
            .limit(limit)
            .all()
        )
        return [cls.serialize_kds_ticket(o) for o in orders]

    @classmethod
    def update_kds_status(
        cls,
        db: Session,
        ticket_id: str,
        new_status: str,
        order_number: str | None = None,
    ) -> dict[str, Any] | None:
        normalized_status = new_status.strip().upper()
        if normalized_status not in ("COOKING", "READY", "SERVED"):
            raise ValueError(f"Invalid KDS status: {new_status}")

        candidates = [
            c.replace("#", "").strip()
            for c in (order_number, ticket_id)
            if c and c.strip()
        ]

        order: Order | None = None
        if ticket_id:
            order = (
                db.query(Order)
                .filter(Order.id == ticket_id)
                .with_for_update()
                .populate_existing()
                .first()
            )
        if not order and candidates:
            order = (
                db.query(Order)
                .filter(Order.order_number.in_(candidates))
                .order_by(Order.created_at.desc())
                .with_for_update()
                .populate_existing()
                .first()
            )
        if not order and ticket_id.startswith("kds_"):
            prefix = ticket_id[4:]
            if prefix:
                order = (
                    db.query(Order)
                    .filter(Order.id.startswith(prefix))
                    .order_by(Order.created_at.desc())
                    .with_for_update()
                    .populate_existing()
                    .first()
                )

        if not order:
            return None

        order.kds_status = normalized_status
        db.commit()

        refreshed = (
            db.query(Order)
            .options(joinedload(Order.items).joinedload(OrderItem.recipe))
            .filter(Order.id == order.id)
            .first()
        )
        return cls.serialize_kds_ticket(refreshed or order)
