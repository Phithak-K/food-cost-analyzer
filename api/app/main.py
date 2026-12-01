from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, active_database_driver, engine, init_db
from app.routes import analytics, auth, ingredients, orders, recipes
from app.seed import (
    seed_database_if_empty,
    seed_expanded_menu_v2_if_missing,
    seed_stock_movements_if_empty,
)
from app.services.orders_service import OrdersService
from app.services.websocket_manager import ws_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database_if_empty(db)
        seed_stock_movements_if_empty(db)
        seed_expanded_menu_v2_if_missing(db)
        # Hydrate real-time KDS WebSocket hub from persisted database orders
        ws_manager.hydrate_from_tickets(OrdersService.list_kds_tickets(db))
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "High-performance Python FastAPI backend for MenuEng Pro: "
        "Food Costing, Kasavana & Smith Menu Engineering Matrix, "
        "NumPy AI Demand & Waste Forecast, What-If Simulation, and Real-Time WebSocket KDS/TV Hub."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(ingredients.router)
app.include_router(recipes.router)
app.include_router(orders.router)
app.include_router(analytics.router)


@app.get("/api/health", tags=["System"])
def health_check():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "success": True,
            "status": "ONLINE",
            "database": "CONNECTED",
            "driver": active_database_driver,
            "service": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "wsClients": len(ws_manager.clients),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        return {
            "success": False,
            "status": "DEGRADED",
            "database": "DISCONNECTED",
            "driver": active_database_driver,
            "error": str(exc),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            msg = await websocket.receive_json()
            event = str(msg.get("event") or msg.get("type") or "").upper()
            data = msg.get("data")

            if event == "PING":
                await websocket.send_json(
                    {
                        "event": "PONG",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
            elif event == "GET_STATE":
                await websocket.send_json(
                    {
                        "event": "INITIAL_STATE",
                        "data": ws_manager.get_tickets_list(),
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
            elif event in ("UPDATE_ORDER_STATUS", "ORDER_STATUS_CHANGED") and isinstance(data, dict):
                # Persist KDS status change in database before broadcasting to all screens
                ticket_id = str(data.get("id") or data.get("orderId") or "")
                order_num = data.get("orderNumber")
                new_status = str(data.get("status") or "").upper()
                broadcast_data = data
                if new_status in ("COOKING", "READY", "SERVED") and (ticket_id or order_num):
                    db = SessionLocal()
                    try:
                        updated = OrdersService.update_kds_status(
                            db=db,
                            ticket_id=ticket_id,
                            new_status=new_status,
                            order_number=str(order_num) if order_num else None,
                        )
                        if updated:
                            broadcast_data = {
                                "id": updated["id"],
                                "orderId": updated["orderId"],
                                "orderNumber": updated["orderNumber"],
                                "status": updated["status"],
                            }
                    finally:
                        db.close()
                await ws_manager.broadcast("ORDER_STATUS_CHANGED", broadcast_data)
            elif event in ("NEW_ORDER", "CREATE_ORDER") and isinstance(data, dict):
                await ws_manager.broadcast("NEW_ORDER", data)
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)
