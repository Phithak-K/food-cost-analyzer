from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth import AuthUser, require_roles
from app.database import get_db
from app.models import Ingredient, OrderItem, Recipe, RecipeIngredient, SalesLog
from app.schemas import RecipeCreate, RecipeIngredientInput, RecipeUpdate
from app.services.calculator_service import CalculatorService
from app.services.websocket_manager import ws_manager

router = APIRouter(prefix="/api/recipes", tags=["Recipes & Live Costing"])


def _attach_recipe_ingredients(
    db: Session, recipe_id: str, items: list[RecipeIngredientInput]
) -> None:
    """Validates and links unique recipe ingredient rows (shared by create & update)."""
    seen_ings: set[str] = set()
    for item in items:
        if item.ingredientId in seen_ings:
            continue
        ing = db.query(Ingredient).filter(Ingredient.id == item.ingredientId).first()
        if not ing:
            raise HTTPException(
                status_code=400, detail=f"Ingredient not found: {item.ingredientId}"
            )
        seen_ings.add(item.ingredientId)
        db.add(
            RecipeIngredient(
                recipe_id=recipe_id,
                ingredient_id=item.ingredientId,
                quantity_used=Decimal(str(item.quantityUsed)),
                unit=item.unit.strip(),
            )
        )


@router.get("")
def list_recipes(
    category: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    recipes = (
        db.query(Recipe)
        .options(joinedload(Recipe.ingredients).joinedload(RecipeIngredient.ingredient))
        .order_by(Recipe.created_at.asc(), Recipe.name.asc())
        .all()
    )
    if category and category.lower() != "all":
        recipes = [r for r in recipes if r.category.lower() == category.lower()]
    if search:
        q = search.strip().lower()
        recipes = [
            r for r in recipes if q in r.name.lower() or q in r.category.lower()
        ]
    data = [CalculatorService.build_recipe_response(r) for r in recipes]
    return {"success": True, "count": len(data), "data": data}


@router.get("/{recipe_id}")
def get_recipe(recipe_id: str, db: Session = Depends(get_db)):
    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe_id)
    if not breakdown:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return {"success": True, "data": breakdown}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_recipe(
    payload: RecipeCreate,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    recipe = Recipe(
        name=payload.name.strip(),
        category=payload.category.strip(),
        selling_price=Decimal(str(payload.sellingPrice)),
        target_cost_percent=Decimal(str(payload.targetCostPercent)),
        units_sold_monthly=payload.unitsSoldMonthly,
    )
    if payload.id:
        recipe.id = payload.id
    db.add(recipe)
    db.flush()

    _attach_recipe_ingredients(db, recipe.id, payload.items)

    db.add(
        SalesLog(
            recipe_id=recipe.id,
            quantity_sold=payload.unitsSoldMonthly,
            period=datetime.now(timezone.utc),
        )
    )
    db.commit()

    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe.id)
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {"action": "RECIPE_CREATED", "recipeId": recipe.id, "actorRole": user.actor_label},
    )
    return {"success": True, "data": breakdown}


@router.put("/{recipe_id}")
async def update_recipe(
    recipe_id: str,
    payload: RecipeUpdate,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")

    if payload.name is not None:
        recipe.name = payload.name.strip()
    if payload.category is not None:
        recipe.category = payload.category.strip()
    if payload.sellingPrice is not None:
        recipe.selling_price = Decimal(str(payload.sellingPrice))
    if payload.targetCostPercent is not None:
        recipe.target_cost_percent = Decimal(str(payload.targetCostPercent))
    if payload.unitsSoldMonthly is not None:
        recipe.units_sold_monthly = payload.unitsSoldMonthly

    if payload.items is not None:
        db.query(RecipeIngredient).filter(
            RecipeIngredient.recipe_id == recipe.id
        ).delete()
        _attach_recipe_ingredients(db, recipe.id, payload.items)

    db.commit()
    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe.id)
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {"action": "RECIPE_UPDATED", "recipeId": recipe.id, "actorRole": user.actor_label},
    )
    return {"success": True, "data": breakdown}


@router.delete("/{recipe_id}")
async def delete_recipe(
    recipe_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    linked_orders = (
        db.query(OrderItem).filter(OrderItem.recipe_id == recipe_id).count()
    )
    if linked_orders > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="ไม่สามารถลบสูตรอาหารนี้ได้ เนื่องจากมีประวัติการขายในบิลผูกอยู่",
        )
    db.delete(recipe)
    db.commit()
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {"action": "RECIPE_DELETED", "recipeId": recipe_id, "actorRole": user.actor_label},
    )
    return {"success": True, "deletedId": recipe_id}
