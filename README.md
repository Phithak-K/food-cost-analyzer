# MenuEng Pro v2 — Next.js (TypeScript) + Python FastAPI Edition

> **Stack:** Next.js 15 (TypeScript + Tailwind CSS) + Python FastAPI + PostgreSQL 16 (เวอร์ชัน Flutter + Express เดิมถูกสำรองไว้ที่ branch `legacy/flutter-express`)

ระบบบริหารจัดการต้นทุนอาหาร วิเคราะห์ Menu Engineering Matrix, จุดขาย Quick POS, จอครัว KDS, จอทีวีเรียลไทม์ (TV Display), และพยากรณ์ของเสียด้วย Python + NumPy ในสไตล์ **Modern Deep Dark SaaS + Frosted Glassmorphism** (แรงบันดาลใจจาก Vercel / Linear)

---

## 🏗️ สถาปัตยกรรม (Architecture)

- **Frontend (`web/`):** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Recharts + `Prompt` Font
- **Backend (`api/`):** Python FastAPI + SQLAlchemy 2.0 + Pydantic v2 + NumPy + Native Async WebSocket Hub (`/ws`) + Auto Swagger Docs (`/docs`)
- **Database:** รองรับ **PostgreSQL** (`localhost:5434/menueng_v2_db` แยกพอร์ตและ volume `menueng_v2_pgdata` ออกจาก `main` อย่างสมบูรณ์) และสลับใช้ **SQLite Local Fallback** อัตโนมัติหากไม่ได้เปิด Docker เพื่อให้เปิดใช้งานได้ทันทีทุกเครื่อง

---

## 🚀 วิธีรันระบบ (Quick Start)

### 1. รันฝั่ง Backend (Python FastAPI — Port 8000)

```bash
cd api
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

- API Health: `http://localhost:8000/api/health`
- Swagger UI Docs: `http://localhost:8000/docs`
- WebSocket Hub: `ws://localhost:8000/ws`

### 2. รันฝั่ง Frontend (Next.js — Port 3000)

```bash
cd web
npm install
npm run dev
```

เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

### 3. หรือรันด้วย Docker Compose

```bash
docker compose up --build
```

---

## 🔐 รหัส PIN สำหรับทดสอบแยกบทบาท (Role-Based Access)

| บทบาท                      |      PIN       | หน้าเริ่มต้น | สิทธิ์การใช้งาน                                          |
| :------------------------- | :------------: | :----------: | :------------------------------------------------------- |
| **ผู้จัดการ (Manager)**    |     `1234`     | `/dashboard` | เข้าถึงครบทุกเมนู + เติมสต็อก + Simulation + AI Forecast |
| **แคชเชียร์ (Cashier)**    |     `2222`     |    `/pos`    | รับออเดอร์หน้าร้าน Quick POS & ประวัติการขาย             |
| **ครัว (Kitchen)**         |     `3333`     |    `/kds`    | จอคิวอาหารในครัว KDS & สเปกตักปรุง (Portion Guide)       |
| **จอทีวีรวม (TV Display)** | ไม่ต้องใช้ PIN |  `/display`  | เรียกคิวลูกค้า / จุดเสิร์ฟพนักงาน / จอคู่ไฮบริด          |

---

## 🎯 ข้อมูล Demo วัตถุดิบใกล้หมด (Low-Stock Test Scenario)

ระบบ Seed ข้อมูลพร้อมใช้ **40 วัตถุดิบ & 30 เมนู** โดยมี 3 เมนูที่ตั้งค่าสต็อกต่ำไว้สำหรับสาธิตระบบแจ้งเตือน **Out of Stock / InsufficientStockModal**:

1. **Seared French Foie Gras on Toast** (`Appetizer`) — ป้าย `⚡ เหลือ 1 ที่` (ตับห่านคงเหลือ `0.1 kg` ใช้ `80g/จาน`)
2. **Burrata Cheese Garden Salad** (`Appetizer`) — ป้าย `⚡ เหลือ 2 ที่` (ชีสบูร์ราตาคงเหลือ `2 pcs`)
3. **Warm Apple Cinnamon Croissant Tart** (`Dessert`) — ป้าย `⚡ เหลือ 3 ที่` (แป้งครัวซองต์คงเหลือ `3 pcs`)

---

## 🧪 ชุดทดสอบ (Verification)

```bash
# Backend Pytest
cd api && .\.venv\Scripts\pytest.exe -v

# Frontend TypeScript & Production Build
cd web && npm run typecheck && npm run build
```
