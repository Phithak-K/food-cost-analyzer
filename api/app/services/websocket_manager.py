from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket


class WebSocketManager:
    """
    Stateful Real-Time WebSocket Hub for POS <-> KDS <-> Big Screen TV Display.
    Hydrated directly from PostgreSQL persisted orders on server startup so
    kitchen queue state survives container restarts and refreshes.
    """

    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.active_tickets: dict[str, dict[str, Any]] = {}

    def hydrate_from_tickets(self, tickets: list[dict[str, Any]]) -> None:
        """Replace in-memory ticket cache with authoritative tickets loaded from the database."""
        self.active_tickets = {}
        for ticket in tickets:
            key = str(
                ticket.get("orderId")
                or ticket.get("orderNumber")
                or ticket.get("id")
                or ""
            )
            if key:
                self.active_tickets[key] = ticket

    def get_tickets_list(self) -> list[dict[str, Any]]:
        return sorted(
            self.active_tickets.values(),
            key=lambda t: t.get("createdAt", ""),
            reverse=True,
        )

    def record_new_order(self, order_data: dict[str, Any]) -> None:
        if not order_data:
            return
        order_number = str(order_data.get("orderNumber") or order_data.get("id") or "")
        key = str(order_data.get("orderId") or order_number or "")
        if not key:
            return
        self.active_tickets[key] = {
            **order_data,
            "orderNumber": order_number or key,
            "status": str(order_data.get("status") or "COOKING").upper(),
            "createdAt": order_data.get("createdAt")
            or datetime.now(timezone.utc).isoformat(),
        }

    def record_status_change(self, status_data: dict[str, Any]) -> dict[str, Any] | None:
        if not status_data:
            return None
        ticket_id = str(status_data.get("id") or "")
        order_number = str(status_data.get("orderNumber") or "")
        new_status = str(status_data.get("status") or "COOKING").upper()

        norm_id = ticket_id.replace("#", "").strip().lower()
        norm_ord = order_number.replace("#", "").strip().lower()

        for key, ticket in self.active_tickets.items():
            t_id = str(ticket.get("id") or "").replace("#", "").strip().lower()
            t_ord = str(ticket.get("orderNumber") or "").replace("#", "").strip().lower()
            t_oid = str(ticket.get("orderId") or "").replace("#", "").strip().lower()
            if (
                key == order_number
                or key == ticket_id
                or (norm_id and (t_id == norm_id or t_ord == norm_id or t_oid == norm_id))
                or (norm_ord and (t_ord == norm_ord or t_id == norm_ord))
            ):
                ticket["status"] = new_status
                self.active_tickets[key] = ticket
                return ticket
        return None

    def remove_ticket(self, void_data: dict[str, Any]) -> None:
        if not void_data:
            return
        norm_id = str(void_data.get("id") or void_data.get("orderId") or "").replace("#", "").strip().lower()
        norm_ord = str(void_data.get("orderNumber") or "").replace("#", "").strip().lower()
        keys_to_remove: list[str] = []
        for key, ticket in self.active_tickets.items():
            t_id = str(ticket.get("id") or "").replace("#", "").strip().lower()
            t_ord = str(ticket.get("orderNumber") or "").replace("#", "").strip().lower()
            t_oid = str(ticket.get("orderId") or "").replace("#", "").strip().lower()
            if (
                (norm_id and (t_id == norm_id or t_oid == norm_id))
                or (norm_ord and t_ord == norm_ord)
            ):
                keys_to_remove.append(key)
        for k in keys_to_remove:
            self.active_tickets.pop(k, None)

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.clients.add(websocket)
        now_iso = datetime.now(timezone.utc).isoformat()
        await websocket.send_json(
            {
                "event": "CONNECTED",
                "message": "Connected to MenuEng Pro FastAPI Real-Time KDS Hub",
                "timestamp": now_iso,
            }
        )
        await websocket.send_json(
            {
                "event": "INITIAL_STATE",
                "data": self.get_tickets_list(),
                "timestamp": now_iso,
            }
        )

    def disconnect(self, websocket: WebSocket) -> None:
        self.clients.discard(websocket)

    async def broadcast(self, event: str, data: Any) -> None:
        if event == "NEW_ORDER" and isinstance(data, dict):
            self.record_new_order(data)
        elif event == "ORDER_STATUS_CHANGED" and isinstance(data, dict):
            self.record_status_change(data)
        elif event == "ORDER_VOIDED" and isinstance(data, dict):
            self.remove_ticket(data)

        payload = {
            "event": event,
            "data": data,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        stale: list[WebSocket] = []
        for client in list(self.clients):
            try:
                await client.send_json(payload)
            except Exception:
                stale.append(client)
        for s in stale:
            self.clients.discard(s)


ws_manager = WebSocketManager()
