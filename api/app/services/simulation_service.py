from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.models import Ingredient, Recipe, RecipeIngredient
from app.schemas import SimulationRequest
from app.utils.unit_converter import UnitConverter


class SimulationService:
    @staticmethod
    def simulate_cost_impact(db: Session, request: SimulationRequest) -> dict[str, Any]:
        threshold = float(request.targetCostThreshold)
        adjustments_map = {adj.ingredientId: adj for adj in request.adjustments}

        all_ingredients = db.query(Ingredient).all()
        sim_ing_map: dict[str, dict[str, Any]] = {}
        adjusted_summary: list[dict[str, Any]] = []

        for ing in all_ingredients:
            orig_price = float(ing.purchase_price)
            purchase_qty = float(ing.purchase_quantity)
            orig_cost_base = float(ing.cost_per_base_unit)
            yield_pct = float(ing.yield_percent)

            sim_price = orig_price
            sim_cost_base = orig_cost_base
            pct_change = 0.0

            if ing.id in adjustments_map:
                adj = adjustments_map[ing.id]
                if adj.newPrice is not None:
                    sim_price = max(0.0, float(adj.newPrice))
                    pct_change = (
                        ((sim_price - orig_price) / orig_price) * 100.0
                        if orig_price > 0
                        else 0.0
                    )
                    base_units = UnitConverter.to_base_unit(purchase_qty, ing.purchase_unit)
                    sim_cost_base = sim_price / base_units if base_units > 0 else orig_cost_base
                elif adj.percentChange is not None:
                    pct_change = float(adj.percentChange)
                    sim_price = max(0.0, orig_price * (1.0 + pct_change / 100.0))
                    sim_cost_base = max(0.0, orig_cost_base * (1.0 + pct_change / 100.0))
                elif adj.absolutePriceChange is not None:
                    sim_price = max(0.0, orig_price + float(adj.absolutePriceChange))
                    pct_change = (
                        (float(adj.absolutePriceChange) / orig_price) * 100.0
                        if orig_price > 0
                        else 0.0
                    )
                    base_units = UnitConverter.to_base_unit(purchase_qty, ing.purchase_unit)
                    sim_cost_base = sim_price / base_units if base_units > 0 else orig_cost_base

                adjusted_summary.append(
                    {
                        "id": ing.id,
                        "name": ing.name,
                        "originalPurchasePrice": round(orig_price, 2),
                        "simulatedPurchasePrice": round(sim_price, 2),
                        "originalCostPerBaseUnit": round(orig_cost_base, 6),
                        "simulatedCostPerBaseUnit": round(sim_cost_base, 6),
                        "percentChange": round(pct_change, 1),
                    }
                )

            sim_ing_map[ing.id] = {
                "id": ing.id,
                "name": ing.name,
                "origCostPerBase": orig_cost_base,
                "simCostPerBase": sim_cost_base,
                "yieldPercent": yield_pct,
            }

        recipes = (
            db.query(Recipe)
            .options(
                joinedload(Recipe.ingredients).joinedload(RecipeIngredient.ingredient),
                joinedload(Recipe.sales_logs),
            )
            .all()
        )

        comparisons = []
        total_monthly_revenue = 0.0
        old_monthly_total_cost = 0.0
        new_monthly_total_cost = 0.0
        impacted_count = 0
        newly_critical_count = 0
        total_critical_count = 0

        for r in recipes:
            selling_price = float(r.selling_price)
            units_sold = int(r.units_sold_monthly)
            if r.sales_logs:
                latest = max(r.sales_logs, key=lambda s: s.period)
                units_sold = max(units_sold, int(latest.quantity_sold))

            old_cost = 0.0
            new_cost = 0.0
            used_adjusted: list[str] = []

            for ri in r.ingredients:
                ing_data = sim_ing_map.get(ri.ingredient_id)
                if not ing_data:
                    continue
                qty = float(ri.quantity_used)
                old_cost += UnitConverter.calculate_item_cost(
                    ing_data["origCostPerBase"], qty, ri.unit, ing_data["yieldPercent"]
                )
                new_cost += UnitConverter.calculate_item_cost(
                    ing_data["simCostPerBase"], qty, ri.unit, ing_data["yieldPercent"]
                )
                if ri.ingredient_id in adjustments_map:
                    used_adjusted.append(ing_data["name"])

            cost_diff = new_cost - old_cost
            cost_pct_change = (cost_diff / old_cost) * 100.0 if old_cost > 0 else 0.0
            old_fc_pct = (old_cost / selling_price) * 100.0 if selling_price > 0 else 0.0
            new_fc_pct = (new_cost / selling_price) * 100.0 if selling_price > 0 else 0.0
            fc_diff = new_fc_pct - old_fc_pct

            old_margin = selling_price - old_cost
            new_margin = selling_price - new_cost
            old_monthly_profit = old_margin * units_sold
            new_monthly_profit = new_margin * units_sold
            monthly_profit_diff = new_monthly_profit - old_monthly_profit

            was_over = old_fc_pct > threshold
            is_over = new_fc_pct > threshold
            became_critical = (not was_over) and is_over

            if used_adjusted:
                impacted_count += 1
            if became_critical:
                newly_critical_count += 1
            if is_over:
                total_critical_count += 1

            total_monthly_revenue += selling_price * units_sold
            old_monthly_total_cost += old_cost * units_sold
            new_monthly_total_cost += new_cost * units_sold

            comparisons.append(
                {
                    "recipeId": r.id,
                    "recipeName": r.name,
                    "category": r.category,
                    "sellingPrice": round(selling_price, 2),
                    "unitsSoldMonthly": units_sold,
                    "oldCost": round(old_cost, 2),
                    "newCost": round(new_cost, 2),
                    "costDifference": round(cost_diff, 2),
                    "costPercentChange": round(cost_pct_change, 1),
                    "oldFoodCostPercentage": round(old_fc_pct, 2),
                    "newFoodCostPercentage": round(new_fc_pct, 2),
                    "foodCostPercentageDifference": round(fc_diff, 2),
                    "oldContributionMargin": round(old_margin, 2),
                    "newContributionMargin": round(new_margin, 2),
                    "oldMonthlyProfit": round(old_monthly_profit, 2),
                    "newMonthlyProfit": round(new_monthly_profit, 2),
                    "monthlyProfitDifference": round(monthly_profit_diff, 2),
                    "wasOverThreshold": was_over,
                    "isOverThreshold": is_over,
                    "becameCritical": became_critical,
                    "usedAdjustedIngredients": used_adjusted,
                }
            )

        comparisons.sort(
            key=lambda x: (
                not x["becameCritical"],
                -abs(x["monthlyProfitDifference"]),
            )
        )

        old_gross = total_monthly_revenue - old_monthly_total_cost
        new_gross = total_monthly_revenue - new_monthly_total_cost
        old_overall_pct = (
            (old_monthly_total_cost / total_monthly_revenue) * 100.0
            if total_monthly_revenue > 0
            else 0.0
        )
        new_overall_pct = (
            (new_monthly_total_cost / total_monthly_revenue) * 100.0
            if total_monthly_revenue > 0
            else 0.0
        )

        return {
            "summary": {
                "totalMonthlyRevenue": round(total_monthly_revenue, 2),
                "oldMonthlyTotalCost": round(old_monthly_total_cost, 2),
                "newMonthlyTotalCost": round(new_monthly_total_cost, 2),
                "totalCostDifference": round(new_monthly_total_cost - old_monthly_total_cost, 2),
                "oldMonthlyGrossProfit": round(old_gross, 2),
                "newMonthlyGrossProfit": round(new_gross, 2),
                "netProfitDifference": round(new_gross - old_gross, 2),
                "oldOverallCostPercentage": round(old_overall_pct, 2),
                "newOverallCostPercentage": round(new_overall_pct, 2),
                "costPercentageDifference": round(new_overall_pct - old_overall_pct, 2),
                "impactedRecipesCount": impacted_count,
                "newlyCriticalRecipesCount": newly_critical_count,
                "totalCriticalRecipesCount": total_critical_count,
                "adjustedIngredientsSummary": adjusted_summary,
            },
            "recipeComparisons": comparisons,
        }
