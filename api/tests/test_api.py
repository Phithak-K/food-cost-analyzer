import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Use real PostgreSQL 16 when TEST_DATABASE_URL is provided (e.g. GitHub Actions CI),
# otherwise use an isolated temporary SQLite database for fast local runs.
_external_test_db = os.environ.get("TEST_DATABASE_URL", "").strip()
if _external_test_db:
    os.environ["DATABASE_URL"] = _external_test_db
    os.environ["ALLOW_SQLITE_FALLBACK"] = "false"
else:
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
    if _external_test_db.startswith("postgresql"):
        assert body["driver"] == "PostgreSQL"

    ing_res = client.get("/api/ingredients")
    assert ing_res.status_code == 200
    assert ing_res.json()["count"] == 65

    rec_res = client.get("/api/recipes")
    assert rec_res.status_code == 200
    rec_body = rec_res.json()
    assert rec_body["count"] == 52

    # Verify all v2 (rec_31..40) and v3 (rec_41..52) signature menus compute realistic costs & canCook
    expanded_menus = [
        r for r in rec_body["data"] if r["id"] in {f"rec_{i}" for i in range(31, 53)}
    ]
    assert len(expanded_menus) == 22
    for menu in expanded_menus:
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


def test_postgres_for_update_ordered_lock_sql(client: TestClient):
    _ = client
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
        # Execute live query against the active test DB (real PostgreSQL 16 in CI)
        locked_rows = q.all()
        assert [r.id for r in locked_rows] == ["ing_1", "ing_32"]
        db.rollback()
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
    # rec_1 uses 180g salmon at 92% yield -> 180 / 0.92 = 195.652g -> 0.196 kg deducted
    assert ings_after_order["ing_1"] == pytest.approx(salmon_before - 0.196, abs=0.001)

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


def test_unit_compatibility_guards_and_eggs_unit_fix(client: TestClient):
    from app.utils.unit_converter import IncompatibleUnitError

    # 1. Cross-dimension and container-vs-count conversions must raise IncompatibleUnitError
    with pytest.raises(IncompatibleUnitError):
        UnitConverter.convert(100.0, "g", "L")
    with pytest.raises(IncompatibleUnitError):
        UnitConverter.convert(1.0, "pcs", "pack")
    with pytest.raises(IncompatibleUnitError):
        UnitConverter.convert(1.0, "can", "bottle")
    assert UnitConverter.convert(1.0, "pack", "pack") == 1.0
    assert UnitConverter.convert(12.0, "pcs", "dozen") == 1.0

    # 2. Seeded Eggs (ing_13) use pcs (30 pcs / 165 THB = 5.50 THB/pcs)
    ings = {i["id"]: i for i in client.get("/api/ingredients").json()["data"]}
    eggs = ings["ing_13"]
    assert eggs["purchaseUnit"] == "pcs"
    assert eggs["purchaseQuantity"] == 30.0
    assert eggs["costPerBaseUnit"] == pytest.approx(5.5, abs=1e-4)

    # 3. Creating a recipe with an incompatible unit (Olive Oil L used in grams) must return 400
    bad_rec = client.post(
        "/api/recipes",
        json={
            "name": "Invalid Unit Dish",
            "category": "Main Course",
            "sellingPrice": 200.0,
            "items": [{"ingredientId": "ing_4", "quantityUsed": 20, "unit": "g"}],
        },
    )
    assert bad_rec.status_code == 400

    # 4. Changing an ingredient's purchaseUnit to an incompatible unit while used in recipes must return 400
    bad_upd = client.put("/api/ingredients/ing_1", json={"purchaseUnit": "L"})
    assert bad_upd.status_code == 400


def test_gram_precision_and_yield_aware_stock_deduction(client: TestClient):
    # Create an ingredient with 50% yield and 1.000 kg stock
    ing = client.post(
        "/api/ingredients",
        json={
            "name": "Precision Yield Test Saffron",
            "category": "Specialty",
            "purchasePrice": 1000.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "yieldPercent": 50.0,
            "currentStock": 1.0,
            "minStockAlert": 0.2,
            "shelfLifeDays": 60,
            "supplier": "Precision Co.",
        },
    ).json()["data"]

    # Recipe uses 4g edible -> at 50% yield, raw consumption is 8g = 0.008 kg (would have rounded to 0.01 or 0.00 under _dec2!)
    rec_small = client.post(
        "/api/recipes",
        json={
            "name": "Tiny Saffron Dish",
            "category": "Appetizer",
            "sellingPrice": 250.0,
            "unitsSoldMonthly": 30,
            "items": [{"ingredientId": ing["id"], "quantityUsed": 4, "unit": "g"}],
        },
    ).json()["data"]

    # Recipe using 250g edible at 50% yield needs 500g (0.500 kg) raw -> maxPortionsAvailable must be 2 (NOT 4!)
    rec_yield = client.post(
        "/api/recipes",
        json={
            "name": "Half Yield Dish",
            "category": "Main Course",
            "sellingPrice": 900.0,
            "unitsSoldMonthly": 30,
            "items": [{"ingredientId": ing["id"], "quantityUsed": 250, "unit": "g"}],
        },
    ).json()["data"]
    assert rec_yield["maxPortionsAvailable"] == 2

    # Order 1 Tiny Saffron Dish -> stock must drop by exact 0.008 kg to 0.992 kg
    ord_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 02",
            "items": [{"recipeId": rec_small["id"], "quantity": 1}],
        },
    )
    assert ord_res.status_code == 201
    order_id = ord_res.json()["data"]["id"]

    ing_after = next(
        i for i in client.get("/api/ingredients").json()["data"] if i["id"] == ing["id"]
    )
    assert ing_after["currentStock"] == pytest.approx(0.992, abs=1e-4)

    # Voiding restores exact 0.008 kg back to 1.000 kg
    void_res = client.post(f"/api/orders/{order_id}/void", json={"reason": "precision test"})
    assert void_res.status_code == 200
    ing_restored = next(
        i for i in client.get("/api/ingredients").json()["data"] if i["id"] == ing["id"]
    )
    assert ing_restored["currentStock"] == pytest.approx(1.0, abs=1e-4)

    # Cleanup unused recipe (rec_small has order history so keep it clean)
    assert client.delete(f"/api/recipes/{rec_yield['id']}").status_code == 200


def test_sales_void_and_edit_decrement_without_double_counting(client: TestClient):
    # Verify Menu Matrix reflects decrement after voiding an order (SalesLog no longer traps max value)
    matrix_before = {
        i["recipeId"]: i["unitsSold"]
        for i in client.get("/api/analytics/menu-matrix").json()["data"]["items"]
    }
    forecast_before = {
        i["ingredientId"]: i["dailyConsumption"]
        for i in client.get("/api/analytics/forecast").json()["data"]["items"]
    }

    ord_res = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 04",
            "items": [{"recipeId": "rec_1", "quantity": 3}],
        },
    )
    assert ord_res.status_code == 201
    order_id = ord_res.json()["data"]["id"]

    matrix_mid = {
        i["recipeId"]: i["unitsSold"]
        for i in client.get("/api/analytics/menu-matrix").json()["data"]["items"]
    }
    assert matrix_mid["rec_1"] == matrix_before["rec_1"] + 3

    # Void the order -> unitsSold in Menu Matrix and Forecast dailyConsumption must revert cleanly
    assert (
        client.post(f"/api/orders/{order_id}/void", json={"reason": "revert sales"}).status_code
        == 200
    )
    matrix_after = {
        i["recipeId"]: i["unitsSold"]
        for i in client.get("/api/analytics/menu-matrix").json()["data"]["items"]
    }
    forecast_after = {
        i["ingredientId"]: i["dailyConsumption"]
        for i in client.get("/api/analytics/forecast").json()["data"]["items"]
    }
    assert matrix_after["rec_1"] == matrix_before["rec_1"]
    assert forecast_after["ing_1"] == pytest.approx(forecast_before["ing_1"], abs=1e-3)

    # Editing a recipe to LOWER unitsSoldMonthly must propagate immediately to Menu Matrix
    rec_orig = client.get("/api/recipes/rec_11").json()["data"]
    lowered = max(1, rec_orig["unitsSoldMonthly"] - 10)
    assert (
        client.put("/api/recipes/rec_11", json={"unitsSoldMonthly": lowered}).status_code
        == 200
    )
    matrix_edited = {
        i["recipeId"]: i["unitsSold"]
        for i in client.get("/api/analytics/menu-matrix").json()["data"]["items"]
    }
    assert matrix_edited["rec_11"] == lowered
    # Restore original volume
    assert (
        client.put(
            "/api/recipes/rec_11",
            json={"unitsSoldMonthly": rec_orig["unitsSoldMonthly"]},
        ).status_code
        == 200
    )


def test_forecast_shelf_life_accuracy_perishable_po_cap_and_numpy_trend(client: TestClient):
    from datetime import datetime, timezone
    from app.services.forecast_service import DAY_LABELS_TH, ForecastService

    forecast = client.get("/api/analytics/forecast").json()["data"]
    by_id = {i["ingredientId"]: i for i in forecast["items"]}

    # 1. Jarred Black Truffle Paste (ing_5) must have 90-day shelf life & ZERO spoilage risk
    truffle = by_id["ing_5"]
    assert truffle["shelfLifeDays"] == 90
    assert truffle["riskLevel"] == "SAFE"
    assert truffle["potentialWasteValue"] == 0.0

    # 2. Matcha Espuma & Whipped Cream (ing_39) must be perishable (3 days, NOT 45 days!)
    espuma = by_id["ing_39"]
    assert espuma["shelfLifeDays"] == 3

    # 3. Organic Hen Eggs (ing_13) must report in pcs with realistic 14-day shelf life (NOT 1.5 days of packs!)
    eggs = by_id["ing_13"]
    assert eggs["purchaseUnit"] == "pcs"
    assert eggs["shelfLifeDays"] == 14
    assert eggs["riskLevel"] == "SAFE"

    # 4. Foie Gras (ing_32, shelf life 4 days) reorder horizon must be capped at 4 days, NOT 7 days or 9.9 kg!
    foie = by_id["ing_32"]
    assert foie["shelfLifeDays"] == 4
    assert foie["orderHorizonDays"] == 4

    auto_po = client.get("/api/ingredients/auto-po").json()["data"]
    all_po_items = {
        it["ingredientId"]: it
        for po in auto_po["purchaseOrders"]
        for it in po["items"]
    }
    if "ing_32" in all_po_items:
        # Must NOT over-order 9.9 kg of 4-day shelf-life Foie Gras!
        assert all_po_items["ing_32"]["suggestedQty"] <= foie["dailyConsumption"] * 4.5

    # 5. Dynamic weekday labels start from today's Thailand business weekday (Asia/Bangkok UTC+7)
    from app.config import business_now, settings

    expected_first_day = DAY_LABELS_TH[business_now().weekday()]
    assert truffle["projected7DayLabels"][0] == expected_first_day

    # Verify midnight rollover in Thailand (UTC+7): 2026-12-02 18:00 UTC == 2026-12-03 01:00+07:00 (Thursday พฤ.)
    utc_late_wed = datetime(2026, 12, 2, 18, 0, tzinfo=timezone.utc)
    bkk_early_thu = utc_late_wed.astimezone(settings.BUSINESS_TZ)
    assert bkk_early_thu.date().isoformat() == "2026-12-03"
    assert ForecastService.get_dynamic_weekday_labels(bkk_early_thu.weekday())[0] == "พฤ."

    # Order number and Auto-PO date prefix align with Thailand business date
    today_tag = business_now().strftime("%y%m%d")
    if auto_po["purchaseOrders"]:
        assert auto_po["purchaseOrders"][0]["poNumber"].startswith(f"PO-{today_tag}-")

    # 6. Real NumPy polyfit trend responds to upward vs downward 7-day order series (not row index)
    up_trend = ForecastService.project_7day_demand_numpy(
        10.0, start_weekday=0, recent_7d_series=[5, 6, 7, 8, 9, 10, 12]
    )
    down_trend = ForecastService.project_7day_demand_numpy(
        10.0, start_weekday=0, recent_7d_series=[12, 10, 9, 8, 7, 6, 5]
    )
    assert up_trend[-1] > down_trend[-1]

    # 6b. Seeded 7-day historical POS orders activate real np.polyfit trends out of the box
    assert forecast["totalOrdersAnalyzed"] >= 35
    # Rising signature item (ing_51 Lobster / ing_54 Iberico) has positive multi-day slope
    assert by_id["ing_54"]["activeHistoryDays"] >= 5
    assert by_id["ing_54"]["trendSlopePercent"] > 0
    # Cooling item (ing_36 Mussels) has negative multi-day slope
    assert by_id["ing_36"]["activeHistoryDays"] >= 3
    assert by_id["ing_36"]["trendSlopePercent"] < 0

    # 7. Verify idempotent legacy data migration repairs old pack eggs & default-7 shelf lives
    from decimal import Decimal
    from app.database import SessionLocal
    from app.models import Ingredient
    from app.seed import SEED_SHELF_LIFE_MAP, migrate_legacy_data_fixes

    db = SessionLocal()
    try:
        eggs_row = db.query(Ingredient).filter(Ingredient.id == "ing_13").first()
        assert eggs_row is not None
        eggs_row.purchase_unit = "pack"
        eggs_row.current_stock = Decimal("120.000")
        eggs_row.min_stock_alert = Decimal("20.000")
        db.query(Ingredient).filter(
            Ingredient.id.in_(list(SEED_SHELF_LIFE_MAP.keys()))
        ).update({"shelf_life_days": 7}, synchronize_session="fetch")
        db.commit()

        migrate_legacy_data_fixes(db)
        db.refresh(eggs_row)
        assert eggs_row.purchase_unit == "pcs"
        assert float(eggs_row.current_stock) == 540.0
        assert float(eggs_row.min_stock_alert) == 150.0
        assert eggs_row.shelf_life_days == 14

        truffle_row = db.query(Ingredient).filter(Ingredient.id == "ing_5").first()
        assert truffle_row is not None and truffle_row.shelf_life_days == 90
    finally:
        db.close()


def test_kasavana_smith_matrix_and_consistent_critical_stock(client: TestClient):
    # 1. Verify true Kasavana & Smith 70% Popularity Rule + Weighted Average CM
    matrix = client.get("/api/analytics/menu-matrix").json()["data"]
    items = matrix["items"]
    total_units = sum(it["unitsSold"] for it in items)
    expected_pop = round((total_units / len(items)) * 0.70, 1)
    expected_wcm = round(matrix["totalGrossProfit"] / total_units, 2)

    assert matrix["popularityBenchmark"] == pytest.approx(expected_pop, abs=0.2)
    assert matrix["averageUnitsSold"] == pytest.approx(expected_pop, abs=0.2)
    assert matrix["weightedAverageMargin"] == pytest.approx(expected_wcm, abs=0.2)
    assert matrix["averageContributionMargin"] == pytest.approx(expected_wcm, abs=0.2)

    # 2. Ingredient above minStockAlert must NEVER be falsely flagged as isCriticalStock
    ing = client.post(
        "/api/ingredients",
        json={
            "name": "Consistency Check Spice",
            "category": "Specialty",
            "purchasePrice": 500.0,
            "purchaseQuantity": 100.0,
            "purchaseUnit": "g",
            "currentStock": 180.0,
            "minStockAlert": 100.0,
            "shelfLifeDays": 90,
            "supplier": "Spice Co.",
        },
    ).json()["data"]
    assert ing["isLowStock"] is False
    assert ing["isCriticalStock"] is False
    assert client.delete(f"/api/ingredients/{ing['id']}").status_code == 200


def test_delete_ingredient_in_use_blocked_and_duplicate_bom_merge(client: TestClient):
    # 1. Deleting an ingredient referenced by existing recipes must return 409 Conflict
    del_used = client.delete("/api/ingredients/ing_1")
    assert del_used.status_code == 409

    # 2. Duplicate ingredient rows in a recipe payload must merge quantities instead of dropping row #2
    dup_rec = client.post(
        "/api/recipes",
        json={
            "name": "Merged Duplicate Ingredient Test",
            "category": "Main Course",
            "sellingPrice": 500.0,
            "targetCostPercent": 28.0,
            "unitsSoldMonthly": 50,
            "items": [
                {"ingredientId": "ing_1", "quantityUsed": 100, "unit": "g"},
                {"ingredientId": "ing_1", "quantityUsed": 0.05, "unit": "kg"},
            ],
        },
    )
    assert dup_rec.status_code == 201
    data = dup_rec.json()["data"]
    assert len(data["items"]) == 1
    assert data["items"][0]["quantityUsed"] == pytest.approx(150.0, abs=1e-3)
    assert data["targetCostPercent"] == 28.0
    assert client.delete(f"/api/recipes/{data['id']}").status_code == 200


def test_void_historical_ledger_accuracy_no_restore_and_unique_order_numbers(client: TestClient):
    ing = client.post(
        "/api/ingredients",
        json={
            "name": "Void Drift Guard Beef",
            "category": "Meat",
            "purchasePrice": 1000.0,
            "purchaseQuantity": 1.0,
            "purchaseUnit": "kg",
            "yieldPercent": 100.0,
            "currentStock": 5.0,
            "minStockAlert": 1.0,
            "shelfLifeDays": 5,
            "supplier": "Butcher Co.",
        },
    ).json()["data"]

    rec = client.post(
        "/api/recipes",
        json={
            "name": "Void Drift Test Dish",
            "category": "Main Course",
            "sellingPrice": 400.0,
            "unitsSoldMonthly": 40,
            "items": [{"ingredientId": ing["id"], "quantityUsed": 100, "unit": "g"}],
        },
    ).json()["data"]

    # Order #1 deducts 0.100 kg (5.000 -> 4.900)
    ord1 = client.post(
        "/api/orders",
        json={
            "tableNumber": "โต๊ะ 03",
            "items": [{"recipeId": rec["id"], "quantity": 1, "note": "สุก Medium"}],
        },
    ).json()["data"]

    # Edit recipe BOM AFTER order was placed (change 100g -> 500g!)
    assert (
        client.put(
            f"/api/recipes/{rec['id']}",
            json={"items": [{"ingredientId": ing["id"], "quantityUsed": 500, "unit": "g"}]},
        ).status_code
        == 200
    )

    # Void Order #1 with restoreStock=True -> must restore exact historical 0.100 kg (4.900 -> 5.000), NOT 0.500 kg!
    void1 = client.post(
        f"/api/orders/{ord1['id']}/void",
        json={"reason": "BOM changed test", "restoreStock": True},
    )
    assert void1.status_code == 200
    assert void1.json()["stockRestored"] is True
    assert void1.json()["restoredItems"][0]["restoredAmount"] == pytest.approx(0.1, abs=1e-4)

    ing_after_v1 = next(
        i for i in client.get("/api/ingredients").json()["data"] if i["id"] == ing["id"]
    )
    assert ing_after_v1["currentStock"] == pytest.approx(5.0, abs=1e-4)

    # Order #2 (now uses 500g -> 5.000 -> 4.500) -> Void with restoreStock=False (already served!)
    ord2 = client.post(
        "/api/orders",
        json={"tableNumber": "โต๊ะ 05", "items": [{"recipeId": rec["id"], "quantity": 1}]},
    ).json()["data"]
    assert ord2["orderNumber"] != ord1["orderNumber"]

    void2 = client.post(
        f"/api/orders/{ord2['id']}/void",
        json={"reason": "ลูกค้าไม่พอใจหลังเสิร์ฟ", "restoreStock": False},
    )
    assert void2.status_code == 200
    assert void2.json()["stockRestored"] is False
    assert void2.json()["restoredItems"] == []

    ing_after_v2 = next(
        i for i in client.get("/api/ingredients").json()["data"] if i["id"] == ing["id"]
    )
    assert ing_after_v2["currentStock"] == pytest.approx(4.5, abs=1e-4)


def test_sql_filtered_movements_full_order_aggregates_and_read_endpoint_rbac(client: TestClient):
    # 1. SQL-level filtering BEFORE limit on stock_movements + full-table summary counts
    mv_res = client.get("/api/ingredients/movements?movement_type=WASTE&limit=1").json()
    assert mv_res["count"] == 1
    assert mv_res["data"][0]["movementType"] == "WASTE"
    assert mv_res["summary"]["totalMovements"] >= 10

    # 2. Full-table SQL aggregate summary on GET /api/orders even when limit=1
    ord_res = client.get("/api/orders?limit=1").json()
    assert ord_res["count"] == 1
    assert ord_res["summary"]["activeCount"] >= 5

    # 3. Protected financial/analytics read endpoints enforce strict JWT RBAC
    with TestClient(app) as anon:
        for path in [
            "/api/orders",
            "/api/analytics/menu-matrix",
            "/api/analytics/forecast",
            "/api/ingredients/auto-po",
            "/api/ingredients/movements",
        ]:
            assert anon.get(path).status_code == 401
        assert anon.post("/api/analytics/simulate", json={"adjustments": []}).status_code == 401

        c_token = anon.post(
            "/api/auth/login", json={"role": "cashier", "pin": "2222"}
        ).json()["accessToken"]
        c_headers = {"Authorization": f"Bearer {c_token}"}
        assert anon.get("/api/orders", headers=c_headers).status_code == 200
        assert anon.get("/api/analytics/menu-matrix", headers=c_headers).status_code == 403
        assert anon.get("/api/analytics/forecast", headers=c_headers).status_code == 403
        assert anon.get("/api/ingredients/auto-po", headers=c_headers).status_code == 403
        assert anon.get("/api/ingredients/movements", headers=c_headers).status_code == 403
        assert (
            anon.post(
                "/api/analytics/simulate", json={"adjustments": []}, headers=c_headers
            ).status_code
            == 403
        )

        k_token = anon.post(
            "/api/auth/login", json={"role": "kitchen", "pin": "3333"}
        ).json()["accessToken"]
        k_headers = {"Authorization": f"Bearer {k_token}"}
        assert anon.get("/api/orders", headers=k_headers).status_code == 403
        assert anon.get("/api/analytics/menu-matrix", headers=k_headers).status_code == 403
