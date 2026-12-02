import math
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.models import Ingredient, Recipe, RecipeIngredient
from app.utils.unit_converter import UnitConverter


class CalculatorService:
    @staticmethod
    def serialize_ingredient(ing: Ingredient) -> dict[str, Any]:
        stock_val = float(ing.current_stock)
        min_alert_val = float(ing.min_stock_alert)
        is_low = stock_val <= min_alert_val
        # Consistent critical threshold: only critical when already at/below min_stock_alert
        # and at/below 40% of min_stock_alert (or completely depleted at 0).
        is_critical = stock_val <= 0.0 or (
            is_low and min_alert_val > 0.0 and stock_val <= min_alert_val * 0.4
        )

        return {
            "id": ing.id,
            "name": ing.name,
            "category": ing.category,
            "purchasePrice": round(float(ing.purchase_price), 2),
            "purchaseQuantity": round(float(ing.purchase_quantity), 3),
            "purchaseUnit": ing.purchase_unit,
            "costPerBaseUnit": round(float(ing.cost_per_base_unit), 6),
            "yieldPercent": round(float(ing.yield_percent), 2),
            "currentStock": round(float(ing.current_stock), 3),
            "minStockAlert": round(float(ing.min_stock_alert), 3),
            "shelfLifeDays": int(ing.shelf_life_days),
            "supplier": ing.supplier,
            "isLowStock": is_low,
            "isCriticalStock": is_critical,
        }

    @staticmethod
    def compute_max_portions(recipe: Recipe) -> int:
        if not recipe.ingredients:
            return 0
        max_portions = 999999
        for ri in recipe.ingredients:
            ing = ri.ingredient
            if not ing:
                continue
            needed_in_stock_unit = UnitConverter.calculate_raw_stock_required(
                float(ri.quantity_used),
                ri.unit,
                ing.purchase_unit,
                float(ing.yield_percent),
            )
            if needed_in_stock_unit <= 0:
                continue
            portions = math.floor((float(ing.current_stock) + 1e-9) / needed_in_stock_unit)
            if portions < max_portions:
                max_portions = portions
        return 0 if max_portions == 999999 else max(0, max_portions)

    @classmethod
    def build_recipe_response(cls, recipe: Recipe) -> dict[str, Any]:
        selling_price = float(recipe.selling_price)
        target_pct = float(recipe.target_cost_percent)

        total_cost = 0.0
        raw_items: list[dict[str, Any]] = []
        for ri in recipe.ingredients:
            ing = ri.ingredient
            if not ing:
                continue
            item_cost = UnitConverter.calculate_item_cost(
                float(ing.cost_per_base_unit),
                float(ri.quantity_used),
                ri.unit,
                float(ing.yield_percent),
            )
            total_cost += item_cost
            raw_items.append(
                {
                    "ingredientId": ing.id,
                    "name": ing.name,
                    "category": ing.category,
                    "quantityUsed": round(float(ri.quantity_used), 3),
                    "unit": ri.unit,
                    "costPerBaseUnit": round(float(ing.cost_per_base_unit), 6),
                    "yieldPercent": round(float(ing.yield_percent), 2),
                    "currentStock": round(float(ing.current_stock), 3),
                    "purchaseUnit": ing.purchase_unit,
                    "itemCost": round(item_cost, 2),
                }
            )

        items = [
            {
                **it,
                "percentageOfTotalCost": round((it["itemCost"] / total_cost) * 100.0, 1)
                if total_cost > 0
                else 0.0,
            }
            for it in raw_items
        ]

        food_cost_pct = (total_cost / selling_price) * 100.0 if selling_price > 0 else 0.0
        margin = selling_price - total_cost
        suggested_price = (total_cost / (target_pct / 100.0)) if target_pct > 0 else selling_price

        if food_cost_pct <= 28.0:
            status = "EXCELLENT"
        elif food_cost_pct > 35.0:
            status = "CRITICAL"
        else:
            status = "OPTIMAL"

        max_portions = cls.compute_max_portions(recipe)

        return {
            "id": recipe.id,
            "name": recipe.name,
            "category": recipe.category,
            "sellingPrice": round(selling_price, 2),
            "targetCostPercent": round(target_pct, 1),
            "unitsSoldMonthly": int(recipe.units_sold_monthly),
            "totalCost": round(total_cost, 2),
            "foodCostPercentage": round(food_cost_pct, 2),
            "contributionMargin": round(margin, 2),
            "suggestedPrice": round(suggested_price, 0),
            "isOverTarget": food_cost_pct > target_pct,
            "status": status,
            "maxPortionsAvailable": max_portions,
            "canCook": max_portions > 0,
            "items": items,
        }

    @classmethod
    def get_recipe_cost_breakdown(cls, db: Session, recipe_id: str) -> dict[str, Any] | None:
        recipe = (
            db.query(Recipe)
            .options(joinedload(Recipe.ingredients).joinedload(RecipeIngredient.ingredient))
            .filter(Recipe.id == recipe_id)
            .first()
        )
        if not recipe:
            return None
        return cls.build_recipe_response(recipe)

    @classmethod
    def get_menu_matrix_analytics(cls, db: Session) -> dict[str, Any]:
        recipes = (
            db.query(Recipe)
            .options(
                joinedload(Recipe.ingredients).joinedload(RecipeIngredient.ingredient),
                joinedload(Recipe.sales_logs),
            )
            .order_by(Recipe.created_at.asc())
            .all()
        )

        default_recommendations = {
            "starStrategy": "ยอดขายสูงและกำไรดี แนะนำรักษามาตรฐานคุณภาพและโปรโมตต่อเนื่อง",
            "plowhorseStrategy": "ขายดีแต่กำไรน้อย แนะนำลดสัดส่วนวัตถุดิบบางตัวหรือปรับขึ้นราคาเล็กน้อย",
            "puzzleStrategy": "กำไรสูงแต่ขายได้น้อย แนะนำทำการตลาด ปรับตำแหน่งในเมนู หรือจัดเซ็ตคอมโบ",
            "dogStrategy": "ขายไม่ออกและกำไรต่ำ แนะนำพิจารณาปรับสูตรหรือตัดออกจากเมนู",
        }

        if not recipes:
            return {
                "averageUnitsSold": 0.0,
                "averageContributionMargin": 0.0,
                "totalRevenue": 0.0,
                "totalFoodCost": 0.0,
                "totalGrossProfit": 0.0,
                "overallFoodCostPercentage": 0.0,
                "quadrantCounts": {"stars": 0, "plowhorses": 0, "puzzles": 0, "dogs": 0},
                "recommendations": default_recommendations,
                "categoryBreakdown": [],
                "items": [],
            }

        evaluated = []
        for r in recipes:
            built = cls.build_recipe_response(r)
            units_sold = int(r.units_sold_monthly)

            selling_price = built["sellingPrice"]
            total_cost = built["totalCost"]
            margin = built["contributionMargin"]

            evaluated.append(
                {
                    "recipeId": r.id,
                    "name": r.name,
                    "category": r.category,
                    "sellingPrice": selling_price,
                    "totalCost": total_cost,
                    "contributionMargin": margin,
                    "foodCostPercentage": built["foodCostPercentage"],
                    "unitsSold": units_sold,
                    "totalRevenue": round(selling_price * units_sold, 2),
                    "totalProfit": round(margin * units_sold, 2),
                    "totalCostAll": round(total_cost * units_sold, 2),
                }
            )

        total_units_sold = sum(e["unitsSold"] for e in evaluated)
        total_revenue = sum(e["totalRevenue"] for e in evaluated)
        total_food_cost = sum(e["totalCostAll"] for e in evaluated)
        total_gross_profit = sum(e["totalProfit"] for e in evaluated)
        overall_food_cost_pct = (
            (total_food_cost / total_revenue) * 100.0 if total_revenue > 0 else 0.0
        )

        # Standard Kasavana & Smith Menu Engineering Matrix benchmarks:
        # 1. Popularity Threshold (70% Rule): (1 / N) * 0.70 * total_units_sold
        # 2. Profitability Threshold (Weighted Average Contribution Margin): total_gross_profit / total_units_sold
        popularity_benchmark = (total_units_sold / len(evaluated)) * 0.70
        weighted_avg_margin = (
            total_gross_profit / total_units_sold
            if total_units_sold > 0
            else sum(e["contributionMargin"] for e in evaluated) / len(evaluated)
        )

        counts = {"stars": 0, "plowhorses": 0, "puzzles": 0, "dogs": 0}
        cat_map: dict[str, dict[str, Any]] = {}
        items = []

        for e in evaluated:
            high_vol = e["unitsSold"] >= popularity_benchmark
            high_margin = e["contributionMargin"] >= weighted_avg_margin

            if high_vol and high_margin:
                quadrant = "STAR"
                quadrant_name = "Star (ดาวเด่น)"
                strategy = default_recommendations["starStrategy"]
                counts["stars"] += 1
            elif high_vol and not high_margin:
                quadrant = "PLOWHORSE"
                quadrant_name = "Plowhorse (ม้างาน)"
                strategy = default_recommendations["plowhorseStrategy"]
                counts["plowhorses"] += 1
            elif not high_vol and high_margin:
                quadrant = "PUZZLE"
                quadrant_name = "Puzzle (ปริศนา)"
                strategy = default_recommendations["puzzleStrategy"]
                counts["puzzles"] += 1
            else:
                quadrant = "DOG"
                quadrant_name = "Dog (ตัดทิ้ง/ปรับปรุง)"
                strategy = default_recommendations["dogStrategy"]
                counts["dogs"] += 1

            cat = e["category"]
            if cat not in cat_map:
                cat_map[cat] = {
                    "category": cat,
                    "revenue": 0.0,
                    "cost": 0.0,
                    "profit": 0.0,
                    "recipeCount": 0,
                }
            cat_map[cat]["revenue"] += e["totalRevenue"]
            cat_map[cat]["cost"] += e["totalCostAll"]
            cat_map[cat]["profit"] += e["totalProfit"]
            cat_map[cat]["recipeCount"] += 1

            items.append(
                {
                    "recipeId": e["recipeId"],
                    "name": e["name"],
                    "category": e["category"],
                    "sellingPrice": e["sellingPrice"],
                    "totalCost": e["totalCost"],
                    "contributionMargin": e["contributionMargin"],
                    "foodCostPercentage": e["foodCostPercentage"],
                    "unitsSold": e["unitsSold"],
                    "totalRevenue": e["totalRevenue"],
                    "totalProfit": e["totalProfit"],
                    "quadrant": quadrant,
                    "quadrantName": quadrant_name,
                    "strategy": strategy,
                }
            )

        category_breakdown = sorted(
            [
                {
                    "category": c["category"],
                    "revenue": round(c["revenue"], 2),
                    "cost": round(c["cost"], 2),
                    "profit": round(c["profit"], 2),
                    "recipeCount": c["recipeCount"],
                }
                for c in cat_map.values()
            ],
            key=lambda x: x["revenue"],
            reverse=True,
        )

        return {
            "averageUnitsSold": round(popularity_benchmark, 1),
            "averageContributionMargin": round(weighted_avg_margin, 2),
            "popularityBenchmark": round(popularity_benchmark, 1),
            "weightedAverageMargin": round(weighted_avg_margin, 2),
            "totalRevenue": round(total_revenue, 2),
            "totalFoodCost": round(total_food_cost, 2),
            "totalGrossProfit": round(total_gross_profit, 2),
            "overallFoodCostPercentage": round(overall_food_cost_pct, 2),
            "quadrantCounts": counts,
            "recommendations": default_recommendations,
            "categoryBreakdown": category_breakdown,
            "items": items,
        }
