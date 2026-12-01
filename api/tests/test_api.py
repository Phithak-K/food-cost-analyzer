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
        login_res = test_client.post(
            "/api/auth/login", json={"role": "manager", "pin": "1234"}
        )
        assert login_res.status_code == 200
        token = login_res.json()["accessToken"]
        test_client.headers.update({"Authorization": f"Bearer {token}"})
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
    assert ing_res.json()["count"] == 50

    rec_res = client.get("/api/recipes")
    assert rec_res.status_code == 200
    rec_body = rec_res.json()
    assert rec_body["count"] == 40

    # Verify all 10 new signature menus (rec_31..rec_40) compute exact costs & canCook
    new_menus = [r for r in rec_body["data"] if r["id"] in {f"rec_{i}" for i in range(31, 41)}]
    assert len(new_menus) == 10
    for menu in new_menus:
        assert menu["totalCost"] > 0
        assert 15.0 <= menu["foodCostPercentage"] <= 45.0
        assert menu["canCook"] is True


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
    assert len(matrix["items"]) >= 40
    assert matrix["totalRevenue"] > 0
    assert sum(matrix["quadrantCounts"].values()) == len(matrix["items"])

    forecast_res = client.get("/api/analytics/forecast")
    assert forecast_res.status_code == 200
    forecast = forecast_res.json()["data"]
    assert "NumPy" in forecast["engine"]
    assert len(forecast["items"]) >= 50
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
    token = client.headers["Authorization"].split(" ", 1)[1]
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
                "token": token,
                "data": {"id": "kds_1", "orderNumber": "ORD-7801", "status": "READY"},
            }
        )
        broadcast = ws.receive_json()
        assert broadcast["event"] == "ORDER_STATUS_CHANGED"
        assert broadcast["data"]["status"] == "READY"


def test_database_check_constraints_enforced(client: TestClient):
    from sqlalchemy.exc import IntegrityError
    from app.database import SessionLocal
    from app.models import Ingredient, Recipe

    # 1. Negative stock must be blocked at DB level
    db = SessionLocal()
    try:
        bad_ing = Ingredient(
            name="Negative Stock Test",
            category="Test",
            purchase_price=100.0,
            purchase_quantity=1.0,
            purchase_unit="kg",
            cost_per_base_unit=0.1,
            yield_percent=100.0,
            current_stock=-1.0,
            min_stock_alert=1.0,
        )
        db.add(bad_ing)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # 2. Invalid yield (> 100%) must be blocked at DB level
        bad_yield = Ingredient(
            name="Bad Yield Test",
            category="Test",
            purchase_price=100.0,
            purchase_quantity=1.0,
            purchase_unit="kg",
            cost_per_base_unit=0.1,
            yield_percent=150.0,
            current_stock=5.0,
            min_stock_alert=1.0,
        )
        db.add(bad_yield)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        # 3. Non-positive recipe selling price must be blocked at DB level
        bad_recipe = Recipe(
            name="Zero Price Dish",
            category="Main Course",
            selling_price=0.0,
            target_cost_percent=30.0,
        )
        db.add(bad_recipe)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_postgres_for_update_ordered_lock_sql():
    from sqlalchemy.dialects import postgresql
    from app.database import SessionLocal
    from app.models import Ingredient

    db = SessionLocal()
    try:
        q = (
            db.query(Ingredient)
            .filter(Ingredient.id.in_(["ing_1", "ing_32"]))
            .order_by(Ingredient.id.asc())
            .with_for_update()
        )
        compiled = str(
            q.statement.compile(dialect=postgresql.dialect())
        )
        assert "ORDER BY ingredients.id ASC" in compiled
        assert "FOR UPDATE" in compiled
    finally:
        db.close()


def test_cross_recipe_shared_ingredient_atomic_blocking(client: TestClient):
    # rec_15 (Croissant) & rec_25 (Apple Croissant Tart) both use ing_25 (3 pcs in stock).
    # Ordering 2 of each (= 4 pcs total) must fail atomically and leave ing_25 at 3.0 pcs.
    fail_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 09",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "items": [
                {"recipeId": "rec_15", "quantity": 2},
                {"recipeId": "rec_25", "quantity": 2},
            ],
        },
    )
    assert fail_res.status_code == 400
    body = fail_res.json()
    assert body["code"] == "INSUFFICIENT_STOCK"
    assert any("Croissant" in i["name"] for i in body["insufficientItems"])

    ings = client.get("/api/ingredients").json()["data"]
    croissant = next(i for i in ings if i["id"] == "ing_25")
    assert croissant["currentStock"] == 3.0


def test_kds_status_persists_across_memory_wipe_and_ws_updates(client: TestClient):
    from sqlalchemy.exc import IntegrityError
    from app.database import SessionLocal
    from app.models import Order
    from app.services.orders_service import OrdersService
    from app.services.websocket_manager import ws_manager

    # 1. Update ORD-7802 -> SERVED via REST API
    res = client.patch(
        "/api/analytics/kds-tickets/ORD-7802/status",
        json={"status": "SERVED", "orderNumber": "ORD-7802"},
    )
    assert res.status_code == 200
    assert res.json()["data"]["status"] == "SERVED"

    # 2. Simulate full server restart wiping in-memory WebSocket hub RAM
    ws_manager.active_tickets.clear()
    assert ws_manager.get_tickets_list() == []

    # 3. Re-hydrate from DB (just like FastAPI lifespan startup) and verify via /ws INITIAL_STATE
    db = SessionLocal()
    try:
        ws_manager.hydrate_from_tickets(OrdersService.list_kds_tickets(db))
    finally:
        db.close()

    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["event"] == "CONNECTED"
        init_msg = ws.receive_json()
        assert init_msg["event"] == "INITIAL_STATE"
        ord_7802 = next(t for t in init_msg["data"] if t["orderNumber"] == "ORD-7802")
        assert ord_7802["status"] == "SERVED"

        # 4. Update ORD-7801 -> SERVED directly over WebSocket with signed JWT and verify DB persistence
        ws_token = client.headers["Authorization"].split(" ", 1)[1]
        ws.send_json(
            {
                "event": "ORDER_STATUS_CHANGED",
                "token": ws_token,
                "data": {"orderNumber": "ORD-7801", "status": "SERVED"},
            }
        )
        bcast = ws.receive_json()
        assert bcast["event"] == "ORDER_STATUS_CHANGED"
        assert bcast["data"]["status"] == "SERVED"

    # Wipe RAM again and query REST endpoint directly from DB
    ws_manager.active_tickets.clear()
    tickets_after = client.get("/api/analytics/kds-tickets").json()["data"]
    ord_7801_after = next(t for t in tickets_after if t["orderNumber"] == "ORD-7801")
    assert ord_7801_after["status"] == "SERVED"

    # 5. Verify invalid kds_status is blocked by DB CHECK constraint
    db = SessionLocal()
    try:
        bad_order = Order(
            order_number="ORD-BAD-KDS",
            table_number="โต๊ะ 01",
            order_type="ทานที่ร้าน (Dine-In)",
            total_amount=100.0,
            total_cost=30.0,
            status="COMPLETED",
            kds_status="INVALID_STATE",
        )
        db.add(bad_order)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_numeric_decimal_precision_and_composite_indexes(client: TestClient):
    from decimal import Decimal
    from sqlalchemy import Numeric
    from app.database import SessionLocal
    from app.models import Ingredient, Order, OrderItem, Recipe, SalesLog

    # 1. Verify all financial & quantity ORM columns use fixed-point Numeric (never Float)
    assert isinstance(Ingredient.__table__.c.purchase_price.type, Numeric)
    assert isinstance(Ingredient.__table__.c.current_stock.type, Numeric)
    assert isinstance(Recipe.__table__.c.selling_price.type, Numeric)
    assert isinstance(Order.__table__.c.total_amount.type, Numeric)
    assert isinstance(Order.__table__.c.total_cost.type, Numeric)
    assert isinstance(OrderItem.__table__.c.price_per_unit.type, Numeric)

    # 2. Verify composite and partial indexes are declared on ORM metadata
    order_indexes = {idx.name for idx in Order.__table__.indexes}
    assert "ix_orders_status_created_at" in order_indexes
    assert "ix_orders_kds_status_created_at" in order_indexes

    sales_indexes = {idx.name for idx in SalesLog.__table__.indexes}
    assert "ix_sales_logs_recipe_period" in sales_indexes

    ing_indexes = {idx.name for idx in Ingredient.__table__.indexes}
    assert "ix_ingredients_low_stock" in ing_indexes

    # 3. Verify exact Decimal arithmetic (0.10 + 0.20 == 0.30, zero binary float drift)
    create_res = client.post(
        "/api/ingredients",
        json={
            "name": "Decimal Precision Test Saffron",
            "category": "Specialty",
            "purchasePrice": 199.95,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "yieldPercent": 100.0,
            "currentStock": 0.1,
            "minStockAlert": 1.0,
            "supplier": "Precision Supply",
        },
    )
    assert create_res.status_code == 201
    ing_id = create_res.json()["data"]["id"]

    restock_res = client.patch(f"/api/ingredients/{ing_id}/restock", json={"amount": 0.2})
    assert restock_res.status_code == 200
    assert restock_res.json()["data"]["currentStock"] == 0.3

    upd_res = client.put(
        f"/api/ingredients/{ing_id}",
        json={"purchasePrice": 249.99, "yieldPercent": 95.5},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["data"]["purchasePrice"] == 249.99

    db = SessionLocal()
    try:
        row = db.query(Ingredient).filter(Ingredient.id == ing_id).first()
        assert row is not None
        assert isinstance(row.purchase_price, Decimal)
        assert row.purchase_price == Decimal("249.99")
        assert row.current_stock == Decimal("0.30")
    finally:
        db.close()

    assert client.delete(f"/api/ingredients/{ing_id}").status_code == 200


def test_stock_movements_audit_ledger_and_waste_logging(client: TestClient):
    from decimal import Decimal
    from sqlalchemy import Numeric
    from sqlalchemy.exc import IntegrityError
    from app.database import SessionLocal
    from app.models import StockMovement

    # 1. Verify ORM Numeric columns & composite indexes
    assert isinstance(StockMovement.__table__.c.quantity_change.type, Numeric)
    assert isinstance(StockMovement.__table__.c.balance_before.type, Numeric)
    assert isinstance(StockMovement.__table__.c.balance_after.type, Numeric)
    sm_indexes = {idx.name for idx in StockMovement.__table__.indexes}
    assert "ix_stock_movements_ing_created" in sm_indexes
    assert "ix_stock_movements_type_created" in sm_indexes

    # 2. Seeded movements exist on GET /api/ingredients/movements
    init_res = client.get("/api/ingredients/movements")
    assert init_res.status_code == 200
    init_body = init_res.json()
    assert init_body["success"] is True
    assert init_body["count"] >= 5
    assert init_body["summary"]["totalMovements"] >= 5

    # 3. Create ingredient -> records INITIAL movement
    create_res = client.post(
        "/api/ingredients",
        json={
            "name": "Audit Ledger Test Truffle",
            "category": "Specialty",
            "purchasePrice": 1200.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "yieldPercent": 100.0,
            "currentStock": 10.0,
            "minStockAlert": 2.0,
            "supplier": "Audit Farms",
        },
    )
    assert create_res.status_code == 201
    ing_id = create_res.json()["data"]["id"]

    # 4. Restock with custom PO & note -> records RESTOCK movement
    restock_res = client.patch(
        f"/api/ingredients/{ing_id}/restock",
        json={
            "amount": 5.5,
            "referenceCode": "PO-AUDIT-01",
            "note": "รับเข้าทดสอบระบบ Audit",
        },
    )
    assert restock_res.status_code == 200
    assert restock_res.json()["data"]["currentStock"] == 15.5
    assert restock_res.json()["movement"]["movementType"] == "RESTOCK"
    assert restock_res.json()["movement"]["quantityChange"] == 5.5
    assert restock_res.json()["movement"]["balanceBefore"] == 10.0
    assert restock_res.json()["movement"]["balanceAfter"] == 15.5
    assert restock_res.json()["movement"]["referenceCode"] == "PO-AUDIT-01"

    # 5. Manual stock edit via PUT -> records ADJUSTMENT movement
    put_res = client.put(f"/api/ingredients/{ing_id}", json={"currentStock": 12.0})
    assert put_res.status_code == 200
    assert put_res.json()["data"]["currentStock"] == 12.0

    # 6. Log waste via POST /waste -> records negative WASTE movement
    waste_res = client.post(
        f"/api/ingredients/{ing_id}/waste",
        json={
            "amount": 2.0,
            "referenceCode": "WASTE-AUDIT-01",
            "note": "วัตถุดิบเสียหายระหว่างเตรียม",
        },
    )
    assert waste_res.status_code == 200
    assert waste_res.json()["data"]["currentStock"] == 10.0
    assert waste_res.json()["movement"]["movementType"] == "WASTE"
    assert waste_res.json()["movement"]["quantityChange"] == -2.0
    assert waste_res.json()["movement"]["balanceBefore"] == 12.0
    assert waste_res.json()["movement"]["balanceAfter"] == 10.0

    # 7. Waste exceeding current stock must return 400 and leave stock untouched
    over_waste = client.post(
        f"/api/ingredients/{ing_id}/waste",
        json={"amount": 50.0, "note": "เกินสต็อก"},
    )
    assert over_waste.status_code == 400

    # Verify all 4 movement types for this ingredient via filtered query
    ing_logs = client.get(f"/api/ingredients/movements?ingredient_id={ing_id}").json()["data"]
    types_logged = {m["movementType"] for m in ing_logs}
    assert types_logged == {"INITIAL", "RESTOCK", "ADJUSTMENT", "WASTE"}

    # 8. POS order automatically logs ORDER_DEDUCT referencing #orderNumber
    order_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 03",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "items": [{"recipeId": "rec_1", "quantity": 1}],
        },
    )
    assert order_res.status_code == 201
    order_num = order_res.json()["data"]["orderNumber"]
    deduct_logs = client.get(
        f"/api/ingredients/movements?movement_type=ORDER_DEDUCT&search={order_num}"
    ).json()["data"]
    assert len(deduct_logs) >= 1
    assert all(m["referenceCode"] == f"#{order_num}" for m in deduct_logs)
    assert all(m["quantityChange"] < 0 for m in deduct_logs)

    # Cleanup test ingredient
    assert client.delete(f"/api/ingredients/{ing_id}").status_code == 200

    # 9. DB CHECK constraint rejects invalid movement_type
    db = SessionLocal()
    try:
        bad_mv = StockMovement(
            ingredient_id="ing_1",
            ingredient_name="Test",
            movement_type="INVALID_TYPE",
            quantity_change=Decimal("1.00"),
            unit="kg",
            balance_before=Decimal("1.00"),
            balance_after=Decimal("2.00"),
        )
        db.add(bad_mv)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_jwt_auth_and_rbac_enforcement():
    with TestClient(app) as anon:
        # 1. Missing token blocked with 401 on protected mutations
        assert (
            anon.post(
                "/api/ingredients",
                json={
                    "name": "Blocked Item",
                    "purchasePrice": 100,
                    "purchaseQuantity": 1,
                    "purchaseUnit": "kg",
                },
            ).status_code
            == 401
        )
        assert (
            anon.patch(
                "/api/analytics/kds-tickets/ORD-7801/status",
                json={"status": "READY"},
            ).status_code
            == 401
        )

        # 2. Wrong PIN rejected with 401
        bad_login = anon.post(
            "/api/auth/login", json={"role": "manager", "pin": "9999"}
        )
        assert bad_login.status_code == 401

        # 3. Cashier JWT can verify /me, but gets 403 on manager & kitchen routes
        c_login = anon.post(
            "/api/auth/login", json={"role": "cashier", "pin": "2222"}
        )
        assert c_login.status_code == 200
        c_headers = {"Authorization": f"Bearer {c_login.json()['accessToken']}"}

        me_res = anon.get("/api/auth/me", headers=c_headers)
        assert me_res.status_code == 200
        assert me_res.json()["user"]["role"] == "cashier"

        assert (
            anon.delete("/api/ingredients/ing_1", headers=c_headers).status_code == 403
        )
        assert (
            anon.patch(
                "/api/analytics/kds-tickets/ORD-7801/status",
                json={"status": "READY"},
                headers=c_headers,
            ).status_code
            == 403
        )

        # 4. Kitchen JWT can update KDS status, but gets 403 on POS orders & ingredients
        k_login = anon.post(
            "/api/auth/login", json={"role": "kitchen", "pin": "3333"}
        )
        assert k_login.status_code == 200
        k_headers = {"Authorization": f"Bearer {k_login.json()['accessToken']}"}

        assert (
            anon.post(
                "/api/orders",
                json={
                    "tableNumber": "โต๊ะ 01",
                    "items": [{"recipeId": "rec_1", "quantity": 1}],
                },
                headers=k_headers,
            ).status_code
            == 403
        )
        assert (
            anon.patch(
                "/api/analytics/kds-tickets/ORD-7803/status",
                json={"status": "READY", "orderNumber": "ORD-7803"},
                headers=k_headers,
            ).status_code
            == 200
        )


def test_void_order_compensating_transaction_and_ws_broadcast(client: TestClient):
    ings_before = {
        i["id"]: i["currentStock"]
        for i in client.get("/api/ingredients").json()["data"]
    }
    salmon_before = ings_before["ing_1"]

    ord_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 07",
            "orderType": "ทานที่ร้าน (Dine-In)",
            "items": [{"recipeId": "rec_1", "quantity": 1}],
        },
    )
    assert ord_res.status_code == 201
    order_id = ord_res.json()["data"]["id"]
    order_num = ord_res.json()["data"]["orderNumber"]

    ings_after_order = {
        i["id"]: i["currentStock"]
        for i in client.get("/api/ingredients").json()["data"]
    }
    assert ings_after_order["ing_1"] == pytest.approx(salmon_before - 0.18, abs=0.01)

    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["event"] == "CONNECTED"
        assert ws.receive_json()["event"] == "INITIAL_STATE"

        void_res = client.post(
            f"/api/orders/{order_id}/void",
            json={"reason": "ทดสอบยกเลิกบิลคืนสต็อก"},
        )
        assert void_res.status_code == 200
        v_body = void_res.json()
        assert v_body["data"]["status"] == "CANCELLED"
        assert any(it["ingredientId"] == "ing_1" for it in v_body["restoredItems"])

        ev1 = ws.receive_json()
        ev2 = ws.receive_json()
        assert {ev1["event"], ev2["event"]} == {"ORDER_VOIDED", "STOCK_UPDATED"}

    ings_after_void = {
        i["id"]: i["currentStock"]
        for i in client.get("/api/ingredients").json()["data"]
    }
    assert ings_after_void["ing_1"] == pytest.approx(salmon_before, abs=0.01)

    void_logs = client.get(
        f"/api/ingredients/movements?movement_type=ORDER_VOID&search={order_num}"
    ).json()["data"]
    assert len(void_logs) >= 1
    assert all(m["referenceCode"] == f"VOID-#{order_num}" for m in void_logs)
    assert all(m["quantityChange"] > 0 for m in void_logs)

    # Double-void must be blocked with 400
    assert (
        client.post(f"/api/orders/{order_id}/void", json={"reason": "ซ้ำ"}).status_code
        == 400
    )

    # Voided order must not appear in active KDS tickets
    kds_nums = {
        t["orderNumber"]
        for t in client.get("/api/analytics/kds-tickets").json()["data"]
    }
    assert order_num not in kds_nums


def test_smart_auto_po_and_atomic_batch_receive_with_ws_sync(client: TestClient):
    po_res = client.get("/api/ingredients/auto-po")
    assert po_res.status_code == 200
    po_data = po_res.json()["data"]
    assert po_data["supplierCount"] >= 1
    assert po_data["totalItems"] >= 1
    assert po_data["grandTotalCost"] > 0

    a = client.post(
        "/api/ingredients",
        json={
            "name": "Auto-PO Batch Item A",
            "category": "Specialty",
            "purchasePrice": 300.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "currentStock": 2.0,
            "minStockAlert": 5.0,
            "supplier": "Batch Supplier Co.",
        },
    ).json()["data"]
    b = client.post(
        "/api/ingredients",
        json={
            "name": "Auto-PO Batch Item B",
            "category": "Specialty",
            "purchasePrice": 200.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "L",
            "currentStock": 1.5,
            "minStockAlert": 5.0,
            "supplier": "Batch Supplier Co.",
        },
    ).json()["data"]

    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["event"] == "CONNECTED"
        assert ws.receive_json()["event"] == "INITIAL_STATE"

        rec_res = client.post(
            "/api/ingredients/purchase-orders/receive",
            json={
                "poNumber": "PO-TEST-BATCH-99",
                "supplier": "Batch Supplier Co.",
                "note": "รับสินค้าทดสอบ Batch PO",
                "items": [
                    {"ingredientId": a["id"], "amount": 8.0},
                    {"ingredientId": b["id"], "amount": 4.5},
                ],
            },
        )
        assert rec_res.status_code == 200
        rec_data = rec_res.json()["data"]
        assert rec_data["poNumber"] == "PO-TEST-BATCH-99"
        assert rec_data["receivedCount"] == 2

        by_id = {ing["id"]: ing for ing in rec_data["ingredients"]}
        assert by_id[a["id"]]["currentStock"] == 10.0
        assert by_id[b["id"]]["currentStock"] == 6.0

        ws_ev = ws.receive_json()
        assert ws_ev["event"] == "STOCK_UPDATED"
        assert ws_ev["data"]["action"] == "AUTO_PO_RECEIVED"
        assert ws_ev["data"]["poNumber"] == "PO-TEST-BATCH-99"

    po_logs = client.get(
        "/api/ingredients/movements?movement_type=RESTOCK&search=PO-TEST-BATCH-99"
    ).json()["data"]
    assert len(po_logs) == 2

    assert client.delete(f"/api/ingredients/{a['id']}").status_code == 200
    assert client.delete(f"/api/ingredients/{b['id']}").status_code == 200


def test_security_hardening_headers_cors_ws_rbac_and_login_rate_limit(client: TestClient):
    from app.routes.auth import reset_login_rate_limit

    # 1. Verify HTTP security headers on API responses
    h_res = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
    assert h_res.status_code == 200
    assert h_res.headers.get("x-content-type-options") == "nosniff"
    assert h_res.headers.get("x-frame-options") == "DENY"
    assert h_res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert h_res.headers.get("access-control-allow-origin") == "http://localhost:3000"

    # Untrusted origin must NOT receive Access-Control-Allow-Origin
    evil_res = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert "access-control-allow-origin" not in evil_res.headers

    # 2. Verify WebSocket mutation rejects missing token (UNAUTHORIZED) & Cashier token (FORBIDDEN)
    with TestClient(app) as anon:
        c_token = anon.post(
            "/api/auth/login", json={"role": "cashier", "pin": "2222"}
        ).json()["accessToken"]

        with anon.websocket_connect("/ws") as ws:
            assert ws.receive_json()["event"] == "CONNECTED"
            assert ws.receive_json()["event"] == "INITIAL_STATE"

            ws.send_json(
                {
                    "event": "ORDER_STATUS_CHANGED",
                    "data": {"orderNumber": "ORD-7802", "status": "COOKING"},
                }
            )
            err1 = ws.receive_json()
            assert err1["event"] == "ERROR"
            assert err1["code"] == "UNAUTHORIZED"

            ws.send_json(
                {
                    "event": "ORDER_STATUS_CHANGED",
                    "token": c_token,
                    "data": {"orderNumber": "ORD-7802", "status": "COOKING"},
                }
            )
            err2 = ws.receive_json()
            assert err2["event"] == "ERROR"
            assert err2["code"] == "FORBIDDEN"

        # 3. Verify login brute-force protection returns HTTP 429 after 5 failed PINs
        reset_login_rate_limit()
        try:
            for _ in range(5):
                r = anon.post("/api/auth/login", json={"role": "kitchen", "pin": "0000"})
                assert r.status_code == 401
            blocked = anon.post("/api/auth/login", json={"role": "kitchen", "pin": "0000"})
            assert blocked.status_code == 429
            assert blocked.headers.get("retry-after") == "60"
        finally:
            reset_login_rate_limit()
