from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models import (
    Ingredient,
    Order,
    OrderItem,
    Recipe,
    RecipeIngredient,
    SalesLog,
    StockMovement,
)
from app.utils.unit_converter import UnitConverter

# All 40 Ingredients (matching main branch + demo low-stock items ing_25, ing_32, ing_33)
SEED_INGREDIENTS = [
    ("ing_1", "Norwegian Salmon Fillet (ปลาแซลมอน)", "Seafood", 650.0, 1.0, "kg", 92.0, 80.0, 10.0, "Ocean Fresh Co."),
    ("ing_2", "Australian Wagyu Ribeye MB4/5 (เนื้อวากิว)", "Meat", 1450.0, 1.0, "kg", 95.0, 50.0, 8.0, "Prime Butcher Supply"),
    ("ing_3", "Jasmine Rice 105 (ข้าวหอมมะลิ)", "Dry Goods", 42.0, 1.0, "kg", 100.0, 150.0, 20.0, "Thai Rice Mill Ltd."),
    ("ing_4", "Extra Virgin Olive Oil (น้ำมันมะกอก)", "Oil & Condiments", 380.0, 1.0, "L", 100.0, 80.0, 10.0, "Euro Imports Co."),
    ("ing_5", "Italian Black Truffle Paste (เห็ดทรัฟเฟิลดำ)", "Specialty", 1200.0, 500.0, "g", 100.0, 5000.0, 500.0, "Gourmet Deli Supply"),
    ("ing_6", "Fresh Heavy Cream 35% (วิปปิ้งครีมสด)", "Dairy", 185.0, 1.0, "L", 100.0, 250.0, 20.0, "Dairy Farm Thailand"),
    ("ing_7", "Parmigiano Reggiano 24M (พาร์มีซานชีส)", "Dairy", 980.0, 1.0, "kg", 96.0, 45.0, 6.0, "Euro Imports Co."),
    ("ing_8", "Fresh Tiger Prawns (กุ้งลายเสือ)", "Seafood", 450.0, 1.0, "kg", 75.0, 60.0, 10.0, "Ocean Fresh Co."),
    ("ing_9", "Organic Baby Spinach (ผักโขม)", "Produce", 180.0, 1.0, "kg", 88.0, 35.0, 6.0, "Green Valley Organic"),
    ("ing_10", "Kurobuta Pork Chop (พอร์คชอปคุโรบูตะ)", "Meat", 360.0, 1.0, "kg", 92.0, 60.0, 10.0, "Prime Butcher Supply"),
    ("ing_11", "S-Pure Chicken Breast (อกไก่ออร์แกนิก)", "Meat", 135.0, 1.0, "kg", 95.0, 60.0, 10.0, "Betagro Fresh"),
    ("ing_12", "Smoked Streaky Bacon (เบคอนรมควันไม้แอปเปิ้ล)", "Meat", 290.0, 1.0, "kg", 98.0, 18.0, 5.0, "Artisan Smokehouse"),
    ("ing_13", "Organic Hen Eggs No.1 (ไข่ไก่ออร์แกนิกคัดพิเศษ)", "Dairy", 165.0, 30.0, "pack", 100.0, 120.0, 20.0, "Happy Hen Farm"),
    ("ing_14", "Pure Anchor Butter Unsalted (เนยสดแท้ชนิดจืด)", "Dairy", 260.0, 1.0, "kg", 100.0, 22.0, 5.0, "Fonterra Foodservices"),
    ("ing_15", "Meiji Pasteurized Fresh Milk (นมสดพาสเจอร์ไรส์)", "Dairy", 98.0, 2.0, "L", 100.0, 300.0, 25.0, "CP-Meiji Supply"),
    ("ing_16", "Fresh Garlic & French Rosemary (กระเทียมและโรสแมรี่สด)", "Produce", 120.0, 1.0, "kg", 88.0, 25.0, 4.0, "Royal Project Foundation"),
    ("ing_17", "Hydroponic Salad Greens & Tomatoes (ผักสลัดรวมและมะเขือเทศเชอร์รี่)", "Produce", 160.0, 1.0, "kg", 90.0, 30.0, 5.0, "Green Valley Organic"),
    ("ing_18", "Fresh Champignon Mushrooms (เห็ดแชมปิญองสด)", "Produce", 190.0, 1.0, "kg", 92.0, 28.0, 5.0, "Royal Project Foundation"),
    ("ing_19", "Wild Holy Basil & Bird Eye Chili (ใบกะเพราป่าและพริกขี้หนู)", "Produce", 95.0, 1.0, "kg", 85.0, 20.0, 4.0, "Thai Fresh Market"),
    ("ing_20", "Italian Bronze-Cut Spaghetti No.12 (เส้นสปาเก็ตตี้อิตาเลียน)", "Dry Goods", 140.0, 1.0, "kg", 100.0, 60.0, 10.0, "Euro Imports Co."),
    ("ing_21", "Ceremonial Uji Matcha Powder (ผงมัทฉะอุจิแท้เกรดพิธีการ)", "Specialty", 850.0, 100.0, "g", 100.0, 2000.0, 250.0, "Kyoto Tea Imports"),
    ("ing_22", "100% Japanese Yuzu Purée (น้ำส้มยูซุคั้นสดแท้)", "Specialty", 690.0, 1.0, "L", 100.0, 35.0, 5.0, "Tokyo Gourmet Direct"),
    ("ing_23", "Single Origin Arabica Beans (เมล็ดกาแฟอาราบิก้าคั่วพิเศษ)", "Specialty", 780.0, 1.0, "kg", 100.0, 45.0, 8.0, "Chiang Mai Artisan Roasters"),
    ("ing_24", "Belgian Dark Chocolate 70.5% Callets (ดาร์กช็อกโกแลตเบลเยียม)", "Specialty", 520.0, 1.0, "kg", 100.0, 40.0, 6.0, "Callebaut Thailand"),
    ("ing_25", "Golden French Butter Croissant Dough (แป้งครัวซองต์เนยสดฝรั่งเศส)", "Bakery", 35.0, 1.0, "pcs", 100.0, 3.0, 15.0, "Bridor Gourmet France"),  # Demo Low Stock: 3 pcs
    ("ing_26", "Avocado Hass Grade A (อะโวคาโดแฮสส์คัดสด)", "Produce", 240.0, 1.0, "kg", 70.0, 80.0, 10.0, "New Zealand Fresh Produce"),
    ("ing_27", "Organic Passion Fruit Purée (เสาวรสสดแท้ 100%)", "Specialty", 280.0, 1.0, "L", 100.0, 60.0, 8.0, "Royal Project Foundation"),
    ("ing_28", "French Crispy Potato Fries (มันฝรั่งเส้นสไตล์ฝรั่งเศส)", "Dry Goods", 95.0, 1.0, "kg", 95.0, 120.0, 15.0, "McCain Foods"),
    ("ing_29", "White Truffle Olive Oil (น้ำมันเห็ดทรัฟเฟิลขาวเข้มข้น)", "Specialty", 890.0, 1.0, "L", 100.0, 50.0, 6.0, "Urbani Tartufi Italy"),
    ("ing_30", "Hokkaido Scallops Sashimi Grade (หอยเชลล์ฮอกไกโดเกรดซาชิมิ)", "Seafood", 1200.0, 1.0, "kg", 95.0, 50.0, 8.0, "Hokkaido Seafood Direct"),
    ("ing_31", "Italian Squid Ink Spaghetti (เส้นสปาเก็ตตี้หมึกดำอิตาเลียน)", "Dry Goods", 190.0, 1.0, "kg", 100.0, 60.0, 10.0, "De Cecco Italy"),
    ("ing_32", "French Foie Gras Rougié (ตับห่านฟัวกราส์ฝรั่งเศส)", "Meat", 2400.0, 1.0, "kg", 90.0, 0.1, 5.0, "Rougié Gourmet France"),  # Demo Critical Low Stock: 100g (1 dish only!)
    ("ing_33", "Artisan Burrata Cheese (ชีสบูร์ราตาอิตาเลียนสด)", "Dairy", 160.0, 1.0, "pcs", 100.0, 2.0, 10.0, "Caseificio Italiano"),  # Demo Critical Low Stock: 2 pcs
    ("ing_34", "Fuji Apple & Cinnamon Compote (แอปเปิ้ลฟูจิและซินนามอน)", "Specialty", 220.0, 1.0, "kg", 100.0, 60.0, 8.0, "Aomori Apple Supply"),
    ("ing_35", "Craft Japanese Yuzu Soda & Tonic (คราฟต์ยูซุโซดาโทนิก)", "Beverage", 45.0, 1.0, "can", 100.0, 250.0, 30.0, "Kochi Citrus Direct"),
    ("ing_36", "Fresh Atlantic Black Mussels (หอยแมลงภู่ดำแอตแลนติกสด)", "Seafood", 350.0, 1.0, "kg", 80.0, 40.0, 8.0, "Ocean Fresh Co."),
    ("ing_37", "White Wine Pinot Grigio for Cooking (ไวน์ขาวสำหรับปรุงอาหาร)", "Oil & Condiments", 280.0, 1.0, "L", 100.0, 35.0, 5.0, "Euro Imports Co."),
    ("ing_38", "Japanese A5 Miyazaki Wagyu Striploin (เนื้อวากิวมิยาซากิ A5 คัดพิเศษ)", "Meat", 3200.0, 1.0, "kg", 98.0, 20.0, 5.0, "Miyazaki Wagyu Guild Japan"),
    ("ing_39", "Matcha Green Tea Espuma & Whipped Cream (เอสพูม่าชาเขียวมัทฉะเข้มข้น)", "Dairy", 260.0, 1.0, "L", 100.0, 35.0, 5.0, "Uji Tea Master Farm"),
    ("ing_40", "Italian Ladyfingers Savoiardi (บิสกิตเลดี้ฟิงเกอร์แท้)", "Bakery", 85.0, 1.0, "pack", 100.0, 80.0, 15.0, "Vicenzi Bakery Italy"),
]

# All 30 Recipes
SEED_RECIPES = [
    ("rec_1", "Pan-Seared Norwegian Salmon (สเต๊กแซลมอนย่าง)", "Main Course", 490.0, 30.0, 380, [("ing_1", 180, "g"), ("ing_4", 20, "ml"), ("ing_9", 80, "g")]),
    ("rec_2", "Truffle Cream Fettuccine (เฟตตูชินีครีมทรัฟเฟิล)", "Pasta", 380.0, 30.0, 430, [("ing_5", 15, "g"), ("ing_6", 120, "ml"), ("ing_7", 30, "g")]),
    ("rec_3", "Wagyu Ribeye MB4/5 Steak (สเต๊กวากิวริบอาย)", "Steak", 1450.0, 32.0, 85, [("ing_2", 250, "g"), ("ing_4", 20, "ml")]),
    ("rec_4", "Tiger Prawn Garlic Butter (กุ้งลายเสือผัดเนยกระเทียม)", "Seafood", 280.0, 32.0, 490, [("ing_8", 200, "g"), ("ing_4", 30, "ml")]),
    ("rec_5", "Creamy Spinach Gratin (ผักโขมอบชีส)", "Appetizer", 190.0, 30.0, 210, [("ing_9", 150, "g"), ("ing_6", 80, "ml"), ("ing_7", 40, "g")]),
    ("rec_6", "Seafood Saffron Risotto (รีซอตโต้ซีฟู้ด)", "Main Course", 360.0, 30.0, 55, [("ing_8", 150, "g"), ("ing_3", 100, "g"), ("ing_6", 50, "ml"), ("ing_7", 30, "g")]),
    ("rec_7", "Kurobuta Pork Chop with Rosemary (สเต๊กพอร์คชอปคุโรบูตะ)", "Main Course", 390.0, 30.0, 360, [("ing_10", 250, "g"), ("ing_14", 25, "g"), ("ing_16", 15, "g"), ("ing_17", 50, "g")]),
    ("rec_8", "Wagyu Basil Rice with Cured Yolk (ข้าวผัดกะเพราเนื้อวากิวไข่ดอง)", "Main Course", 220.0, 32.0, 540, [("ing_2", 60, "g"), ("ing_3", 180, "g"), ("ing_13", 1, "pcs"), ("ing_19", 25, "g"), ("ing_4", 15, "ml")]),
    ("rec_9", "Spaghetti Aglio Olio Tiger Prawn (สปาเก็ตตี้พริกแห้งกุ้งลายเสือ)", "Pasta", 260.0, 32.0, 460, [("ing_20", 110, "g"), ("ing_8", 120, "g"), ("ing_4", 25, "ml"), ("ing_16", 15, "g")]),
    ("rec_10", "Truffle Champignon Cream Soup (ซุปเห็ดแชมปิญองทรัฟเฟิล)", "Appetizer", 220.0, 28.0, 90, [("ing_18", 120, "g"), ("ing_5", 10, "g"), ("ing_6", 80, "ml"), ("ing_14", 15, "g")]),
    ("rec_11", "Smoked Salmon Garden Salad (สลัดแซลมอนรมควันฮันนี่มัสตาร์ด)", "Appetizer", 240.0, 30.0, 65, [("ing_1", 90, "g"), ("ing_17", 140, "g"), ("ing_4", 20, "ml")]),
    ("rec_12", "Iced Ceremonial Uji Matcha Latte (มัทฉะลาเต้พรีเมียมเย็น)", "Beverage", 155.0, 25.0, 580, [("ing_21", 6, "g"), ("ing_15", 180, "ml")]),
    ("rec_13", "Sparkling Yuzu Cold Brew Espresso (ยูซุเอสเพรสโซ่สปาร์คกลิ้ง)", "Beverage", 165.0, 25.0, 120, [("ing_23", 20, "g"), ("ing_22", 35, "ml")]),
    ("rec_14", "Molten Belgian Dark Chocolate Lava (เค้กช็อกโกแลตลาวาเบลเยียม)", "Dessert", 220.0, 28.0, 140, [("ing_24", 70, "g"), ("ing_14", 35, "g"), ("ing_13", 1, "pcs")]),
    ("rec_15", "Artisan French Butter Croissant (ครัวซองต์เนยฝรั่งเศสสด)", "Bakery", 120.0, 28.0, 460, [("ing_25", 1, "pcs"), ("ing_14", 15, "g")]),
    ("rec_16", "Dirty Espresso with Chilled Fresh Milk (เดอร์ตี้คอฟฟี่นมเย็นจัด)", "Beverage", 145.0, 24.0, 530, [("ing_23", 20, "g"), ("ing_15", 120, "ml"), ("ing_6", 30, "ml")]),
    ("rec_17", "Truffle Parmesan French Fries (เฟรนช์ฟรายส์ทรัฟเฟิลพาร์เมซาน)", "Appetizer", 165.0, 28.0, 610, [("ing_28", 180, "g"), ("ing_29", 10, "ml"), ("ing_7", 20, "g")]),
    ("rec_18", "Passion Fruit Yuzu Cold Brew (โคลด์บรูว์ยูซุเสาวรส)", "Beverage", 175.0, 24.0, 125, [("ing_23", 20, "g"), ("ing_27", 30, "ml"), ("ing_22", 20, "ml")]),
    ("rec_19", "Smoked Salmon & Avocado Toast (โทสต์แซลมอนรมควันอะโวคาโด)", "Main Course", 290.0, 30.0, 340, [("ing_1", 80, "g"), ("ing_26", 70, "g"), ("ing_13", 1, "pcs"), ("ing_4", 15, "ml")]),
    ("rec_20", "Pan-Seared Hokkaido Scallops with Truffle Cream (สเต๊กหอยเชลล์ฮอกไกโดซอสครีมทรัฟเฟิล)", "Main Course", 650.0, 28.0, 280, [("ing_30", 160, "g"), ("ing_6", 80, "ml"), ("ing_5", 15, "g"), ("ing_4", 15, "ml")]),
    ("rec_21", "Squid Ink Pasta with Tiger Prawns (สปาเก็ตตี้หมึกดำผัดกุ้งลายเสือ)", "Main Course", 390.0, 32.0, 420, [("ing_31", 120, "g"), ("ing_8", 120, "g"), ("ing_4", 20, "ml"), ("ing_19", 10, "g")]),
    ("rec_22", "Burrata Cheese Garden Salad (สลัดชีสบูร์ราตาสดมะเขือเทศเชอร์รี่)", "Appetizer", 340.0, 30.0, 190, [("ing_33", 1, "pcs"), ("ing_17", 100, "g"), ("ing_4", 20, "ml")]),
    ("rec_23", "Seared French Foie Gras on Toast (ฟัวกราส์ย่างกระทะเสิร์ฟพร้อมซอสผลไม้)", "Appetizer", 790.0, 28.0, 110, [("ing_32", 80, "g"), ("ing_14", 15, "g")]),
    ("rec_24", "Craft Japanese Yuzu Tonic Cooler (ยูซุโทนิกโซดาเย็นคราฟต์)", "Beverage", 135.0, 22.0, 620, [("ing_35", 1, "can"), ("ing_22", 20, "ml")]),
    ("rec_25", "Warm Apple Cinnamon Croissant Tart (ทาร์ตครัวซองต์เนยสดแอปเปิ้ลซินนามอน)", "Dessert", 185.0, 25.0, 310, [("ing_25", 1, "pcs"), ("ing_34", 80, "g"), ("ing_14", 15, "g")]),
    ("rec_26", "Steamed Atlantic Black Mussels in White Wine (หอยแมลงภู่ดำแอตแลนติกอบไวน์ขาว)", "Appetizer", 420.0, 30.0, 240, [("ing_36", 250, "g"), ("ing_37", 50, "ml"), ("ing_14", 20, "g"), ("ing_16", 15, "g")]),
    ("rec_27", "Miyazaki Wagyu A5 Striploin Steak (สเต๊กเนื้อวากิวมิยาซากิ A5 ย่างเตาถ่าน)", "Main Course", 1850.0, 38.0, 95, [("ing_38", 200, "g"), ("ing_14", 20, "g"), ("ing_4", 15, "ml")]),
    ("rec_28", "Classic Venetian Tiramisu (ทีรามิสุสไตล์เวนิสดั้งเดิม)", "Dessert", 220.0, 26.0, 380, [("ing_40", 1, "pack"), ("ing_6", 60, "ml"), ("ing_23", 15, "g"), ("ing_24", 20, "g")]),
    ("rec_29", "Matcha Espuma Cloud Latte (มัทฉะเอสพูม่าคลาวด์ลาเต้เย็น)", "Beverage", 165.0, 24.0, 490, [("ing_21", 10, "g"), ("ing_39", 40, "ml"), ("ing_15", 120, "ml")]),
    ("rec_30", "Crispy Bacon & Truffle Carbonara (สปาเก็ตตี้คาโบนาร่าเบคอนกรอบทรัฟเฟิล)", "Main Course", 320.0, 28.0, 520, [("ing_20", 120, "g"), ("ing_12", 60, "g"), ("ing_13", 2, "pcs"), ("ing_7", 30, "g"), ("ing_29", 15, "ml")]),
]


def seed_database_if_empty(db: Session) -> None:
    if db.query(Ingredient).count() > 0:
        return

    now = datetime.now(timezone.utc)

    # 1. Insert 40 Ingredients
    for (
        ing_id,
        name,
        category,
        price,
        qty,
        unit,
        yield_pct,
        stock,
        min_alert,
        supplier,
    ) in SEED_INGREDIENTS:
        cost_per_base = UnitConverter.compute_cost_per_base_unit(price, qty, unit)
        db.add(
            Ingredient(
                id=ing_id,
                name=name,
                category=category,
                purchase_price=price,
                purchase_quantity=qty,
                purchase_unit=unit,
                cost_per_base_unit=cost_per_base,
                yield_percent=yield_pct,
                current_stock=stock,
                min_stock_alert=min_alert,
                supplier=supplier,
            )
        )
    db.flush()

    # 2. Insert 30 Recipes + RecipeIngredients + SalesLogs
    for (
        rec_id,
        name,
        category,
        selling_price,
        target_pct,
        units_sold,
        items,
    ) in SEED_RECIPES:
        db.add(
            Recipe(
                id=rec_id,
                name=name,
                category=category,
                selling_price=selling_price,
                target_cost_percent=target_pct,
                units_sold_monthly=units_sold,
            )
        )
        db.flush()
        for ing_id, qty_used, unit_used in items:
            db.add(
                RecipeIngredient(
                    recipe_id=rec_id,
                    ingredient_id=ing_id,
                    quantity_used=qty_used,
                    unit=unit_used,
                )
            )
        db.add(SalesLog(recipe_id=rec_id, quantity_sold=units_sold, period=now))

    # 3. Insert 3 Sample Completed Orders for Sales History & Initial Persisted KDS Queue
    sample_orders = [
        (
            "ORD-7801",
            "โต๊ะ 04",
            "ทานที่ร้าน (Dine-In)",
            "COOKING",
            now - timedelta(minutes=6),
            [
                ("rec_1", "Pan-Seared Norwegian Salmon (สเต๊กแซลมอนย่าง)", 2, 490.0, 151.14, "สุก Medium-Well"),
                ("rec_2", "Truffle Cream Fettuccine (เฟตตูชินีครีมทรัฟเฟิล)", 1, 380.0, 88.83, "เพิ่มพริกไทยดำ"),
            ],
        ),
        (
            "ORD-7802",
            "โต๊ะ 08",
            "ทานที่ร้าน (Dine-In)",
            "COOKING",
            now - timedelta(minutes=14),
            [
                ("rec_3", "Wagyu Ribeye MB4/5 Steak (สเต๊กวากิวริบอาย)", 1, 1450.0, 389.18, "ความสุก Medium-Rare"),
                ("rec_12", "Iced Ceremonial Uji Matcha Latte (มัทฉะลาเต้พรีเมียมเย็น)", 2, 155.0, 59.82, ""),
            ],
        ),
        (
            "ORD-7803",
            "รับกลับบ้าน (Takeaway)",
            "กลับบ้าน (Takeaway)",
            "READY",
            now - timedelta(minutes=2),
            [
                ("rec_4", "Tiger Prawn Garlic Butter (กุ้งลายเสือผัดเนยกระเทียม)", 2, 280.0, 131.4, ""),
                ("rec_5", "Creamy Spinach Gratin (ผักโขมอบชีส)", 1, 190.0, 86.32, "แยกซอส"),
            ],
        ),
    ]

    for ord_num, table, ord_type, kds_status, created_at, o_items in sample_orders:
        total_amt = sum(q * p for _, _, q, p, _, _ in o_items)
        total_cost = sum(q * c for _, _, q, _, c, _ in o_items)
        order = Order(
            order_number=ord_num,
            table_number=table,
            order_type=ord_type,
            total_amount=round(total_amt, 2),
            total_cost=round(total_cost, 2),
            status="COMPLETED",
            kds_status=kds_status,
            created_at=created_at,
        )
        db.add(order)
        db.flush()
        for rid, rname, qty, ppu, cpu, note in o_items:
            db.add(
                OrderItem(
                    order_id=order.id,
                    recipe_id=rid,
                    recipe_name=rname,
                    quantity=qty,
                    price_per_unit=ppu,
                    cost_per_unit=cpu,
                    note=note,
                    created_at=created_at,
                )
            )

    db.commit()
    seed_stock_movements_if_empty(db)


def seed_stock_movements_if_empty(db: Session) -> None:
    if db.query(StockMovement).count() > 0:
        return
    if db.query(Ingredient).count() == 0:
        return

    now = datetime.now(timezone.utc)
    ing_map = {
        i.id: i
        for i in db.query(Ingredient)
        .filter(Ingredient.id.in_(["ing_1", "ing_2", "ing_8", "ing_9", "ing_32"]))
        .all()
    }

    samples = [
        ("ing_1", "RESTOCK", Decimal("20.00"), Decimal("60.00"), Decimal("80.00"), "PO-2026-081", "Manager", "รับเข้าปลาแซลมอนสดรอบเช้า (Ocean Fresh Co.)", now - timedelta(hours=3)),
        ("ing_9", "WASTE", Decimal("-0.50"), Decimal("35.50"), Decimal("35.00"), "WASTE-AM01", "Manager", "ตัดชำรุดผักโขมใบช้ำจากการตรวจคุณภาพก่อนเปิดร้าน", now - timedelta(hours=2)),
        ("ing_1", "ORDER_DEDUCT", Decimal("-0.36"), Decimal("80.36"), Decimal("80.00"), "#ORD-7801", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM (โต๊ะ 04)", now - timedelta(minutes=35)),
        ("ing_2", "ORDER_DEDUCT", Decimal("-0.25"), Decimal("50.25"), Decimal("50.00"), "#ORD-7802", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM (โต๊ะ 08)", now - timedelta(minutes=22)),
        ("ing_8", "ORDER_DEDUCT", Decimal("-0.40"), Decimal("60.40"), Decimal("60.00"), "#ORD-7803", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM (รับกลับบ้าน)", now - timedelta(minutes=10)),
    ]

    for ing_id, m_type, qty, before, after, ref, actor, note, ts in samples:
        ing = ing_map.get(ing_id)
        if not ing:
            continue
        db.add(
            StockMovement(
                ingredient_id=ing.id,
                ingredient_name=ing.name,
                movement_type=m_type,
                quantity_change=qty,
                unit=ing.purchase_unit,
                balance_before=before,
                balance_after=after,
                reference_code=ref,
                actor_role=actor,
                note=note,
                created_at=ts,
            )
        )
    db.commit()
