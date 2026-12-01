from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import KdsStatusUpdate, SimulationRequest
from app.services.calculator_service import CalculatorService
from app.services.forecast_service import ForecastService
from app.services.simulation_service import SimulationService
from app.services.websocket_manager import ws_manager

router = APIRouter(prefix="/api/analytics", tags=["Analytics, AI Forecast & KDS"])


@router.get("/menu-matrix")
def get_menu_matrix(db: Session = Depends(get_db)):
    data = CalculatorService.get_menu_matrix_analytics(db)
    return {"success": True, "data": data}


@router.get("/forecast")
def get_demand_forecast(db: Session = Depends(get_db)):
    data = ForecastService.get_demand_and_waste_forecast(db)
    return {"success": True, "data": data}


@router.post("/simulate")
def simulate_what_if(payload: SimulationRequest, db: Session = Depends(get_db)):
    data = SimulationService.simulate_cost_impact(db, payload)
    return {"success": True, "data": data}


@router.get("/kds-tickets")
def get_kds_tickets():
    return {"success": True, "data": ws_manager.get_tickets_list()}


@router.patch("/kds-tickets/{ticket_id}/status")
async def update_kds_ticket_status(ticket_id: str, payload: KdsStatusUpdate):
    updated = ws_manager.record_status_change(
        {
            "id": ticket_id,
            "orderNumber": payload.orderNumber or ticket_id,
            "status": payload.status,
        }
    )
    if not updated:
        raise HTTPException(status_code=404, detail="KDS ticket not found")

    await ws_manager.broadcast(
        "ORDER_STATUS_CHANGED",
        {
            "id": updated["id"],
            "orderNumber": updated["orderNumber"],
            "status": updated["status"],
        },
    )
    return {"success": True, "data": updated}
