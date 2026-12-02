from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import AuthUser, require_roles
from app.database import get_db
from app.schemas import (
    IngredientCreate,
    IngredientRestock,
    IngredientUpdate,
    IngredientWaste,
    ReceivePurchaseOrderInput,
)
from app.services.ingredients_service import (
    ExcessiveWasteError,
    IngredientInUseError,
    IngredientNotFoundError,
    IngredientsService,
)
from app.services.websocket_manager import ws_manager
from app.utils.unit_converter import IncompatibleUnitError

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
    _user: AuthUser = Depends(require_roles("manager")),
):
    result = IngredientsService.list_stock_movements(
        db,
        movement_type=movement_type,
        ingredient_id=ingredient_id,
        search=search,
        limit=limit,
    )
    return {"success": True, **result}


@router.get("/auto-po")
def get_auto_purchase_orders(
    db: Session = Depends(get_db),
    _user: AuthUser = Depends(require_roles("manager")),
):
    data = IngredientsService.generate_auto_purchase_orders(db)
    return {"success": True, "data": data}


@router.post("/purchase-orders/receive")
async def receive_purchase_order(
    payload: ReceivePurchaseOrderInput,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    try:
        result = IngredientsService.receive_purchase_order(
            db, payload, actor_role=user.actor_label
        )
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "AUTO_PO_RECEIVED",
            "poNumber": result["poNumber"],
            "receivedCount": result["receivedCount"],
            "actorRole": user.actor_label,
        },
    )
    return {"success": True, "data": result}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_ingredient(
    payload: IngredientCreate,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    data = IngredientsService.create_ingredient(
        db, payload, actor_role=user.actor_label
    )
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "CREATED",
            "ingredientId": data["id"],
            "ingredientName": data["name"],
            "actorRole": user.actor_label,
        },
    )
    return {"success": True, "data": data}


@router.put("/{ingredient_id}")
async def update_ingredient(
    ingredient_id: str,
    payload: IngredientUpdate,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    try:
        data = IngredientsService.update_ingredient(
            db, ingredient_id, payload, actor_role=user.actor_label
        )
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except IncompatibleUnitError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "ADJUSTED",
            "ingredientId": data["id"],
            "ingredientName": data["name"],
            "currentStock": data["currentStock"],
            "actorRole": user.actor_label,
        },
    )
    return {"success": True, "data": data}


@router.patch("/{ingredient_id}/restock")
async def restock_ingredient(
    ingredient_id: str,
    payload: IngredientRestock,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    try:
        result = IngredientsService.restock_ingredient(
            db, ingredient_id, payload, actor_role=user.actor_label
        )
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    ing = result["ingredient"]
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "RESTOCK",
            "ingredientId": ing["id"],
            "ingredientName": ing["name"],
            "currentStock": ing["currentStock"],
            "unit": ing["purchaseUnit"],
            "actorRole": user.actor_label,
        },
    )
    return {
        "success": True,
        "data": ing,
        "movement": result["movement"],
    }


@router.post("/{ingredient_id}/waste")
async def log_ingredient_waste(
    ingredient_id: str,
    payload: IngredientWaste,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    try:
        result = IngredientsService.log_waste(
            db, ingredient_id, payload, actor_role=user.actor_label
        )
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ExcessiveWasteError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    ing = result["ingredient"]
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "WASTE",
            "ingredientId": ing["id"],
            "ingredientName": ing["name"],
            "currentStock": ing["currentStock"],
            "unit": ing["purchaseUnit"],
            "actorRole": user.actor_label,
        },
    )
    return {
        "success": True,
        "data": ing,
        "movement": result["movement"],
    }


@router.delete("/{ingredient_id}")
async def delete_ingredient(
    ingredient_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager")),
):
    try:
        IngredientsService.delete_ingredient(db, ingredient_id)
    except IngredientNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except IngredientInUseError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc

    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "DELETED",
            "ingredientId": ingredient_id,
            "actorRole": user.actor_label,
        },
    )
    return {"success": True, "deletedId": ingredient_id}
