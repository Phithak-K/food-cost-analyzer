from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import WebSocket


class WebSocketManager:
    """
    Stateful Real-Time WebSocket Hub for POS <-> KDS <-> Big Screen TV Display.
    Maintains authoritative in-memory active tickets so newly opened or refreshed
    tabs synchronize instantly via INITIAL_STATE.
    """

    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.active_tickets: dict[str, dict[str, Any]] = {}
        self._init_default_tickets()

    def _init_default_tickets(self) -> None:
        if self.active_tickets:
            return
        now = datetime.now(timezone.utc)
        self.active_tickets["ORD-7801"] = {
            "id": "kds_1",
            "orderNumber": "ORD-7801",
            "tableNumber": "โต๊ะ 04",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "createdAt": (now - timedelta(minutes=6)).isoformat(),
            "status": "COOKING",
            "items": [
                {
                    "recipeId": "rec_1",
                    "recipeName": "Pan-Seared Norwegian Salmon (สเต๊กแซลมอนย่าง)",
                    "category": "Main Course",
                    "quantity": 2,
                    "note": "สุก Medium-Well",
                },
                {
                    "recipeId": "rec_2",
                    "recipeName": "Truffle Cream Fettuccine (เฟตตูชินีครีมทรัฟเฟิล)",
                    "category": "Pasta",
                    "quantity": 1,
                    "note": "เพิ่มพริกไทยดำ",
                },
            ],
        }
        self.active_tickets["ORD-7802"] = {
            "id": "kds_2",
            "orderNumber": "ORD-7802",
            "tableNumber": "โต๊ะ 08",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "createdAt": (now - timedelta(minutes=14)).isoformat(),
            "status": "COOKING",
            "items": [
                {
                    "recipeId": "rec_3",
                    "recipeName": "Wagyu Ribeye MB4/5 Steak (สเต๊กวากิวริบอาย)",
                    "category": "Steak",
                    "quantity": 1,
                    "note": "ความสุก Medium-Rare",
                }
            ],
        }
        self.active_tickets["ORD-7803"] = {
            "id": "kds_3",
            "orderNumber": "ORD-7803",
            "tableNumber": "รับกลับบ้าน (Takeaway)",
            "orderType": "กลับบ้าน (Takeaway)",
            "createdAt": (now - timedelta(minutes=2)).isoformat(),
            "status": "READY",
            "items": [
                {
                    "recipeId": "rec_4",
                    "recipeName": "Tiger Prawn Garlic Butter (กุ้งลายเสือผัดเนยกระเทียม)",
                    "category": "Seafood",
                    "quantity": 2,
                    "note": "",
                },
                {
                    "recipeId": "rec_5",
                    "recipeName": "Creamy Spinach Gratin (ผักโขมอบชีส)",
                    "category": "Appetizer",
                    "quantity": 1,
                    "note": "แยกซอส",
                },
            ],
        }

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
        if not order_number:
            return
        self.active_tickets[order_number] = {
            **order_data,
            "orderNumber": order_number,
            "status": str(order_data.get("status") or "COOKING").upper(),
            "createdAt": order_data.get("createdAt") or datetime.now(timezone.utc).isoformat(),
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
            if (
                key == order_number
                or key == ticket_id
                or (norm_id and (t_id == norm_id or t_ord == norm_id))
                or (norm_ord and (t_ord == norm_ord or t_id == norm_ord))
            ):
                ticket["status"] = new_status
                self.active_tickets[key] = ticket
                return ticket
        return None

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
