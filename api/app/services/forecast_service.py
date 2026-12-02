from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
from sqlalchemy.orm import Session, joinedload

from app.config import business_now, settings
from app.models import Ingredient, Order, Recipe, RecipeIngredient
from app.utils.unit_converter import IncompatibleUnitError, UnitConverter

DAY_LABELS_TH = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."]
# Typical restaurant weekday->weekend multiplier curve (Mon=0 .. Sun=6)
WEEKDAY_SEASONAL_WEIGHTS = np.array(
    [0.86, 0.90, 0.96, 1.02, 1.16, 1.24, 1.10], dtype=float
)


class ForecastService:
    """
    Python + NumPy AI Demand & Waste Forecast Engine.
    Calculates yield-adjusted daily ingredient velocity without double-counting,
    per-ingredient shelf-life spoilage risk, real NumPy trend + dynamic weekday
    seasonality projection, and perishable-safe reorder quantities.
    """

    @staticmethod
    def get_estimated_shelf_life(name: str, category: str) -> int:
        """Fallback shelf-life heuristic used only when creating a new ingredient without explicit shelfLifeDays."""
        lower_name = name.lower()
        lower_cat = category.lower()

        # 1. Ultra-perishable whipped creams / fresh soft cheeses first
        if any(
            kw in lower_name
            for kw in ["espuma", "whipped cream", "burrata", "mussel", "หอยแมลงภู่", "uni", "ไข่หอยเม่น"]
        ):
            return 3

        # 2. Jarred pastes, oils, sauces, aged hard cheeses, dry goods, purées, frozen items
        if any(
            kw in lower_name or kw in lower_cat
            for kw in [
                "paste",
                "compote",
                "purée",
                "puree",
                "parmigiano",
                "parmesan",
                "glaze",
                "ponzu",
                "ข้าว",
                "แป้ง",
                "ซอส",
                "น้ำมัน",
                "น้ำปลา",
                "น้ำตาล",
                "rice",
                "sauce",
                "oil",
                "spaghetti",
                "pasta",
                "coffee",
                "matcha",
                "chocolate",
                "wine",
                "dry",
                "condiment",
                "soda",
                "beverage",
                "ladyfinger",
                "fries",
            ]
        ):
            return 60

        # 3. Cured meats / eggs / butter
        if any(kw in lower_name for kw in ["bacon", "เบคอน", "egg", "ไข่"]):
            return 14
        if any(kw in lower_name for kw in ["butter", "เนย"]):
            return 30

        # 4. Fresh meat & seafood
        if any(
            kw in lower_name or kw in lower_cat
            for kw in [
                "เนื้อ",
                "หมู",
                "ไก่",
                "กุ้ง",
                "ปลา",
                "หอย",
                "ตับห่าน",
                "เป็ด",
                "beef",
                "wagyu",
                "pork",
                "chicken",
                "prawn",
                "salmon",
                "scallop",
                "tuna",
                "duck",
                "foie",
                "meat",
                "seafood",
            ]
        ):
            return 4

        # 5. Fresh produce
        if any(
            kw in lower_name or kw in lower_cat
            for kw in [
                "กะเพรา",
                "ผัก",
                "พริก",
                "มะนาว",
                "สลัด",
                "เห็ด",
                "อะโวคาโด",
                "มะม่วง",
                "basil",
                "chili",
                "spinach",
                "salad",
                "mushroom",
                "avocado",
                "mango",
                "garlic",
                "produce",
                "veg",
            ]
        ):
            return 5

        # 6. Fresh dairy & bakery
        if any(
            kw in lower_name or kw in lower_cat
            for kw in [
                "นม",
                "ครีม",
                "ชีส",
                "ขนมปัง",
                "milk",
                "cream",
                "cheese",
                "mascarpone",
                "brioche",
                "croissant",
                "dairy",
                "bakery",
            ]
        ):
            return 6

        return 7

    @staticmethod
    def get_dynamic_weekday_labels(start_weekday: int) -> list[str]:
        idx = start_weekday % 7
        return DAY_LABELS_TH[idx:] + DAY_LABELS_TH[:idx]

    @staticmethod
    def analyze_recent_trend_numpy(
        recent_7d_series: list[float] | None,
    ) -> tuple[float, int]:
        """
        Fits a linear regression (np.polyfit degree 1) on the trailing 7-day
        actual daily consumption series when at least 3 active days exist.
        Returns (clamped_rel_daily_slope, active_days_count).
        """
        if not recent_7d_series or len(recent_7d_series) != 7:
            return 0.0, 0
        y = np.array(recent_7d_series, dtype=float)
        non_zero_days = int(np.count_nonzero(y > 0))
        mean_y = float(np.mean(y))
        if non_zero_days >= 3 and mean_y > 0:
            x = np.arange(7, dtype=float)
            slope, _intercept = np.polyfit(x, y, 1)
            # Clamp daily relative slope to [-2.5%, +2.5%] per day (max ±15% over 7 days)
            rel_daily_slope = float(np.clip(slope / mean_y, -0.025, 0.025))
            return rel_daily_slope, non_zero_days
        return 0.0, non_zero_days

    @classmethod
    def project_7day_demand_numpy(
        cls,
        daily_consumption: float,
        start_weekday: int = 0,
        recent_7d_series: list[float] | None = None,
    ) -> list[float]:
        """
        Uses NumPy dynamic weekday seasonality (rotated from start_weekday) plus
        real linear trend regression (np.polyfit) when multi-day order history exists.
        """
        if daily_consumption <= 0:
            return [0.0] * 7

        rotated_weights = np.roll(WEEKDAY_SEASONAL_WEIGHTS, -(start_weekday % 7))
        x = np.arange(7, dtype=float)
        rel_daily_slope, _active_days = cls.analyze_recent_trend_numpy(recent_7d_series)

        trend_factor = 1.0 + rel_daily_slope * x
        projected = np.maximum(0.0, daily_consumption * rotated_weights * trend_factor)
        return [round(float(v), 3) for v in projected]

    @classmethod
    def calculate_item_forecast(
        cls,
        ingredient_id: str,
        ingredient_name: str,
        category: str,
        purchase_unit: str,
        current_stock: float,
        unit_cost: float,
        daily_consumption: float,
        shelf_life_days: int,
        start_weekday: int = 0,
        recent_7d_series: list[float] | None = None,
    ) -> dict[str, Any]:
        safe_shelf_life = max(1, int(shelf_life_days))
        days_remaining = (
            current_stock / daily_consumption if daily_consumption > 0 else 999.0
        )
        projected_7days = cls.project_7day_demand_numpy(
            daily_consumption,
            start_weekday=start_weekday,
            recent_7d_series=recent_7d_series,
        )
        projected_labels = cls.get_dynamic_weekday_labels(start_weekday)

        # Never recommend ordering more days of stock than the ingredient's shelf life!
        order_horizon_days = min(7, safe_shelf_life)
        horizon_demand = (
            float(np.sum(projected_7days[:order_horizon_days]))
            if daily_consumption > 0
            else 0.0
        )
        horizon_label = (
            f"{order_horizon_days} วันข้างหน้า (จำกัดตามอายุเก็บรักษา {safe_shelf_life} วัน)"
            if order_horizon_days < 7
            else "7 วันข้างหน้า"
        )

        risk_level = "SAFE"
        potential_waste_qty = 0.0
        potential_waste_value = 0.0
        suggested_order = 0.0
        suggested_order_value = 0.0
        message = "ระดับสต็อกเพียงพอและอยู่ในเกณฑ์ปลอดภัย"
        action_rec = "ยังไม่ต้องสั่งซื้อเพิ่มเติมในรอบนี้"

        if daily_consumption > 0 and days_remaining <= 2.0:
            risk_level = "CRITICAL"
            suggested_order = max(0.0, horizon_demand - current_stock)
            suggested_order_value = suggested_order * unit_cost
            message = (
                f"วิกฤตสต็อกใกล้หมด! เหลือพอใช้เพียง {days_remaining:.1f} วัน "
                f"(อัตราใช้รวม Yield {daily_consumption:.2f} {purchase_unit}/วัน)"
            )
            action_rec = (
                f"ควรสั่งซื้อด่วนประมาณ {suggested_order:.2f} {purchase_unit} "
                f"เพื่อรองรับยอดขาย {horizon_label}"
            )
        elif (
            days_remaining > safe_shelf_life
            and current_stock > 0
            and safe_shelf_life <= 14
        ):
            usable_stock = daily_consumption * safe_shelf_life
            potential_waste_qty = max(0.0, current_stock - usable_stock)
            potential_waste_value = potential_waste_qty * unit_cost
            risk_level = "CRITICAL" if potential_waste_value >= 3000 else "WARNING"
            message = (
                f"เสี่ยงเน่าเสียก่อนใช้หมด! อายุเก็บรักษา {safe_shelf_life} วัน "
                f"แต่คาดว่าจะใช้ทันเพียง {usable_stock:.2f} {purchase_unit}"
            )
            action_rec = (
                f"แนะนำจัดโปรโมชั่นหรือดันเมนูแนะนำที่ใช้วัตถุดิบนี้ "
                f"เพื่อระบายสต็อกส่วนเกิน {potential_waste_qty:.2f} {purchase_unit}"
            )
        elif daily_consumption > 0 and days_remaining <= min(4.0, float(safe_shelf_life)):
            risk_level = "WARNING"
            suggested_order = max(0.0, horizon_demand - current_stock)
            suggested_order_value = suggested_order * unit_cost
            message = (
                f"สต็อกเริ่มต่ำ เหลือพอใช้ประมาณ {days_remaining:.1f} วัน "
                f"(อัตราใช้รวม Yield {daily_consumption:.2f} {purchase_unit}/วัน)"
            )
            action_rec = (
                f"วางแผนสั่งซื้อเพิ่ม {suggested_order:.2f} {purchase_unit} "
                f"ภายใน 1–2 วันนี้ (รอบ {horizon_label})"
            )
        else:
            risk_level = "SAFE"
            if current_stock < horizon_demand:
                suggested_order = max(0.0, horizon_demand - current_stock)
                suggested_order_value = suggested_order * unit_cost
                action_rec = (
                    f"สต็อกปลอดภัย สามารถสั่งเพิ่ม {suggested_order:.2f} {purchase_unit} "
                    f"เพื่อสำรองครบ {horizon_label}"
                )

        rel_daily_slope, active_history_days = cls.analyze_recent_trend_numpy(
            recent_7d_series
        )
        trend_7d_pct = round(rel_daily_slope * 6.0 * 100.0, 1)

        return {
            "ingredientId": ingredient_id,
            "ingredientName": ingredient_name,
            "category": category,
            "purchaseUnit": purchase_unit,
            "currentStock": round(current_stock, 3),
            "shelfLifeDays": safe_shelf_life,
            "orderHorizonDays": order_horizon_days,
            "dailyConsumption": round(daily_consumption, 3),
            "daysRemaining": round(min(days_remaining, 999.0), 1),
            "riskLevel": risk_level,
            "potentialWasteQuantity": round(potential_waste_qty, 3),
            "potentialWasteValue": round(potential_waste_value, 2),
            "suggestedOrder7Days": round(suggested_order, 2),
            "suggestedOrderValue": round(suggested_order_value, 2),
            "projected7DayTrend": projected_7days,
            "projected7DayLabels": projected_labels,
            "trendSlopePercent": trend_7d_pct,
            "activeHistoryDays": active_history_days,
            "message": message,
            "actionRecommendation": action_rec,
        }

    @classmethod
    def get_demand_and_waste_forecast(cls, db: Session) -> dict[str, Any]:
        now_utc = datetime.now(timezone.utc)
        now_local = business_now()
        basis_days = 14
        cutoff = now_utc - timedelta(days=basis_days)
        start_weekday = now_local.weekday()

        ingredients = (
            db.query(Ingredient)
            .options(
                joinedload(Ingredient.recipe_items).joinedload(RecipeIngredient.recipe)
            )
            .order_by(Ingredient.name.asc())
            .all()
        )

        # Strictly filter COMPLETED orders within the actual trailing 14-day window
        recent_orders = (
            db.query(Order)
            .options(joinedload(Order.items))
            .filter(Order.status == "COMPLETED", Order.created_at >= cutoff)
            .order_by(Order.created_at.desc())
            .all()
        )

        recipe_order_sales_14d: dict[str, int] = {}
        # Per-recipe daily bucket over last 7 business days in restaurant timezone (index 0 = 6 days ago, index 6 = today)
        recipe_daily_7d: dict[str, list[int]] = {}
        today_local = now_local.date()

        for o in recent_orders:
            o_dt = o.created_at
            if o_dt is not None:
                if o_dt.tzinfo is None:
                    o_dt = o_dt.replace(tzinfo=timezone.utc)
                order_local_date = o_dt.astimezone(settings.BUSINESS_TZ).date()
                days_ago = (today_local - order_local_date).days
            else:
                days_ago = 0
            for it in o.items:
                qty = int(it.quantity)
                recipe_order_sales_14d[it.recipe_id] = (
                    recipe_order_sales_14d.get(it.recipe_id, 0) + qty
                )
                if 0 <= days_ago < 7:
                    series = recipe_daily_7d.setdefault(it.recipe_id, [0] * 7)
                    series[6 - days_ago] += qty

        items = []
        total_waste_value = 0.0
        critical_count = 0
        warning_count = 0
        safe_count = 0
        suggested_order_total = 0.0

        for ing in ingredients:
            current_stock = float(ing.current_stock)
            purchase_price = float(ing.purchase_price)
            purchase_qty = float(ing.purchase_quantity) or 1.0
            unit_cost = purchase_price / purchase_qty if purchase_qty > 0 else 0.0
            shelf_life = (
                int(ing.shelf_life_days)
                if ing.shelf_life_days and int(ing.shelf_life_days) >= 1
                else cls.get_estimated_shelf_life(ing.name, ing.category)
            )

            daily_in_purchase_unit = 0.0
            ing_recent_7d = [0.0] * 7

            for ri in ing.recipe_items:
                rec = ri.recipe
                if not rec:
                    continue
                # Avoid double counting: units_sold_monthly already includes POS orders.
                # Use max(monthly_run_rate, recent_14d_velocity) so surges/new menus reflect immediately
                # without ever adding the same POS order twice.
                monthly_vol = int(rec.units_sold_monthly)
                recent_14d_qty = recipe_order_sales_14d.get(rec.id, 0)
                daily_dishes = max(
                    monthly_vol / 30.0,
                    recent_14d_qty / float(basis_days),
                )
                try:
                    raw_per_dish = UnitConverter.calculate_raw_stock_required(
                        float(ri.quantity_used),
                        ri.unit,
                        ing.purchase_unit,
                        float(ing.yield_percent),
                    )
                except IncompatibleUnitError:
                    continue

                daily_in_purchase_unit += daily_dishes * raw_per_dish

                rec_7d = recipe_daily_7d.get(rec.id)
                if rec_7d:
                    for day_idx in range(7):
                        ing_recent_7d[day_idx] += rec_7d[day_idx] * raw_per_dish

            forecast_item = cls.calculate_item_forecast(
                ingredient_id=ing.id,
                ingredient_name=ing.name,
                category=ing.category,
                purchase_unit=ing.purchase_unit,
                current_stock=current_stock,
                unit_cost=unit_cost,
                daily_consumption=daily_in_purchase_unit,
                shelf_life_days=shelf_life,
                start_weekday=start_weekday,
                recent_7d_series=ing_recent_7d,
            )
            items.append(forecast_item)
            total_waste_value += forecast_item["potentialWasteValue"]
            suggested_order_total += forecast_item["suggestedOrderValue"]

            if forecast_item["riskLevel"] == "CRITICAL":
                critical_count += 1
            elif forecast_item["riskLevel"] == "WARNING":
                warning_count += 1
            else:
                safe_count += 1

        risk_priority = {"CRITICAL": 0, "WARNING": 1, "SAFE": 2}
        items.sort(
            key=lambda x: (
                risk_priority[x["riskLevel"]],
                x["daysRemaining"],
                -x["potentialWasteValue"],
            )
        )

        return {
            "engine": "Python NumPy Yield-Aware Seasonal & Shelf-Life Engine v2.1",
            "totalWasteValueAtRisk": round(total_waste_value, 2),
            "criticalItemsCount": critical_count,
            "warningItemsCount": warning_count,
            "safeItemsCount": safe_count,
            "suggestedOrderTotalValue": round(suggested_order_total, 2),
            "forecastBasisDays": basis_days,
            "totalOrdersAnalyzed": len(recent_orders),
            "generatedAt": now_local.isoformat(),
            "items": items,
        }
