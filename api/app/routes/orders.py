from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy import case, func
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
from app.utils.unit_converter import IncompatibleUnitError

router = APIRouter(prefix="/api/orders", tags=["Quick POS & Orders"])


@router.get("")
def list_orders(
    limit: int = 100,
    db: Session = Depends(get_db),
    _user: AuthUser = Depends(require_roles("manager", "cashier")),
):
    orders = (
        db.query(Order)
        .options(joinedload(Order.items))
        .order_by(Order.created_at.desc())
        .limit(max(1, min(limit, 500)))
        .all()
    )
    data = [OrdersService.serialize_order(o) for o in orders]

    # Full-table SQL aggregates (never truncated by pagination limit)
    agg = (
        db.query(
            func.coalesce(
                func.sum(
                    case((Order.status != "CANCELLED", Order.total_amount), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Order.status != "CANCELLED", Order.total_cost), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(case((Order.status != "CANCELLED", 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((Order.status == "CANCELLED", 1), else_=0)),
                0,
            ),
        )
        .one()
    )

    total_revenue = float(agg[0] or 0)
    total_cost = float(agg[1] or 0)
    active_count = int(agg[2] or 0)
    cancelled_count = int(agg[3] or 0)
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
            "activeCount": active_count,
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
    except IncompatibleUnitError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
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
    restore_stock = payload.restoreStock if payload is not None else True
    try:
        result = OrdersService.void_order(
            db,
            order_id=order_id,
            reason=reason,
            actor_role=user.actor_label,
            restore_stock=restore_stock,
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
            "stockRestored": result["stockRestored"],
            "actorRole": user.actor_label,
        },
    )

    return {
        "success": True,
        "data": result["order"],
        "restoredItems": result["restoredItems"],
        "stockRestored": result["stockRestored"],
    }
