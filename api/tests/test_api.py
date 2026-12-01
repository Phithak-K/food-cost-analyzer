import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Configure isolated temporary SQLite database before importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["ALLOW_SQLITE_FALLBACK"] = "true"

from app.main import app  # noqa: E402
from app.utils.unit_converter import UnitConverter  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_unit_converter_conversions_and_yield():
    assert UnitConverter.to_base_unit(1.5, "kg") == 1500.0
    assert UnitConverter.to_base_unit(2.0, "L") == 2000.0
    assert UnitConverter.convert(80.0, "g", "kg") == pytest.approx(0.08)
    # Cost of 180g salmon @ 650/kg (0.65/g) with 92% yield -> 117 / 0.92 = 127.1739...
    cost = UnitConverter.calculate_item_cost(0.65, 180.0, "g", 92.0)
    assert cost == pytest.approx(127.1739, rel=1e-3)


def test_health_and_seeded_catalog(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["database"] == "CONNECTED"

    ing_res = client.get("/api/ingredients")
    assert ing_res.status_code == 200
    assert ing_res.json()["count"] == 40

    rec_res = client.get("/api/recipes")
    assert rec_res.status_code == 200
    assert rec_res.json()["count"] == 30


def test_demo_low_stock_max_portions_and_insufficient_block(client: TestClient):
    # rec_23 Foie Gras uses 80g out of 100g (0.1 kg) -> max 1 portion
    foie = client.get("/api/recipes/rec_23").json()["data"]
    assert foie["maxPortionsAvailable"] == 1
    assert foie["canCook"] is True

    # Ordering 2 dishes must fail with INSUFFICIENT_STOCK
    fail_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 05",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "items": [{"recipeId": "rec_23", "quantity": 2}],
        },
    )
    assert fail_res.status_code == 400
    fail_body = fail_res.json()
    assert fail_body["code"] == "INSUFFICIENT_STOCK"
    assert len(fail_body["insufficientItems"]) == 1
    assert "Foie Gras" in fail_body["insufficientItems"][0]["name"]

    # Ordering 1 dish succeeds and atomically reduces stock to 0.02 kg -> 0 portions left
    ok_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 05",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "items": [{"recipeId": "rec_23", "quantity": 1}],
        },
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["success"] is True

    foie_after = client.get("/api/recipes/rec_23").json()["data"]
    assert foie_after["maxPortionsAvailable"] == 0
    assert foie_after["canCook"] is False


def test_ingredient_crud_and_restock(client: TestClient):
    create_res = client.post(
        "/api/ingredients",
        json={
            "name": "Test Sicilian Pistachio",
            "category": "Specialty",
            "purchasePrice": 900.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "yieldPercent": 100.0,
            "currentStock": 5.0,
            "minStockAlert": 2.0,
            "supplier": "Italy Direct",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()["data"]
    ing_id = created["id"]

    restock_res = client.patch(f"/api/ingredients/{ing_id}/restock", json={"amount": 10.0})
    assert restock_res.status_code == 200
    assert restock_res.json()["data"]["currentStock"] == 15.0

    del_res = client.delete(f"/api/ingredients/{ing_id}")
    assert del_res.status_code == 200


def test_recipe_builder_crud(client: TestClient):
    create_res = client.post(
        "/api/recipes",
        json={
            "name": "Hokkaido Scallop Risotto Test",
            "category": "Main Course",
            "sellingPrice": 550.0,
            "targetCostPercent": 30.0,
            "unitsSoldMonthly": 200,
            "items": [
                {"ingredientId": "ing_30", "quantityUsed": 100, "unit": "g"},
                {"ingredientId": "ing_3", "quantityUsed": 80, "unit": "g"},
            ],
        },
    )
    assert create_res.status_code == 201
    rec = create_res.json()["data"]
    assert rec["totalCost"] > 0
    assert rec["foodCostPercentage"] < 30.0
    assert rec["status"] == "EXCELLENT"

    # Update recipe price and verify recomputed breakdown
    upd_res = client.put(
        f"/api/recipes/{rec['id']}",
        json={
            "name": "Hokkaido Scallop Risotto Updated",
            "category": "Main Course",
            "sellingPrice": 600.0,
            "targetCostPercent": 30.0,
            "unitsSoldMonthly": 220,
            "items": [
                {"ingredientId": "ing_30", "quantityUsed": 100, "unit": "g"},
                {"ingredientId": "ing_3", "quantityUsed": 80, "unit": "g"},
            ],
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["data"]["sellingPrice"] == 600.0

    del_res = client.delete(f"/api/recipes/{rec['id']}")
    assert del_res.status_code == 200

    # Deleting a recipe with linked sales history must return 409 Conflict
    conflict_res = client.delete("/api/recipes/rec_1")
    assert conflict_res.status_code == 409


def test_kds_status_rest_endpoint(client: TestClient):
    res = client.get("/api/analytics/kds-tickets")
    assert res.status_code == 200
    tickets = res.json()["data"]
    assert len(tickets) >= 3

    patch_res = client.patch(
        "/api/analytics/kds-tickets/kds_2/status",
        json={"status": "READY", "orderNumber": "ORD-7802"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["status"] == "READY"


def test_analytics_matrix_forecast_and_simulation(client: TestClient):
    matrix_res = client.get("/api/analytics/menu-matrix")
    assert matrix_res.status_code == 200
    matrix = matrix_res.json()["data"]
    assert len(matrix["items"]) >= 30
    assert matrix["totalRevenue"] > 0
    assert sum(matrix["quadrantCounts"].values()) == len(matrix["items"])

    forecast_res = client.get("/api/analytics/forecast")
    assert forecast_res.status_code == 200
    forecast = forecast_res.json()["data"]
    assert "NumPy" in forecast["engine"]
    assert len(forecast["items"]) >= 40
    assert len(forecast["items"][0]["projected7DayTrend"]) == 7

    sim_res = client.post(
        "/api/analytics/simulate",
        json={
            "adjustments": [{"ingredientId": "ing_1", "percentChange": 25.0}],
            "targetCostThreshold": 35.0,
        },
    )
    assert sim_res.status_code == 200
    sim = sim_res.json()["data"]
    assert sim["summary"]["impactedRecipesCount"] > 0
    assert sim["summary"]["netProfitDifference"] < 0


def test_websocket_initial_state_and_status_sync(client: TestClient):
    with client.websocket_connect("/ws") as ws:
        msg1 = ws.receive_json()
        assert msg1["event"] == "CONNECTED"
        msg2 = ws.receive_json()
        assert msg2["event"] == "INITIAL_STATE"
        assert len(msg2["data"]) >= 3

        ws.send_json({"event": "PING"})
        pong = ws.receive_json()
        assert pong["event"] == "PONG"

        ws.send_json(
            {
                "event": "ORDER_STATUS_CHANGED",
                "data": {"id": "kds_1", "orderNumber": "ORD-7801", "status": "READY"},
            }
        )
        broadcast = ws.receive_json()
        assert broadcast["event"] == "ORDER_STATUS_CHANGED"
        assert broadcast["data"]["status"] == "READY"
