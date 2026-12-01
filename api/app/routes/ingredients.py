from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Ingredient
from app.schemas import IngredientCreate, IngredientRestock, IngredientUpdate
from app.services.calculator_service import CalculatorService
from app.utils.unit_converter import UnitConverter

router = APIRouter(prefix="/api/ingredients", tags=["Ingredients & Inventory"])


@router.get("")
def list_ingredients(category: str | None = None, search: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Ingredient).order_by(Ingredient.created_at.asc(), Ingredient.name.asc())
    rows = query.all()
    if category and category.lower() != "all":
        rows = [r for r in rows if r.category.lower() == category.lower()]
    if search:
        q = search.strip().lower()
        rows = [r for r in rows if q in r.name.lower() or q in r.category.lower() or q in r.supplier.lower()]
    data = [CalculatorService.serialize_ingredient(r) for r in rows]
    return {"success": True, "count": len(data), "data": data}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_ingredient(payload: IngredientCreate, db: Session = Depends(get_db)):
    cost_per_base = UnitConverter.compute_cost_per_base_unit(
        payload.purchasePrice, payload.purchaseQuantity, payload.purchaseUnit
    )
    ing = Ingredient(
        name=payload.name.strip(),
        category=payload.category.strip(),
        purchase_price=Decimal(str(payload.purchasePrice)),
        purchase_quantity=Decimal(str(payload.purchaseQuantity)),
        purchase_unit=payload.purchaseUnit.strip(),
        cost_per_base_unit=Decimal(str(cost_per_base)),
        yield_percent=Decimal(str(payload.yieldPercent)),
        current_stock=Decimal(str(payload.currentStock)),
        min_stock_alert=Decimal(str(payload.minStockAlert)),
        supplier=payload.supplier.strip(),
    )
    if payload.id:
        ing.id = payload.id
    db.add(ing)
    db.commit()
    db.refresh(ing)
    return {"success": True, "data": CalculatorService.serialize_ingredient(ing)}


@router.put("/{ingredient_id}")
def update_ingredient(ingredient_id: str, payload: IngredientUpdate, db: Session = Depends(get_db)):
    ing = (
        db.query(Ingredient)
        .filter(Ingredient.id == ingredient_id)
        .with_for_update()
        .populate_existing()
        .first()
    )
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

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
        ing.current_stock = Decimal(str(payload.currentStock))
    if payload.minStockAlert is not None:
        ing.min_stock_alert = Decimal(str(payload.minStockAlert))
    if payload.supplier is not None:
        ing.supplier = payload.supplier.strip()

    ing.cost_per_base_unit = Decimal(
        str(
            UnitConverter.compute_cost_per_base_unit(
                float(ing.purchase_price), float(ing.purchase_quantity), ing.purchase_unit
            )
        )
    )

    db.commit()
    db.refresh(ing)
    return {"success": True, "data": CalculatorService.serialize_ingredient(ing)}


@router.patch("/{ingredient_id}/restock")
def restock_ingredient(ingredient_id: str, payload: IngredientRestock, db: Session = Depends(get_db)):
    ing = (
        db.query(Ingredient)
        .filter(Ingredient.id == ingredient_id)
        .with_for_update()
        .populate_existing()
        .first()
    )
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    new_stock = (
        Decimal(str(ing.current_stock)) + Decimal(str(payload.amount))
    ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    ing.current_stock = new_stock
    db.commit()
    db.refresh(ing)
    return {"success": True, "data": CalculatorService.serialize_ingredient(ing)}


@router.delete("/{ingredient_id}")
def delete_ingredient(ingredient_id: str, db: Session = Depends(get_db)):
    ing = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    db.delete(ing)
    db.commit()
    return {"success": True, "deletedId": ingredient_id}
