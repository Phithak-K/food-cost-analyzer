# MenuEng Pro v2 — Food Cost Analyzer & Restaurant Operations Suite

![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.12+-009688?logo=fastapi&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> **Stack:** Next.js 15 (App Router + TypeScript + Tailwind CSS) + Python FastAPI (SQLAlchemy 2.0 + Pydantic v2 + NumPy) + PostgreSQL 16  
> *(เวอร์ชัน Flutter + Express เดิมถูกสำรองไว้ที่ branch `legacy/flutter-express`)*

ระบบบริหารจัดการต้นทุนอาหารครบวงจร ตั้งแต่การคำนวณต้นทุนมาตรฐานตามสูตร (BOM + Yield %), วิเคราะห์ **Kasavana & Smith Menu Engineering Matrix**, จำลองต้นทุน **What-If Simulation**, พยากรณ์ของเสียด้วย **Python + NumPy**, จุดขาย **Quick POS**, จอครัว **KDS**, จอทีวีเรียลไทม์ (**TV Display**), ไปจนถึงระบบตรวจสอบประวัติเข้า-ออกคลัง (**Stock Audit Ledger**) ในสไตล์ **Modern Deep Dark SaaS + Frosted Glassmorphism**

---

## 🏗️ สถาปัตยกรรมระบบ (System Architecture)

```mermaid
flowchart LR
    subgraph Client["Frontend — Next.js 15 (Port 3000)"]
        UI["App Router Pages (11 Screens)<br/>Dashboard • POS • KDS • TV • Inventory • Audit"]
        CTX["AppContext<br/>Role Guard • Catalog • WebSocket Client"]
        API_CLIENT["Typed API Client (Zero any)"]
        UI --> CTX --> API_CLIENT
    end

    subgraph Backend["Backend — Python FastAPI (Port 8000)"]
        ROUTES["REST Routers<br/>ingredients • recipes • orders • analytics"]
        WS["Native Async WebSocket Hub (/ws)<br/>KDS & TV Live Broadcast"]
        SERVICES["Domain Services<br/>IngredientsService • OrdersService<br/>CalculatorService • ForecastService (NumPy)<br/>SimulationService"]
        ROUTES --> SERVICES
        ROUTES --> WS
    end

    subgraph DB["Database — PostgreSQL 16 (Port 5434)"]
        PG["menueng_v2_db (7 Tables)<br/>ACID FOR UPDATE Locks<br/>CHECK Constraints • NUMERIC/Decimal<br/>Composite & Partial Indexes"]
    end

    API_CLIENT -- "HTTP JSON (REST)" --> ROUTES
    CTX <-- "Bi-directional WebSocket (/ws)" --> WS
    SERVICES -- "SQLAlchemy 2.0 + psycopg" --> PG
```

---

## 🗄️ โครงสร้างฐานข้อมูล (Entity-Relationship Diagram — 7 Tables)

```mermaid
erDiagram
    ingredients ||--o{ recipe_ingredients : "used in BOM"
    recipes ||--o{ recipe_ingredients : "composed of"
    recipes ||--o{ sales_logs : "tracks monthly velocity"
    recipes ||--o{ order_items : "ordered as"
    orders ||--o{ order_items : "contains"
    ingredients |o--o{ stock_movements : "audited by (ON DELETE SET NULL)"

    ingredients {
        varchar id PK
        varchar name
        varchar category
        numeric purchase_price "NUMERIC(12,2) > 0"
        numeric purchase_quantity "NUMERIC(12,3) > 0"
        varchar purchase_unit
        numeric cost_per_base_unit "NUMERIC(12,6)"
        numeric yield_percent "NUMERIC(5,2) 1..100"
        numeric current_stock "NUMERIC(12,2) >= 0"
        numeric min_stock_alert "NUMERIC(12,2) >= 0"
        varchar supplier
        timestamptz created_at
    }

    recipes {
        varchar id PK
        varchar name
        varchar category
        numeric selling_price "NUMERIC(12,2) > 0"
        numeric target_cost_percent "NUMERIC(5,2) 1..100"
        int units_sold_monthly
        timestamptz created_at
    }

    recipe_ingredients {
        varchar id PK
        varchar recipe_id FK
        varchar ingredient_id FK
        numeric quantity_used "NUMERIC(12,3) > 0"
        varchar unit
    }

    sales_logs {
        varchar id PK
        varchar recipe_id FK
        int quantity_sold
        timestamptz period
    }

    orders {
        varchar id PK
        varchar order_number
        varchar table_number
        varchar order_type
        numeric total_amount "NUMERIC(12,2)"
        numeric total_cost "NUMERIC(12,2)"
        varchar status
        varchar kds_status "COOKING | READY | SERVED"
        timestamptz created_at
    }

    order_items {
        varchar id PK
        varchar order_id FK
        varchar recipe_id FK
        varchar recipe_name
        int quantity "> 0"
        numeric price_per_unit "NUMERIC(12,2)"
        numeric cost_per_unit "NUMERIC(12,2)"
        varchar note
    }

    stock_movements {
        varchar id PK
        varchar ingredient_id FK "nullable (SET NULL)"
        varchar ingredient_name
        varchar movement_type "RESTOCK | ORDER_DEDUCT | ADJUSTMENT | WASTE | INITIAL"
        numeric quantity_change "NUMERIC(12,2)"
        varchar unit
        numeric balance_before "NUMERIC(12,2)"
        numeric balance_after "NUMERIC(12,2)"
        varchar reference_code
        varchar actor_role
        varchar note
        timestamptz created_at
    }
```

### จุดเด่นด้านวิศวกรรมฐานข้อมูล (Database Engineering Highlights)
- **Deadlock-Safe Pessimistic Row-Level Locking**: การตัดสต็อก BOM ใน `OrdersService.create_order()` ล็อกแถววัตถุดิบด้วย `SELECT ... FROM ingredients WHERE id IN (...) ORDER BY id ASC FOR UPDATE` (พร้อม `.populate_existing()`) ป้องกัน Race Condition และสต็อกติดลบเมื่อมีหลายเครื่อง POS คิดเงินพร้อมกัน
- **10+ Database-Level `CHECK` Constraints**: บังคับกฎธุรกิจที่ระดับ PostgreSQL โดยตรง (`current_stock >= 0`, `yield_percent > 0 AND yield_percent <= 100`, `kds_status IN (...)`, `movement_type IN (...)`)
- **Fixed-Point Financial Precision (`NUMERIC` / `Decimal`)**: คอลัมน์เงินและสต็อกทั้งหมดใช้ `NUMERIC(12,2)` / `NUMERIC(12,3)` / `NUMERIC(12,6)` คู่กับ Python `Decimal` ไม่มีปัญหาทศนิยมคลาดเคลื่อนแบบ Binary Float
- **Persistent KDS State + Startup Hydration**: สถานะจอครัว (`orders.kds_status`) และหมายเหตุอาหาร (`order_items.note`) เก็บลง PostgreSQL และ hydrate เข้า WebSocket Hub อัตโนมัติทุกครั้งที่รีสตาร์ทเซิร์ฟเวอร์
- **Immutable Audit Ledger (`stock_movements`)**: บันทึกการรับเข้า (`RESTOCK`), ตัดสต็อกอัตโนมัติจาก POS (`ORDER_DEDUCT`), ปรับยอด (`ADJUSTMENT`), ตัดของเสีย (`WASTE`) และยอดตั้งต้น (`INITIAL`) โดยใช้ Foreign Key `ON DELETE SET NULL` เพื่อรักษาประวัติเดิมไว้แม้ลบวัตถุดิบหลัก
- **Composite & Partial Indexes**:
  - `ix_orders_status_created_at (status, created_at DESC)`
  - `ix_orders_kds_status_created_at (kds_status, created_at DESC)`
  - `ix_sales_logs_recipe_period (recipe_id, period DESC)`
  - `ix_ingredients_low_stock (current_stock) WHERE current_stock <= min_stock_alert` *(Partial Index)*
  - `ix_stock_movements_ing_created (ingredient_id, created_at DESC)` & `ix_stock_movements_type_created (movement_type, created_at DESC)`

---

## ✨ ฟีเจอร์หลัก (Features & Pages)

| เส้นทาง (Route) | ฟีเจอร์ | บทบาทที่เข้าถึงได้ |
|---|---|---|
| `/dashboard` | แดชบอร์ด KPI + **Kasavana & Smith Menu Engineering Matrix** (Star / Plowhorse / Puzzle / Dog) | Manager |
| `/pos` | **Quick POS** รับออเดอร์พร้อมเช็กสต็อกแบบเรียลไทม์ + ตัด BOM อัตโนมัติ + Modal แจ้งวัตถุดิบไม่พอ | Manager, Cashier |
| `/kds` | **Kitchen Display System (KDS)** จอคิวครัวเรียลไทม์ + คู่มือสเปกตักปรุง (`PortionGuideModal`) | Manager, Kitchen |
| `/display` | **Big Screen TV Display** เรียกคิวลูกค้า / จุดเสิร์ฟพนักงาน / โหมดคู่ไฮบริด พร้อมเสียงกระดิ่ง Web Audio | All Roles (Public) |
| `/orders` | ประวัติบิลขาย, ต้นทุน BOM รายบิล, กำไรขั้นต้น และ Food Cost % เฉลี่ยจริง | Manager, Cashier |
| `/recipes` & `/recipes/builder` | คลังสูตรอาหาร **40 เมนู** + เครื่องมือสร้าง/แก้ไขสูตรคำนวณต้นทุนสดตาม Yield % | Manager |
| `/ingredients` | คลังวัตถุดิบ **50 รายการ**, แจ้งเตือน Critical Low Stock, เติมสต็อกพร้อมเลข PO และหมายเหตุ | Manager |
| `/stock-movements` | **Stock Audit Ledger** ประวัติเข้า-ออกคลัง, บันทึกของเสีย (`Log Waste`), กรอง/ค้นหา และ **Export CSV** (UTF-8 BOM) | Manager |
| `/forecast` | **Python + NumPy AI Demand & Waste Forecast** พยากรณ์ความต้องการ 7 วันและแจ้งเตือนของเสี่ยงเน่าเสีย | Manager |
| `/simulation` | **What-If Cost Simulation** จำลองผลกระทบเมื่อราคาวัตถุดิบปรับตัวขึ้น-ลงต่อกำไรทั้งร้าน | Manager |

---

## 🔌 API Endpoints Overview (FastAPI Swagger: `/docs`)

| Method | Endpoint | คำอธิบาย |
|---|---|---|
| `GET` | `/api/health` | ตรวจสถานะ API, PostgreSQL driver และจำนวน WebSocket clients |
| `GET` / `POST` | `/api/ingredients` | รายการวัตถุดิบทั้งหมด / เพิ่มวัตถุดิบใหม่ (+ บันทึก `INITIAL` audit log) |
| `PUT` / `DELETE` | `/api/ingredients/{id}` | แก้ไขวัตถุดิบ (+ บันทึก `ADJUSTMENT` เมื่อยอดเปลี่ยน) / ลบวัตถุดิบ |
| `PATCH` | `/api/ingredients/{id}/restock` | เติมสต็อกแบบ `FOR UPDATE` + บันทึก `RESTOCK` audit log |
| `POST` | `/api/ingredients/{id}/waste` | บันทึกของเสียแบบ `FOR UPDATE` (บล็อก 400 ถ้าเกินสต็อก) + บันทึก `WASTE` |
| `GET` | `/api/ingredients/movements` | ดึงประวัติ `stock_movements` (กรองตาม `movement_type`, `ingredient_id`, `search`) |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/recipes` (`/{id}`) | จัดการสูตรอาหาร BOM พร้อมคำนวณต้นทุนและจำนวนจานที่ทำได้สูงสุด |
| `GET` / `POST` | `/api/orders` | ดูประวัติบิลขาย / สร้างออเดอร์ตัดสต็อก BOM แบบ Atomic + Broadcast KDS |
| `GET` | `/api/analytics/menu-matrix` | คำนวณ Kasavana & Smith Menu Engineering Matrix |
| `GET` | `/api/analytics/forecast` | พยากรณ์ความต้องการ 7 วันและความเสี่ยงของเสียด้วย NumPy |
| `POST` | `/api/analytics/simulate` | จำลองผลกระทบราคาวัตถุดิบ (What-If Simulation) |
| `GET` / `PATCH` | `/api/analytics/kds-tickets` (`/{id}/status`) | ดึงคิวครัวจาก PostgreSQL / อัปเดตสถานะ `COOKING → READY → SERVED` |
| `WS` | `/ws` | Real-Time WebSocket Hub สำหรับซิงก์จอ POS, KDS และ TV Display |

---

## 🚀 วิธีรันระบบ (Quick Start)

### วิธีที่ 1: รันด้วย Docker Compose (แนะนำ — เปิดครบทั้ง PostgreSQL 16 + FastAPI + Next.js)

```bash
docker compose up -d --build
```

- **Frontend (Next.js 15):** `http://localhost:3000`
- **Backend API (FastAPI):** `http://localhost:8000`
- **Swagger UI Docs:** `http://localhost:8000/docs`
- **PostgreSQL 16:** `localhost:5434` (DB: `menueng_v2_db`, User: `dev_user`, Pass: `dev_password`)

### วิธีที่ 2: รันแยกเครื่อง Local (Development Mode)

```powershell
# 1) Backend (Python FastAPI — Port 8000)
cd api
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# 2) Frontend (Next.js 15 — Port 3000)
cd web
npm install
npm run dev
```

*(หมายเหตุ: หากรันแบบ Local โดยไม่ได้เปิด Docker ระบบมี SQLite Local Fallback อัตโนมัติเพื่อให้ทดสอบได้ทันที)*

---

## 🔐 รหัส PIN สำหรับทดสอบแยกบทบาท (Role-Based Access)

| บทบาท | PIN | หน้าเริ่มต้น | สิทธิ์การใช้งาน |
|---|:---:|:---:|---|
| **ผู้จัดการ (Manager)** | `1234` | `/dashboard` | เข้าถึงครบทุกหน้า: Matrix, คลัง, Audit Ledger, สูตร, Simulation, AI Forecast, POS, KDS |
| **แคชเชียร์ (Cashier)** | `2222` | `/pos` | รับออเดอร์หน้าร้าน Quick POS และดูประวัติบิลขาย |
| **ครัว (Kitchen)** | `3333` | `/kds` | จอคิวอาหารในครัว KDS และคู่มือสเปกตักปรุง (Portion Guide) |
| **จอทีวีรวม (TV Display)** | ไม่ต้องใช้ PIN | `/display` | เรียกคิวลูกค้า / จุดเสิร์ฟพนักงาน / จอคู่ไฮบริด |

---

## 🎯 ข้อมูล Seed พร้อมเดโม (50 วัตถุดิบ • 40 เมนู • 7 บิล • 10 Audit Logs)

ระบบเติมข้อมูลอัตโนมัติพร้อมชุดทดสอบครบทุกสถานการณ์:
- **3 เมนูเดโมสต็อกใกล้หมด (Low-Stock / Atomic Block Scenario)**:
  1. **Seared French Foie Gras on Toast** (`rec_23`) — ป้าย `⚡ เหลือ 1 ที่` (ตับห่าน `ing_32` คงเหลือ `0.1 kg` ใช้ `80g/จาน` — ลองสั่ง 2 จานจะถูกบล็อกด้วย `InsufficientStockModal`)
  2. **Burrata Cheese Garden Salad** (`rec_22`) — ป้าย `⚡ เหลือ 2 ที่` (ชีสบูร์ราตา `ing_33` คงเหลือ `2 pcs`)
  3. **Warm Apple Cinnamon Croissant Tart** (`rec_25`) & **Croissant** (`rec_15`) — ป้าย `⚡ เหลือ 3 ที่` (แป้งครัวซองต์ `ing_25` คงเหลือ `3 pcs` — ใช้ร่วมกัน 2 เมนูสำหรับสาธิต Cross-Recipe Atomic Blocking)
- **10 เมนูซิกเนเจอร์ฟิวชัน (`rec_31`–`rec_40`)**: ครอบคลุมตั้งแต่เมนูทำกำไรดีเยี่ยมอย่าง *Uni & Hokkaido Scallop Cold Capellini* (`27.9% FC`), *Nam Dok Mai Mango Passion Pavlova* (`24.3% FC`), *Strawberry Rose Uji Matcha Cloud* (`27.6% FC`) ไปจนถึงเมนูต้นทุนสูงเกินเป้าอย่าง *Wagyu A5 Brioche Katsu Sando* (`38.1% FC`) สำหรับสาธิตการวิเคราะห์ Matrix และปรับราคาใน What-If Simulation

---

## 🧪 ชุดทดสอบ (Verification & CI)

```powershell
# Backend Unit & Integration Tests (14 tests: BOM, FOR UPDATE, CHECK constraints, KDS persistence, NUMERIC, Stock Audit)
cd api; .\.venv\Scripts\pytest.exe -v

# Frontend TypeScript Strict Check (0 any) & Production Build
cd web; npm run typecheck; npm run build
```

---

## 📁 โครงสร้างโฟลเดอร์ (Project Structure)

```text
.
├── api/                         # Python FastAPI Backend
│   ├── app/
│   │   ├── main.py              # FastAPI App, Lifespan Startup & WebSocket Hub (/ws)
│   │   ├── database.py          # SQLAlchemy Engine, Auto-Migrations, CHECK & Index Sync
│   │   ├── models.py            # 7 ORM Tables (NUMERIC/Decimal + Constraints + Indexes)
│   │   ├── schemas.py           # Pydantic v2 Request/Response Schemas
│   │   ├── seed.py              # 50 Ingredients, 40 Recipes, 7 Orders, 10 Audit Logs
│   │   ├── routes/              # Thin REST Routers (ingredients, recipes, orders, analytics)
│   │   ├── services/            # Domain Services (Orders, Ingredients, Calculator, Forecast, Simulation, WS)
│   │   └── utils/               # UnitConverter (mass/volume/yield costing)
│   └── tests/test_api.py        # 14 Automated Pytest Cases
├── web/                         # Next.js 15 (TypeScript + Tailwind CSS) Frontend
│   └── src/
│       ├── app/                 # 11 App Router Screens (/dashboard .. /stock-movements)
│       ├── components/          # Reusable UI & Modals (AppShell, LogWasteModal, RestockModal, ...)
│       ├── context/             # Global AppContext (Role, Catalog, Live WebSocket)
│       ├── lib/                 # Typed API Client & Thai Formatters
│       └── types/               # Strict TypeScript Interfaces (0 explicit any)
├── .github/workflows/ci.yml     # GitHub Actions CI (Pytest + TypeScript + Next.js Build)
├── docker-compose.yml           # Isolated v2 Stack (PostgreSQL 16 + FastAPI + Next.js)
└── README.md
```
