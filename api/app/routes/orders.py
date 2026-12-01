from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session, joinedload

from app.auth import AuthUser, require_roles
from app.database import get_db
from app.models import Order
from app.schemas import CreateOrderInput, VoidOrderInput
from app.services.orders_service import (
    InsufficientStockError,
    OrderAlreadyVoidedError,
    OrderNotFoundError,
    OrdersService,
)
from app.services.websocket_manager import ws_manager

router = APIRouter(prefix="/api/orders", tags=["Quick POS & Orders"])


@router.get("")
def list_orders(limit: int = 100, db: Session = Depends(get_db)):
    orders = (
        db.query(Order)
        .options(joinedload(Order.items))
        .order_by(Order.created_at.desc())
        .limit(limit)
        .all()
    )
    data = [OrdersService.serialize_order(o) for o in orders]
    active = [o for o in data if o["status"] != "CANCELLED"]
    cancelled_count = len(data) - len(active)

    total_revenue = sum(o["totalAmount"] for o in active)
    total_cost = sum(o["totalCost"] for o in active)
    total_profit = total_revenue - total_cost
    return {
        "success": True,
        "count": len(data),
        "summary": {
            "totalRevenue": round(total_revenue, 2),
            "totalCost": round(total_cost, 2),
            "totalProfit": round(total_profit, 2),
            "averageFoodCostPct": round((total_cost / total_revenue) * 100.0, 2)
            if total_revenue > 0
            else 0.0,
            "activeCount": len(active),
            "cancelledCount": cancelled_count,
        },
        "data": data,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: CreateOrderInput,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager", "cashier")),
):
    try:
        result = OrdersService.create_order(
            db, payload, actor_role=user.actor_label
        )
    except InsufficientStockError as exc:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={
                "success": False,
                "code": "INSUFFICIENT_STOCK",
                "error": exc.message,
                "insufficientItems": exc.insufficient_items,
            },
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    # Broadcast real-time ticket to KDS/TV and stock update to all tabs
    await ws_manager.broadcast("NEW_ORDER", result["kdsTicket"])
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "ORDER_DEDUCT",
            "orderNumber": result["order"]["orderNumber"],
            "actorRole": user.actor_label,
        },
    )

    return {
        "success": True,
        "data": result["order"],
        "kdsTicket": result["kdsTicket"],
    }


@router.post("/{order_id}/void")
async def void_order(
    order_id: str,
    payload: VoidOrderInput | None = None,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(require_roles("manager", "cashier")),
):
    reason = payload.reason if payload else "ลูกค้าขอยกเลิกรายการ"
    try:
        result = OrdersService.void_order(
            db,
            order_id=order_id,
            reason=reason,
            actor_role=user.actor_label,
        )
    except OrderNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except OrderAlreadyVoidedError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    await ws_manager.broadcast(
        "ORDER_VOIDED",
        {
            "id": result["kdsTicketId"],
            "orderId": result["order"]["id"],
            "orderNumber": result["orderNumber"],
            "actorRole": user.actor_label,
        },
    )
    await ws_manager.broadcast(
        "STOCK_UPDATED",
        {
            "action": "ORDER_VOID",
            "orderNumber": result["orderNumber"],
            "restoredCount": len(result["restoredItems"]),
            "actorRole": user.actor_label,
        },
    )

    return {
        "success": True,
        "data": result["order"],
        "restoredItems": result["restoredItems"],
    }
