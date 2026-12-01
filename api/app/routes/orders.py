from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Order
from app.schemas import CreateOrderInput
from app.services.orders_service import InsufficientStockError, OrdersService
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
    total_revenue = sum(o["totalAmount"] for o in data)
    total_cost = sum(o["totalCost"] for o in data)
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
        },
        "data": data,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_order(payload: CreateOrderInput, db: Session = Depends(get_db)):
    try:
        result = OrdersService.create_order(db, payload)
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
        raise HTTPException(status_code=404, detail=str(exc))

    # Broadcast real-time ticket to KDS and Big Screen TV Display
    await ws_manager.broadcast("NEW_ORDER", result["kdsTicket"])

    return {
        "success": True,
        "data": result["order"],
        "kdsTicket": result["kdsTicket"],
    }
