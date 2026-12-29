# MenuEng Pro v2 — Food Cost Analyzer & Restaurant Operations Suite

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.12+-009688?logo=fastapi&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> **Stack:** Next.js 16 (App Router + React 19 + TypeScript Strict + Tailwind CSS) + Python FastAPI (SQLAlchemy 2.0 + Pydantic v2 + NumPy) + PostgreSQL 16  
> *(เวอร์ชัน Flutter + Express เดิมถูกสำรองไว้ที่ branch `legacy/flutter-express`)*

ระบบบริหารจัดการต้นทุนอาหารและปฏิบัติการร้านอาหารครบวงจร ตั้งแต่การคำนวณต้นทุนมาตรฐานตามสูตร (BOM + Yield %), วิเคราะห์ **Kasavana & Smith Menu Engineering Matrix** (70% Rule & Weighted Avg CM), จำลองต้นทุน **What-If Simulation**, พยากรณ์ยอดใช้และป้องกันของเสียด้วย **Python + NumPy (`np.polyfit`)**, จุดขาย **Quick POS** (ซ่อนต้นทุน/กำไรหน้าร้าน), จอครัว **KDS** ตัวใหญ่ชัด, จอทีวีเรียลไทม์ (**TV Live Display**), ไปจนถึงระบบตรวจสอบประวัติเข้า-ออกคลัง (**Stock Audit Ledger**) ออกแบบในสไตล์ **Practical Pro UI** ที่รองรับการสลับ **โหมดมืด ↔ โหมดสว่างคอนทราสต์สูง (Dark / Light High-Contrast)** สำหรับการใช้งานจริงในร้านอาหาร พร้อมเอฟเฟกต์โชว์เคสเฉพาะหน้าเข้าสู่ระบบ (`/role-select`) และจอทีวี (`/display`)

---

## 🏗️ สถาปัตยกรรมระบบ (System Architecture)

```mermaid
flowchart LR
    subgraph Client["Frontend — Next.js 16 (Port 3000)"]
        UI["App Router Pages (12 Screens)<br/>Role Login • Dashboard • POS • KDS • TV • Inventory • Audit"]
        SHELL["Practical Pro AppShell<br/>Collapsible 3-Group Rail • Ctrl+K Palette • Dark/Light Mode"]
        CTX["AppContext<br/>JWT Role Guard • Catalog • WebSocket Client"]
        API_CLIENT["Typed API Client (Zero any)"]
        UI --> SHELL --> CTX --> API_CLIENT
    end

    subgraph Backend["Backend — Python FastAPI (Port 8000)"]
        AUTH["HS256 JWT Auth + RBAC Guard<br/>manager • cashier • kitchen (Rate Limit 5/min)"]
        ROUTES["REST Routers<br/>auth • ingredients • recipes • orders • analytics"]
        WS["Native Async WebSocket Hub (/ws)<br/>Read-Only Broadcast + JWT-Guarded Mutations"]
        SERVICES["Domain Services<br/>IngredientsService (Auto-PO) • OrdersService (Void)<br/>CalculatorService • ForecastService (NumPy)<br/>SimulationService • Bangkok Timezone (UTC+7)"]
        ROUTES --> AUTH
        ROUTES --> SERVICES
        ROUTES --> WS
    end

    subgraph DB["Database — PostgreSQL 16 (Port 5434)"]
        PG["menueng_v2_db (7 Tables)<br/>ACID FOR UPDATE Locks<br/>CHECK Constraints • NUMERIC(12,3) Gram Precision<br/>Composite & Partial Indexes"]
    end

    API_CLIENT -- "HTTP JSON (REST + Bearer JWT)" --> ROUTES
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
        numeric current_stock "NUMERIC(12,3) >= 0"
        numeric min_stock_alert "NUMERIC(12,3) >= 0"
        int shelf_life_days ">= 1"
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
        varchar order_number "UNIQUE (ORD-YYMMDD-XXXXX)"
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
        varchar movement_type "RESTOCK | ORDER_DEDUCT | ORDER_VOID | ADJUSTMENT | WASTE | INITIAL"
        numeric quantity_change "NUMERIC(12,3)"
        varchar unit
        numeric balance_before "NUMERIC(12,3)"
        numeric balance_after "NUMERIC(12,3)"
        varchar reference_code
        varchar actor_role
        varchar note
        timestamptz created_at
    }
```

### จุดเด่นด้านวิศวกรรมฐานข้อมูลและระบบหลังบ้าน (Engineering Highlights)
- **Deadlock-Safe Pessimistic Row-Level Locking**: การตัดสต็อก BOM ใน `OrdersService.create_order()` ล็อกแถววัตถุดิบด้วย `SELECT ... FROM ingredients WHERE id IN (...) ORDER BY id ASC FOR UPDATE` (พร้อม `.populate_existing()`) ป้องกัน Race Condition และสต็อกติดลบเมื่อมีหลายเครื่อง POS คิดเงินพร้อมกัน
- **Yield-Aware 1-Gram Precision (`NUMERIC(12,3)` / `Decimal`)**: คอลัมน์เงินใช้ `NUMERIC(12,2)` และคอลัมน์สต็อก/ความเคลื่อนไหวคลังใช้ `NUMERIC(12,3)` คู่กับ Python `Decimal` พร้อมคำนวณการตัดวัตถุดิบจริงตาม Yield % (`quantity_used / (yield_percent / 100)`) และ Unit Compatibility Guard ป้องกันการแปลงหน่วยข้ามประเภท (เช่น `kg` ↔ `pcs`)
- **Database-Level `CHECK` Constraints & Delete-In-Use Protection**: บังคับกฎธุรกิจที่ระดับ PostgreSQL (`current_stock >= 0`, `yield_percent > 0 AND yield_percent <= 100`, `shelf_life_days >= 1`, `kds_status IN (...)`, `movement_type IN (...)`) และบล็อกการลบวัตถุดิบที่ยังถูกใช้ในสูตรอาหารด้วย `HTTP 409 Conflict`
- **Bangkok Business Timezone (`Asia/Bangkok`, `UTC+7`)**: คำนวณกรอบวันขาย, เลขที่บิล (`ORD-YYMMDD-XXXXX`) และเส้นแนวโน้มพยากรณ์ 7 วันตามเวลาท้องถิ่นไทย
- **Backend JWT Authentication, RBAC & Security Hardening**: ยืนยัน PIN ผ่าน `POST /api/auth/login` (พร้อม Rate Limit กันเดา PIN 5 ครั้ง/นาที → `HTTP 429`) เพื่อออก Bearer Token `HS256` พร้อม Role Guard (`require_roles`) บน REST API ที่เป็นข้อมูลการเงิน/วิเคราะห์/การแก้ไขทุกเส้น และบน WebSocket Mutating Events, Strict CORS (`settings.CORS_ORIGINS`), HTTP Security Headers (`nosniff`, `DENY`, `Referrer-Policy`), HTML escaping กัน XSS ในใบพิมพ์ PO, Non-root Docker containers และ `npm audit --omit=dev` = **0 vulnerabilities**
- **Compensating ACID Transaction (Void Order + คืนสต็อกตาม Ledger จริง)**: ยกเลิกบิลผ่าน `POST /api/orders/{id}/void` ล็อกแถวบิลและวัตถุดิบด้วย `FOR UPDATE` คืนสต็อกอิงตามประวัติ `ORDER_DEDUCT` จริง (รองรับตัวเลือก `restoreStock: false` กรณีอาหารปรุงแล้วไม่สามารถคืนวัตถุดิบได้) บันทึก `ORDER_VOID` และแจ้งถอดคิวออกจากจอครัว/ทีวีเรียลไทม์
- **Perishable-Safe NumPy AI Forecast & Smart Auto-PO**: ใช้ `np.polyfit` จากประวัติออเดอร์จริง 7–14 วัน (ตัดการนับซ้ำและไม่ผูกค่าคงที่) คู่กับ `shelf_life_days` รายวัตถุดิบ เพื่อจำกัดปริมาณสั่งซื้อไม่ให้เกินอายุเก็บรักษาของสด
- **Immutable Audit Ledger (`stock_movements`) & Composite/Partial Indexes**: บันทึกความเคลื่อนไหวทุกประเภทด้วย `ON DELETE SET NULL` พร้อมดัชนีผสมและ Partial Index (`ix_ingredients_low_stock`, `ix_orders_status_created_at`, `ix_orders_kds_status_created_at`, `ix_sales_logs_recipe_period`, `ix_stock_movements_ing_created`, `ix_stock_movements_type_created`)

---

## ✨ ฟีเจอร์หลักและรูปแบบ UX (Practical Pro Suite — 12 Screens)

- **Workspace Practical Pro Design**: แถบเมนูด้านข้างจัดกลุ่ม 3 หมวด (*หน้าร้าน & ครัว*, *คลัง & สูตรอาหาร*, *วิเคราะห์ & AI*) พับเหลือเฉพาะไอคอนได้, ปุ่มค้นหาลัด **`Ctrl+K` Command Palette** ข้ามหน้า/ค้นหาเมนู/วัตถุดิบได้ทันที, สวิตช์ **โหมดมืด ↔ โหมดสว่างคอนทราสต์สูง (Dark / Light High-Contrast)** 1 คลิก, แถบแจ้งเตือนและลองเชื่อมต่อใหม่เมื่อ API ขัดข้อง, หน้า **Error/404 Boundary**, และ `ConfirmDialogModal` (ไม่ใช้ `confirm()` ของเบราว์เซอร์) โดยคงเอฟเฟกต์โชว์เคสเฉพาะหน้า `/role-select` และ `/display`

| เส้นทาง (Route) | ฟีเจอร์ | บทบาทที่เข้าถึงได้ |
|---|---|---|
| `/role-select` | หน้าเข้าสู่ระบบแยกบทบาทพร้อม Numpad 4 หลัก (HS256 JWT) และทางลัดเปิดจอทีวี | Public |
| `/dashboard` | แดชบอร์ด KPI + **Kasavana & Smith Menu Engineering Matrix** (70% Rule & Weighted Avg CM) + ค้นหา/เรียงลำดับตาราง + Export CSV | Manager |
| `/pos` | **Quick POS** แบ่ง 2 ฝั่งติดจอ (`lg+`), แถบค้นหา/หมวดหมู่ sticky, ปุ่ม `- / +` ขนาดใหญ่, **ซ่อนต้นทุนและกำไรหน้าร้าน**, **หน้าต่างชำระเงิน/คำนวณเงินทอน + พิมพ์ใบเสร็จ 80mm** (`PosCheckoutModal`), หมายเหตุครัว, ตัด BOM อัตโนมัติ | Manager, Cashier |
| `/kds` | **Kitchen Display System (KDS)** ฟอนต์ใหญ่ชัดระยะไกล, เตือนเวลาค้าง 3 ระดับ (ปกติ / 10+ น. / 15+ น. กระพริบแดง), ปุ่ม DONE/SERVED ขนาดใหญ่ + `PortionGuideModal` | Manager, Kitchen |
| `/display` | **Big Screen TV Live Display** กล่อง `NOW CALLING` ตัวเลขยักษ์, กริดคิว 16:9, นาฬิกาดิจิทัล, ปุ่ม **Fullscreen**, โหมดทีวีมืด/สว่าง, และ **Food Runner Dispatch** เตือนอาหารรอเสิร์ฟนาน | Public (ดูคิว) / Manager, Kitchen (กดเสิร์ฟ) |
| `/orders` | ประวัติบิลขายพร้อมค้นหา/กรองสถานะ, ต้นทุน BOM รายบิล, กำไรขั้นต้น, **พิมพ์ใบเสร็จ 80mm ย้อนหลัง** และ **Void & คืนสต็อกอัตโนมัติ** (`VoidOrderModal`) | Manager, Cashier |
| `/recipes` & `/recipes/builder` | คลังสูตรอาหาร **52 เมนู** (สลับมุมมองการ์ด/ตาราง + เรียงตาม FC%/กำไร) + เครื่องมือสร้าง/แก้ไขสูตรคำนวณต้นทุนสดตาม Yield % | Manager |
| `/ingredients` | คลังวัตถุดิบ **65 รายการ**, KPI สรุปมูลค่าสต็อกคลิกกรองด่วน, แถบสัดส่วนสต็อก, เติมสต็อกพร้อมเลข PO และซิงก์เรียลไทม์ | Manager |
| `/stock-movements` | **Stock Audit Ledger** ประวัติเข้า-ออกคลัง (รวม `ORDER_VOID`), บันทึกของเสีย, กรองระดับ SQL และ **Export CSV** | Manager |
| `/forecast` | **Python + NumPy AI Forecast** แบบ **Master-Detail ซ้าย-ขวา** (กราฟ 7 วัน + แนวโน้ม `np.polyfit` ติดหน้าจอ) + **Smart Auto-PO** | Manager |
| `/simulation` | **What-If Cost Simulation** จำลองผลกระทบเมื่อราคาวัตถุดิบปรับตัวขึ้น-ลงต่อกำไรทั้งร้านครบทั้ง 65 วัตถุดิบ | Manager |

---

## 🔌 API Endpoints Overview (FastAPI Swagger: `/docs`)

> **หมายเหตุสิทธิ์เข้าถึง (RBAC Policy):** ข้อมูลการเงิน ต้นทุน บิลขาย ประวัติคลัง และการวิเคราะห์ทั้งหมดล็อกด้วย **Bearer JWT (`require_roles`)** ส่วนเส้นทางที่เป็น Public มีเฉพาะ Health Check, Login, การอ่านแคตตาล็อกเมนู/วัตถุดิบ และการรับข้อมูลคิวแบบอ่านอย่างเดียวสำหรับหน้าจอทีวีหน้าร้าน (`/display`)

| Method | Endpoint | สิทธิ์ (RBAC) | คำอธิบาย |
|---|---|---|---|
| `GET` | `/api/health` | Public | ตรวจสถานะ API, PostgreSQL driver และจำนวน WebSocket clients |
| `POST` | `/api/auth/login` | Public (Rate Limit 5/min) | ยืนยัน PIN และออก **HS256 JWT Token** |
| `GET` | `/api/auth/me` | JWT (Any Role) | ตรวจสอบความถูกต้องของ Token และบทบาทปัจจุบัน |
| `GET` | `/api/ingredients` | Public (Read Catalog) | รายการวัตถุดิบพร้อมสถานะสต็อกและ Yield % |
| `POST` / `PUT` / `DELETE` | `/api/ingredients` (`/{id}`) | **JWT: Manager** | เพิ่ม (`INITIAL`) / แก้ไข (`ADJUSTMENT`) / ลบวัตถุดิบ (บล็อก `409` หากยังผูกในสูตร) |
| `PATCH` / `POST` | `/api/ingredients/{id}/restock`, `/waste` | **JWT: Manager** | เติมสต็อก (`RESTOCK`) / บันทึกของเสีย (`WASTE`) แบบ `FOR UPDATE` + WS `STOCK_UPDATED` |
| `GET` | `/api/ingredients/movements` | **JWT: Manager** | ดึงประวัติ `stock_movements` กรองระดับ SQL (`movement_type`, `ingredient_id`, `search`) |
| `GET` / `POST` | `/api/ingredients/auto-po`, `/purchase-orders/receive` | **JWT: Manager** | **Smart Auto-PO** แยกตามซัพพลายเออร์ (คุมเพดานตาม `shelf_life_days`) / รับของทั้งใบแบบ Atomic |
| `GET` | `/api/recipes` (`/{id}`) | Public (Read Catalog) | รายการสูตรอาหารและรายละเอียด BOM พร้อมจำนวนจานที่ทำได้สูงสุด |
| `POST` / `PUT` / `DELETE` | `/api/recipes` (`/{id}`) | **JWT: Manager** | สร้าง / แก้ไข / ลบสูตรอาหาร BOM (รวมวัตถุดิบซ้ำและตรวจความเข้ากันของหน่วยอัตโนมัติ) |
| `GET` / `POST` | `/api/orders` | **JWT: Manager, Cashier** | ประวัติบิลขาย (SQL Sum) / สร้างออเดอร์ตัดสต็อก BOM+Yield แบบ Atomic + Broadcast KDS |
| `POST` | `/api/orders/{id}/void` | **JWT: Manager, Cashier** | **ยกเลิกบิล & คืนสต็อกตาม Ledger จริง** (เลือกคืนหรือไม่คืนสต็อกได้) + `ORDER_VOID` |
| `GET` | `/api/analytics/menu-matrix` | **JWT: Manager** | คำนวณ Kasavana & Smith Menu Engineering Matrix (70% Rule & Weighted Avg CM) |
| `GET` | `/api/analytics/forecast` | **JWT: Manager** | พยากรณ์ความต้องการ 7 วันด้วย NumPy (`np.polyfit`) และประเมินความเสี่ยงของเสีย |
| `POST` | `/api/analytics/simulate` | **JWT: Manager** | จำลองผลกระทบราคาวัตถุดิบ (What-If Simulation) |
| `GET` | `/api/analytics/kds-tickets` | Public (TV Display Read) | ดึงคิวอาหารปัจจุบันจากฐานข้อมูลสำหรับหน้าจอ KDS และจอทีวีหน้าร้าน |
| `PATCH` | `/api/analytics/kds-tickets/{id}/status` | **JWT: Manager, Kitchen** | อัปเดตสถานะคิว `COOKING → READY → SERVED` และกระจายสัญญาณเรียลไทม์ |
| `WS` | `/ws` | **Public (Read-Only Sync) / JWT (Mutations)** | เปิดรับฟังสถานะคิว/สต็อกเรียลไทม์สำหรับจอทีวี; การส่งคำสั่ง `UPDATE_ORDER_STATUS` ต้องใช้ **JWT: Manager, Kitchen** และ `NEW_ORDER` ต้องใช้ **JWT: Manager, Cashier** |

---

## 🚀 วิธีรันระบบ (Quick Start)

### วิธีที่ 1: รันด้วย Docker Compose (แนะนำ — เปิดครบทั้ง PostgreSQL 16 + FastAPI + Next.js 16)

```bash
docker compose up -d --build
```

- **Frontend (Next.js 16):** `http://localhost:3000`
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

# 2) Frontend (Next.js 16 — Port 3000)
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
| **จอทีวีรวม (TV Display)** | ไม่ต้องใช้ PIN (ดูคิว) | `/display` | เรียกคิวลูกค้า / จอคู่ไฮบริด (การกดยืนยันเสิร์ฟบนจอสาธารณะจะขอ PIN ครัว/ผู้จัดการ) |

---

## 🎯 ข้อมูล Seed พร้อมเดโม (65 วัตถุดิบ • 52 เมนู • 38 บิล • 16 Audit Logs)

ระบบเติมข้อมูลอัตโนมัติพร้อมชุดทดสอบครบทุกสถานการณ์:
- **คลังและเมนูขยายชุด v3 (`ing_1`–`ing_65`, `rec_1`–`rec_52`)**: ครอบคลุม 65 วัตถุดิบพร้อมกำหนด `shelf_life_days` รายตัว และ 52 เมนูอาหาร/ของหวาน/เครื่องดื่ม
- **ประวัติออเดอร์ย้อนหลัง 7 วัน (`ORD-HIST-01`–`ORD-HIST-28` รวม 38 ออเดอร์)**: กระจายยอดขายจริง 7 วันย้อนหลังตามเวลาไทยเพื่อให้โมเดล NumPy `np.polyfit` คำนวณแนวโน้ม (`trendSlopePercent`) ได้จริงทันทีที่เปิดหน้า `/forecast`
- **3 เมนูเดโมสต็อกใกล้หมด (Low-Stock / Atomic Block Scenario)**:
  1. **Seared French Foie Gras on Toast** (`rec_23`) — ป้าย `⚡ เหลือ 1` (ตับห่าน `ing_32` คงเหลือ `0.1 kg` ใช้ `80g/จาน` — ลองสั่ง 2 จานจะถูกบล็อกด้วย `InsufficientStockModal`)
  2. **Burrata Cheese Garden Salad** (`rec_22`) — ป้าย `⚡ เหลือ 2` (ชีสบูร์ราตา `ing_33` คงเหลือ `2 pcs`)
  3. **Warm Apple Cinnamon Croissant Tart** (`rec_25`) & **Croissant** (`rec_15`) — ป้าย `⚡ เหลือ 3` (แป้งครัวซองต์ `ing_25` คงเหลือ `3 pcs` — ใช้ร่วมกัน 2 เมนูสำหรับสาธิต Cross-Recipe Atomic Blocking)

---

## 🧪 ชุดทดสอบ (Verification & CI)

```powershell
# Backend Unit & Integration Tests (26 automated pytest cases — runs on real PostgreSQL 16 in GitHub Actions CI via TEST_DATABASE_URL, or isolated SQLite locally:
# JWT RBAC, Read-Endpoint RBAC, Rate Limit, Security Headers, WS Auth,
# Yield-Aware BOM, 1-Gram Precision, Unit Guards, FOR UPDATE, Void Ledger,
# Perishable Auto-PO, NumPy Trend, Kasavana & Smith Matrix, CHECK, KDS Persistence)
cd api; .\.venv\Scripts\pytest.exe -v

# Frontend TypeScript Strict Check (0 any, 0 unused), Node 22 Unit Tests (12 cases: BOM/Yield, Cash Change/XSS Receipt, RBAC) & Production Build (Next.js 16)
cd web; npm run typecheck; npm test; npm run build
```

---

## 📁 โครงสร้างโฟลเดอร์ (Project Structure)

```text
.
├── api/                         # Python FastAPI Backend
│   ├── app/
│   │   ├── main.py              # FastAPI App, Lifespan Startup, Security Headers & WebSocket Hub (/ws)
│   │   ├── config.py            # Environment Settings & Asia/Bangkok (UTC+7) Business Clock
│   │   ├── auth.py              # HS256 JWT Issuance, RBAC Guards & Login Rate Limiter
│   │   ├── database.py          # SQLAlchemy Engine, Auto-Migrations, CHECK & Index Sync
│   │   ├── models.py            # 7 ORM Tables (NUMERIC(12,3)/Decimal + Constraints + Indexes)
│   │   ├── schemas.py           # Pydantic v2 Request/Response Schemas
│   │   ├── seed.py              # 65 Ingredients, 52 Recipes, 38 Orders (7-Day History), 16 Audit Logs
│   │   ├── routes/              # Thin REST Routers (auth, ingredients, recipes, orders, analytics)
│   │   ├── services/            # Domain Services (Orders, Ingredients, Calculator, Forecast, Simulation, WS)
│   │   └── utils/               # UnitConverter (mass/volume/yield costing + compatibility guard)
│   └── tests/test_api.py        # 26 Automated Pytest Cases
├── web/                         # Next.js 16 (React 19 + TypeScript Strict + Tailwind CSS) Frontend
│   └── src/
│       ├── app/                 # 12 App Router Screens + error.tsx + not-found.tsx
│       ├── components/          # AppShell (Collapsible Rail + Dark/Light + Offline Banner), PosCheckoutModal, ConfirmDialogModal, QuickCommandPalette, Modals, reactbits/
│       ├── context/             # Global AppContext (JWT Role Guard, Catalog, Live WebSocket)
│       ├── lib/                 # Typed API Client, Thai Formatters, 80mm Receipt Builder & __tests__/ (12 Node Unit Tests)
│       └── types/               # Strict TypeScript Interfaces (0 explicit any)
├── .github/workflows/ci.yml     # GitHub Actions CI (PostgreSQL 16 Service + 26 Pytest + 12 Frontend Unit Tests + TypeScript + Next.js 16 Build)
├── docker-compose.yml           # Isolated v2 Stack (PostgreSQL 16 + FastAPI + Next.js 16)
└── README.md
```
