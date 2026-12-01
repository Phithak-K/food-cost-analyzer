from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Ingredient, OrderItem, Recipe, RecipeIngredient, SalesLog
from app.schemas import RecipeCreate, RecipeUpdate
from app.services.calculator_service import CalculatorService

router = APIRouter(prefix="/api/recipes", tags=["Recipes & Live Costing"])


@router.get("")
def list_recipes(category: str | None = None, search: str | None = None, db: Session = Depends(get_db)):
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
        recipes = [r for r in recipes if q in r.name.lower() or q in r.category.lower()]
    data = [CalculatorService.build_recipe_response(r) for r in recipes]
    return {"success": True, "count": len(data), "data": data}


@router.get("/{recipe_id}")
def get_recipe(recipe_id: str, db: Session = Depends(get_db)):
    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe_id)
    if not breakdown:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return {"success": True, "data": breakdown}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_recipe(payload: RecipeCreate, db: Session = Depends(get_db)):
    recipe = Recipe(
        name=payload.name.strip(),
        category=payload.category.strip(),
        selling_price=payload.sellingPrice,
        target_cost_percent=payload.targetCostPercent,
        units_sold_monthly=payload.unitsSoldMonthly,
    )
    if payload.id:
        recipe.id = payload.id
    db.add(recipe)
    db.flush()

    seen_ings: set[str] = set()
    for item in payload.items:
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
                recipe_id=recipe.id,
                ingredient_id=item.ingredientId,
                quantity_used=item.quantityUsed,
                unit=item.unit.strip(),
            )
        )

    db.add(
        SalesLog(
            recipe_id=recipe.id,
            quantity_sold=payload.unitsSoldMonthly,
            period=datetime.now(timezone.utc),
        )
    )
    db.commit()

    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe.id)
    return {"success": True, "data": breakdown}


@router.put("/{recipe_id}")
def update_recipe(recipe_id: str, payload: RecipeUpdate, db: Session = Depends(get_db)):
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")

    if payload.name is not None:
        recipe.name = payload.name.strip()
    if payload.category is not None:
        recipe.category = payload.category.strip()
    if payload.sellingPrice is not None:
        recipe.selling_price = payload.sellingPrice
    if payload.targetCostPercent is not None:
        recipe.target_cost_percent = payload.targetCostPercent
    if payload.unitsSoldMonthly is not None:
        recipe.units_sold_monthly = payload.unitsSoldMonthly

    if payload.items is not None:
        db.query(RecipeIngredient).filter(RecipeIngredient.recipe_id == recipe.id).delete()
        seen_ings: set[str] = set()
        for item in payload.items:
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
                    recipe_id=recipe.id,
                    ingredient_id=item.ingredientId,
                    quantity_used=item.quantityUsed,
                    unit=item.unit.strip(),
                )
            )

    db.commit()
    breakdown = CalculatorService.get_recipe_cost_breakdown(db, recipe.id)
    return {"success": True, "data": breakdown}


@router.delete("/{recipe_id}")
def delete_recipe(recipe_id: str, db: Session = Depends(get_db)):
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
    return {"success": True, "deletedId": recipe_id}
