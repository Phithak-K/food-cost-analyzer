from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    IngredientCreate,
    IngredientRestock,
    IngredientUpdate,
    IngredientWaste,
)
from app.services.ingredients_service import (
    ExcessiveWasteError,
    IngredientNotFoundError,
    IngredientsService,
)

router = APIRouter(prefix="/api/ingredients", tags=["Ingredients & Inventory"])


@router.get("")
def list_ingredients(
    category: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    data = IngredientsService.list_ingredients(db, category=category, search=search)
    return {"success": True, "count": len(data), "data": data}


@router.get("/movements")
def list_stock_movements(
    movement_type: str | None = None,
    ingredient_id: str | None = None,
    search: str | None = None,
    limit: int = 150,
    db: Session = Depends(get_db),
):
    result = IngredientsService.list_stock_movements(
        db,
        movement_type=movement_type,
        ingredient_id=ingredient_id,
        search=search,
        limit=limit,
    )
    return {"success": True, **result}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_ingredient(payload: IngredientCreate, db: Session = Depends(get_db)):
    data = IngredientsService.create_ingredient(db, payload)
    return {"success": True, "data": data}


@router.put("/{ingredient_id}")
def update_ingredient(
    ingredient_id: str,
    payload: IngredientUpdate,
    db: Session = Depends(get_db),
):
    try:
        data = IngredientsService.update_ingredient(db, ingredient_id, payload)
        return {"success": True, "data": data}
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.patch("/{ingredient_id}/restock")
def restock_ingredient(
    ingredient_id: str,
    payload: IngredientRestock,
    db: Session = Depends(get_db),
):
    try:
        result = IngredientsService.restock_ingredient(db, ingredient_id, payload)
        return {
            "success": True,
            "data": result["ingredient"],
            "movement": result["movement"],
        }
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{ingredient_id}/waste")
def log_ingredient_waste(
    ingredient_id: str,
    payload: IngredientWaste,
    db: Session = Depends(get_db),
):
    try:
        result = IngredientsService.log_waste(db, ingredient_id, payload)
        return {
            "success": True,
            "data": result["ingredient"],
            "movement": result["movement"],
        }
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ExcessiveWasteError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc


@router.delete("/{ingredient_id}")
def delete_ingredient(ingredient_id: str, db: Session = Depends(get_db)):
    try:
        IngredientsService.delete_ingredient(db, ingredient_id)
        return {"success": True, "deletedId": ingredient_id}
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
