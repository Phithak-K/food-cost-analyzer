from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.models import Ingredient, Order, OrderItem, Recipe, SalesLog, StockMovement
from app.schemas import CreateOrderInput
from app.utils.unit_converter import UnitConverter


class InsufficientStockError(Exception):
    def __init__(self, message: str, insufficient_items: list[dict[str, Any]]):
        super().__init__(message)
        self.message = message
        self.insufficient_items = insufficient_items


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
            "createdAt": order.created_at.isoformat() if order.created_at else datetime.now(timezone.utc).isoformat(),
            "items": [
                {
                    "id": item.id,
                    "recipeId": item.recipe_id,
                    "recipeName": item.recipe_name,
                    "quantity": int(item.quantity),
                    "pricePerUnit": round(float(item.price_per_unit), 2),
                    "costPerUnit": round(float(item.cost_per_unit), 2),
                    "subtotal": round(float(item.price_per_unit) * int(item.quantity), 2),
                    "profit": round(
                        (float(item.price_per_unit) - float(item.cost_per_unit)) * int(item.quantity),
                        2,
                    ),
                }
                for item in order.items
            ],
        }

    @classmethod
    def create_order(cls, db: Session, payload: CreateOrderInput) -> dict[str, Any]:
        recipe_ids = sorted({i.recipeId for i in payload.items})
        # 1. Load recipes & BOM links ONLY (defer Ingredient load until FOR UPDATE lock)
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

        # 2. Collect all ingredient IDs needed and acquire Pessimistic Row-Level Locks
        #    sorted strictly by ingredient.id ASC to prevent Deadlocks under concurrent POS checkouts.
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

        # 3. Aggregate ingredient consumption from freshly locked Ingredient rows (BOM explosion)
        ingredient_consumption: dict[str, dict[str, Any]] = {}
        total_order_amount = Decimal("0.00")
        total_order_cost = Decimal("0.00")
        prepared_items: list[dict[str, Any]] = []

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
                qty_in_stock_unit = UnitConverter.convert(
                    total_qty_used, ri.unit, ing.purchase_unit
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

            price_per_unit = selling_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            cost_per_unit = single_recipe_cost.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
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

        # 4. Validate stock sufficiency atomically under held row locks
        insufficient_list: list[dict[str, Any]] = []
        for entry in ingredient_consumption.values():
            if entry["currentStock"] + 1e-9 < entry["requiredStock"]:
                insufficient_list.append(
                    {
                        "ingredientId": entry["id"],
                        "name": entry["name"],
                        "availableStock": round(entry["currentStock"], 2),
                        "requiredStock": round(entry["requiredStock"], 2),
                        "unit": entry["purchaseUnit"],
                    }
                )

        if insufficient_list:
            # Release PostgreSQL row locks immediately on shortage
            db.rollback()
            descriptions = ", ".join(
                f'"{i["name"]}" (คงเหลือ {i["availableStock"]} {i["unit"]}, ต้องการ {i["requiredStock"]} {i["unit"]})'
                for i in insufficient_list
            )
            raise InsufficientStockError(
                f"วัตถุดิบไม่เพียงพอสำหรับการตัดสต็อก: {descriptions}",
                insufficient_list,
            )

        # 5. Deduct stock atomically, log StockMovements & persist Order inside the same locked transaction
        try:
            order_number = (
                payload.orderNumber
                or f"ORD-{str(int(datetime.now(timezone.utc).timestamp() * 1000))[-5:]}"
            )
            table_number = (
                "รับกลับบ้าน (Takeaway)"
                if "กลับบ้าน" in payload.orderType or "takeaway" in payload.orderType.lower()
                else payload.tableNumber
            )

            for entry in ingredient_consumption.values():
                ing: Ingredient = entry["ingredient"]
                balance_before = Decimal(str(ing.current_stock)).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                req_dec = Decimal(str(entry["requiredStock"])).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                remaining_dec = (balance_before - req_dec).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                if remaining_dec < Decimal("0.00") and abs(remaining_dec) <= Decimal("0.01"):
                    remaining_dec = Decimal("0.00")
                ing.current_stock = remaining_dec
                actual_delta = (remaining_dec - balance_before).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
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
                        actor_role="Cashier (POS)",
                        note=f"ตัดสต็อกอัตโนมัติตามสูตร BOM ({table_number})",
                    )
                )

            order = Order(
                order_number=order_number,
                table_number=table_number,
                order_type=payload.orderType,
                total_amount=total_order_amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
                total_cost=total_order_cost.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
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

            db.commit()
            db.refresh(order)
        except Exception:
            db.rollback()
            raise

        # Build KDS ticket payload for WebSocket broadcast
        kds_ticket = {
            "id": f"kds_{order.id[:8]}",
            "orderId": order.id,
            "orderNumber": order.order_number,
            "tableNumber": order.table_number,
            "orderType": order.order_type,
            "createdAt": order.created_at.isoformat(),
            "status": order.kds_status,
            "items": [
                {
                    "recipeId": pi["recipeId"],
                    "recipeName": pi["recipeName"],
                    "category": pi["category"],
                    "quantity": pi["quantity"],
                    "note": pi.get("note") or "",
                }
                for pi in prepared_items
            ],
        }

        return {
            "order": cls.serialize_order(order),
            "kdsTicket": kds_ticket,
        }

    @staticmethod
    def serialize_kds_ticket(order: Order) -> dict[str, Any]:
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
                    "category": item.recipe.category if item.recipe else "Main Course",
                    "quantity": int(item.quantity),
                    "note": item.note or "",
                }
                for item in order.items
            ],
        }

    @classmethod
    def list_kds_tickets(cls, db: Session, limit: int = 50) -> list[dict[str, Any]]:
        orders = (
            db.query(Order)
            .options(joinedload(Order.items).joinedload(OrderItem.recipe))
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
        # 1. Exact ID match
        if ticket_id:
            order = (
                db.query(Order)
                .filter(Order.id == ticket_id)
                .with_for_update()
                .populate_existing()
                .first()
            )
        # 2. Match by order_number (supports '#ORD-7802' or 'ORD-7802')
        if not order and candidates:
            order = (
                db.query(Order)
                .filter(Order.order_number.in_(candidates))
                .order_by(Order.created_at.desc())
                .with_for_update()
                .populate_existing()
                .first()
            )
        # 3. Match by 'kds_<id_prefix>' format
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

        # Reload with items + recipe categories for complete KDS ticket response
        refreshed = (
            db.query(Order)
            .options(joinedload(Order.items).joinedload(OrderItem.recipe))
            .filter(Order.id == order.id)
            .first()
        )
        return cls.serialize_kds_ticket(refreshed or order)
