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

# Base 40 Ingredients (includes demo low-stock items ing_25, ing_32, ing_33)
# Tuple: (id, name, category, price, qty, unit, yield_pct, stock, min_alert, supplier, shelf_life_days)
SEED_INGREDIENTS_BASE = [
    ("ing_1", "Norwegian Salmon Fillet (ปลาแซลมอน)", "Seafood", 650.0, 1.0, "kg", 92.0, 80.0, 10.0, "Ocean Fresh Co.", 4),
    ("ing_2", "Australian Wagyu Ribeye MB4/5 (เนื้อวากิว)", "Meat", 1450.0, 1.0, "kg", 95.0, 50.0, 8.0, "Prime Butcher Supply", 5),
    ("ing_3", "Jasmine Rice 105 (ข้าวหอมมะลิ)", "Dry Goods", 42.0, 1.0, "kg", 100.0, 150.0, 20.0, "Thai Rice Mill Ltd.", 180),
    ("ing_4", "Extra Virgin Olive Oil (น้ำมันมะกอก)", "Oil & Condiments", 380.0, 1.0, "L", 100.0, 80.0, 10.0, "Euro Imports Co.", 180),
    ("ing_5", "Italian Black Truffle Paste (เห็ดทรัฟเฟิลดำ)", "Specialty", 1200.0, 500.0, "g", 100.0, 5000.0, 500.0, "Gourmet Deli Supply", 90),
    ("ing_6", "Fresh Heavy Cream 35% (วิปปิ้งครีมสด)", "Dairy", 185.0, 1.0, "L", 100.0, 250.0, 20.0, "Dairy Farm Thailand", 7),
    ("ing_7", "Parmigiano Reggiano 24M (พาร์มีซานชีส)", "Dairy", 980.0, 1.0, "kg", 96.0, 45.0, 6.0, "Euro Imports Co.", 45),
    ("ing_8", "Fresh Tiger Prawns (กุ้งลายเสือ)", "Seafood", 450.0, 1.0, "kg", 75.0, 60.0, 10.0, "Ocean Fresh Co.", 3),
    ("ing_9", "Organic Baby Spinach (ผักโขม)", "Produce", 180.0, 1.0, "kg", 88.0, 35.0, 6.0, "Green Valley Organic", 4),
    ("ing_10", "Kurobuta Pork Chop (พอร์คชอปคุโรบูตะ)", "Meat", 360.0, 1.0, "kg", 92.0, 60.0, 10.0, "Prime Butcher Supply", 4),
    ("ing_11", "S-Pure Chicken Breast (อกไก่ออร์แกนิก)", "Meat", 135.0, 1.0, "kg", 95.0, 60.0, 10.0, "Betagro Fresh", 4),
    ("ing_12", "Smoked Streaky Bacon (เบคอนรมควันไม้แอปเปิ้ล)", "Meat", 290.0, 1.0, "kg", 98.0, 18.0, 5.0, "Artisan Smokehouse", 14),
    ("ing_13", "Organic Hen Eggs No.1 (ไข่ไก่ออร์แกนิกคัดพิเศษ)", "Dairy", 165.0, 30.0, "pcs", 100.0, 540.0, 150.0, "Happy Hen Farm", 14),
    ("ing_14", "Pure Anchor Butter Unsalted (เนยสดแท้ชนิดจืด)", "Dairy", 260.0, 1.0, "kg", 100.0, 22.0, 5.0, "Fonterra Foodservices", 30),
    ("ing_15", "Meiji Pasteurized Fresh Milk (นมสดพาสเจอร์ไรส์)", "Dairy", 98.0, 2.0, "L", 100.0, 300.0, 25.0, "CP-Meiji Supply", 7),
    ("ing_16", "Fresh Garlic & French Rosemary (กระเทียมและโรสแมรี่สด)", "Produce", 120.0, 1.0, "kg", 88.0, 25.0, 4.0, "Royal Project Foundation", 10),
    ("ing_17", "Hydroponic Salad Greens & Tomatoes (ผักสลัดรวมและมะเขือเทศเชอร์รี่)", "Produce", 160.0, 1.0, "kg", 90.0, 30.0, 5.0, "Green Valley Organic", 4),
    ("ing_18", "Fresh Champignon Mushrooms (เห็ดแชมปิญองสด)", "Produce", 190.0, 1.0, "kg", 92.0, 28.0, 5.0, "Royal Project Foundation", 5),
    ("ing_19", "Wild Holy Basil & Bird Eye Chili (ใบกะเพราป่าและพริกขี้หนู)", "Produce", 95.0, 1.0, "kg", 85.0, 20.0, 4.0, "Thai Fresh Market", 5),
    ("ing_20", "Italian Bronze-Cut Spaghetti No.12 (เส้นสปาเก็ตตี้อิตาเลียน)", "Dry Goods", 140.0, 1.0, "kg", 100.0, 60.0, 10.0, "Euro Imports Co.", 180),
    ("ing_21", "Ceremonial Uji Matcha Powder (ผงมัทฉะอุจิแท้เกรดพิธีการ)", "Specialty", 850.0, 100.0, "g", 100.0, 2000.0, 250.0, "Kyoto Tea Imports", 120),
    ("ing_22", "100% Japanese Yuzu Purée (น้ำส้มยูซุคั้นสดแท้)", "Specialty", 690.0, 1.0, "L", 100.0, 35.0, 5.0, "Tokyo Gourmet Direct", 30),
    ("ing_23", "Single Origin Arabica Beans (เมล็ดกาแฟอาราบิก้าคั่วพิเศษ)", "Specialty", 780.0, 1.0, "kg", 100.0, 45.0, 8.0, "Chiang Mai Artisan Roasters", 60),
    ("ing_24", "Belgian Dark Chocolate 70.5% Callets (ดาร์กช็อกโกแลตเบลเยียม)", "Specialty", 520.0, 1.0, "kg", 100.0, 40.0, 6.0, "Callebaut Thailand", 120),
    ("ing_25", "Golden French Butter Croissant Dough (แป้งครัวซองต์เนยสดฝรั่งเศส)", "Bakery", 35.0, 1.0, "pcs", 100.0, 3.0, 15.0, "Bridor Gourmet France", 30),  # Demo Low Stock: 3 pcs
    ("ing_26", "Avocado Hass Grade A (อะโวคาโดแฮสส์คัดสด)", "Produce", 240.0, 1.0, "kg", 70.0, 80.0, 10.0, "New Zealand Fresh Produce", 5),
    ("ing_27", "Organic Passion Fruit Purée (เสาวรสสดแท้ 100%)", "Specialty", 280.0, 1.0, "L", 100.0, 60.0, 8.0, "Royal Project Foundation", 30),
    ("ing_28", "French Crispy Potato Fries (มันฝรั่งเส้นสไตล์ฝรั่งเศส)", "Dry Goods", 95.0, 1.0, "kg", 95.0, 120.0, 15.0, "McCain Foods", 90),
    ("ing_29", "White Truffle Olive Oil (น้ำมันเห็ดทรัฟเฟิลขาวเข้มข้น)", "Specialty", 890.0, 1.0, "L", 100.0, 50.0, 6.0, "Urbani Tartufi Italy", 120),
    ("ing_30", "Hokkaido Scallops Sashimi Grade (หอยเชลล์ฮอกไกโดเกรดซาชิมิ)", "Seafood", 1200.0, 1.0, "kg", 95.0, 50.0, 8.0, "Hokkaido Seafood Direct", 3),
    ("ing_31", "Italian Squid Ink Spaghetti (เส้นสปาเก็ตตี้หมึกดำอิตาเลียน)", "Dry Goods", 190.0, 1.0, "kg", 100.0, 60.0, 10.0, "De Cecco Italy", 180),
    ("ing_32", "French Foie Gras Rougié (ตับห่านฟัวกราส์ฝรั่งเศส)", "Meat", 2400.0, 1.0, "kg", 90.0, 0.1, 5.0, "Rougié Gourmet France", 4),  # Demo Critical Low Stock: 100g (1 dish only!)
    ("ing_33", "Artisan Burrata Cheese (ชีสบูร์ราตาอิตาเลียนสด)", "Dairy", 160.0, 1.0, "pcs", 100.0, 2.0, 10.0, "Caseificio Italiano", 4),  # Demo Critical Low Stock: 2 pcs
    ("ing_34", "Fuji Apple & Cinnamon Compote (แอปเปิ้ลฟูจิและซินนามอน)", "Specialty", 220.0, 1.0, "kg", 100.0, 60.0, 8.0, "Aomori Apple Supply", 21),
    ("ing_35", "Craft Japanese Yuzu Soda & Tonic (คราฟต์ยูซุโซดาโทนิก)", "Beverage", 45.0, 1.0, "can", 100.0, 250.0, 30.0, "Kochi Citrus Direct", 180),
    ("ing_36", "Fresh Atlantic Black Mussels (หอยแมลงภู่ดำแอตแลนติกสด)", "Seafood", 350.0, 1.0, "kg", 80.0, 40.0, 8.0, "Ocean Fresh Co.", 2),
    ("ing_37", "White Wine Pinot Grigio for Cooking (ไวน์ขาวสำหรับปรุงอาหาร)", "Oil & Condiments", 280.0, 1.0, "L", 100.0, 35.0, 5.0, "Euro Imports Co.", 90),
    ("ing_38", "Japanese A5 Miyazaki Wagyu Striploin (เนื้อวากิวมิยาซากิ A5 คัดพิเศษ)", "Meat", 3200.0, 1.0, "kg", 98.0, 20.0, 5.0, "Miyazaki Wagyu Guild Japan", 5),
    ("ing_39", "Matcha Green Tea Espuma & Whipped Cream (เอสพูม่าชาเขียวมัทฉะเข้มข้น)", "Dairy", 260.0, 1.0, "L", 100.0, 35.0, 5.0, "Uji Tea Master Farm", 3),
    ("ing_40", "Italian Ladyfingers Savoiardi (บิสกิตเลดี้ฟิงเกอร์แท้)", "Bakery", 85.0, 1.0, "pack", 100.0, 80.0, 15.0, "Vicenzi Bakery Italy", 90),
]

# Expansion Batch v2: 10 New Signature Gourmet Ingredients (ing_41 .. ing_50)
SEED_INGREDIENTS_V2 = [
    ("ing_41", "Hokkaido Uni Bafun (ไข่หอยเม่นฮอกไกโดเกรดพรีเมียม)", "Seafood", 2800.0, 250.0, "g", 98.0, 400.0, 150.0, "Hokkaido Seafood Direct", 3),
    ("ing_42", "Bluefin Tuna Akami Sashimi Grade (ทูน่าบลูฟินอากามิ)", "Seafood", 1650.0, 1.0, "kg", 92.0, 25.0, 6.0, "Toyosu Market Direct", 3),
    ("ing_43", "French Duck Breast Magret (อกเป็ดฝรั่งเศสมากเรต์)", "Meat", 680.0, 1.0, "kg", 90.0, 32.0, 8.0, "Rougié Gourmet France", 5),
    ("ing_44", "Japanese Mentaiko Spicy Cod Roe (ไข่ปลาเมนไทโกะฮากาตะ)", "Seafood", 1150.0, 1.0, "kg", 96.0, 14.0, 4.0, "Fukuoka Gourmet Import", 7),
    ("ing_45", "Italian Mascarpone Cheese (มาสคาร์โปเนชีสอิตาเลียน)", "Dairy", 460.0, 1.0, "kg", 100.0, 22.0, 5.0, "Caseificio Italiano", 7),
    ("ing_46", "Sicilian Roasted Pistachio Paste (พาสต้าพิสตาชิโอซิซิลีแท้)", "Specialty", 1480.0, 1.0, "kg", 100.0, 12.0, 3.0, "Bronte Nut Imports", 90),
    ("ing_47", "Fresh Nam Dok Mai Mango (มะม่วงน้ำดอกไม้สุกคัดเกรด)", "Produce", 110.0, 1.0, "kg", 72.0, 45.0, 10.0, "Royal Project Foundation", 5),
    ("ing_48", "Japanese Yuzu Ponzu & Truffle Soy Glaze (ซอสพอนสึยูซุโชยุทรัฟเฟิล)", "Oil & Condiments", 420.0, 1.0, "L", 100.0, 28.0, 6.0, "Tokyo Gourmet Direct", 90),
    ("ing_49", "Artisan Butter Brioche Bun (ขนมปังบริยอชเนยสดโฮมเมด)", "Bakery", 28.0, 1.0, "pcs", 100.0, 95.0, 20.0, "Bridor Gourmet France", 4),
    ("ing_50", "Cold-Pressed Strawberry & Rose Purée (เพียวเร่สตรอว์เบอร์รีและกุหลาบ)", "Beverage", 340.0, 1.0, "L", 100.0, 38.0, 8.0, "Chiang Mai Berry Farm", 30),
]

# Expansion Batch v3: 15 New Premium & Fusion Ingredients (ing_51 .. ing_65)
SEED_INGREDIENTS_V3 = [
    ("ing_51", "Canadian Lobster Tail (หางล็อบสเตอร์แคนาดาสด)", "Seafood", 1850.0, 1.0, "kg", 72.0, 4.5, 2.0, "Ocean Fresh Co.", 3),
    ("ing_52", "Japanese Hamachi Fillet (ปลาฮามาจิญี่ปุ่นเกรดซาชิมิ)", "Seafood", 1250.0, 1.0, "kg", 88.0, 7.2, 3.0, "Toyosu Market Direct", 3),
    ("ing_53", "New Zealand Lamb Rack Frenched (ซี่โครงแกะนิวซีแลนด์)", "Meat", 1180.0, 1.0, "kg", 85.0, 6.5, 2.5, "Prime Butcher Supply", 5),
    ("ing_54", "Iberico Pork Secreto (หมูไอเบอริโกสเปนส่วนเซเครโต)", "Meat", 980.0, 1.0, "kg", 92.0, 9.0, 3.5, "Artisan Smokehouse", 5),
    ("ing_55", "Italian Carnaroli Risotto Rice (ข้าวรีซอตโต้คาร์นาโรลีอิตาเลียน)", "Dry Goods", 195.0, 1.0, "kg", 100.0, 55.0, 10.0, "Euro Imports Co.", 180),
    ("ing_56", "Spanish Saffron Threads Grade A (หญ้าฝรั่นสเปนเกรดพรีเมียม)", "Specialty", 2400.0, 20.0, "g", 100.0, 180.0, 30.0, "Gourmet Deli Supply", 180),
    ("ing_57", "Fresh Green Asparagus Tips (หน่อไม้ฝรั่งอ่อนคัดเกรด)", "Produce", 210.0, 1.0, "kg", 80.0, 10.5, 4.0, "Royal Project Foundation", 5),
    ("ing_58", "Italian Aged Balsamic Glaze Modena (ซอสบัลซามิกโมเดนาบ่มพิเศษ)", "Oil & Condiments", 460.0, 1.0, "L", 100.0, 24.0, 5.0, "Euro Imports Co.", 180),
    ("ing_59", "French Goat Cheese Chèvre (ชีสนมแพะฝรั่งเศส)", "Dairy", 720.0, 1.0, "kg", 96.0, 9.0, 2.5, "Caseificio Italiano", 10),
    ("ing_60", "Madagascar Vanilla Bean Paste (วานิลลาบีนเพสต์มาดากัสการ์)", "Specialty", 1350.0, 500.0, "g", 100.0, 2500.0, 400.0, "Gourmet Deli Supply", 120),
    ("ing_61", "Artisan Sourdough Country Loaf Slice (ขนมปังซาวโดวจ์อาร์ติซาน)", "Bakery", 22.0, 1.0, "pcs", 100.0, 45.0, 18.0, "Bridor Gourmet France", 4),
    ("ing_62", "Roasted Hojicha Tea Powder Kyoto (ผงโฮจิฉะคั่วเข้มเกียวโต)", "Specialty", 640.0, 100.0, "g", 100.0, 1800.0, 250.0, "Kyoto Tea Imports", 120),
    ("ing_63", "Fresh Blueberries & Raspberries Mix (บลูเบอร์รีและราสป์เบอร์รีสด)", "Produce", 540.0, 1.0, "kg", 95.0, 4.5, 2.0, "Chiang Mai Berry Farm", 4),
    ("ing_64", "Lychee & Elderflower Craft Syrup (ไซรัปลิ้นจี่และเอลเดอร์ฟลาวเวอร์)", "Beverage", 390.0, 1.0, "L", 100.0, 32.0, 6.0, "Chiang Mai Berry Farm", 90),
    ("ing_65", "Japanese Miso & Sesame Dressing Base (ซอสมิโซะงาคั่วญี่ปุ่น)", "Oil & Condiments", 310.0, 1.0, "L", 100.0, 28.0, 6.0, "Tokyo Gourmet Direct", 60),
]

SEED_INGREDIENTS = SEED_INGREDIENTS_BASE + SEED_INGREDIENTS_V2 + SEED_INGREDIENTS_V3
SEED_SHELF_LIFE_MAP: dict[str, int] = {item[0]: item[10] for item in SEED_INGREDIENTS}

# Base 30 Recipes
SEED_RECIPES_BASE = [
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

# Expansion Batch v2: 10 New Signature Fusion Menus (rec_31 .. rec_40)
SEED_RECIPES_V2 = [
    ("rec_31", "Uni & Hokkaido Scallop Cold Capellini (คาเปลลินีเย็นไข่หอยเม่นและหอยเชลล์ฮอกไกโด)", "Pasta", 1190.0, 30.0, 145, [("ing_41", 20, "g"), ("ing_30", 60, "g"), ("ing_20", 90, "g"), ("ing_48", 20, "ml"), ("ing_29", 8, "ml")]),
    ("rec_32", "Crispy Skin Duck Breast with Yuzu Glaze (อกเป็ดฝรั่งเศสหนังกรอบซอสส้มยูซุ)", "Main Course", 620.0, 30.0, 260, [("ing_43", 200, "g"), ("ing_22", 25, "ml"), ("ing_14", 20, "g"), ("ing_9", 60, "g")]),
    ("rec_33", "Creamy Mentaiko & Tiger Prawn Spaghetti (สปาเก็ตตี้ครีมไข่ปลาเมนไทโกะกุ้งลายเสือ)", "Pasta", 420.0, 32.0, 485, [("ing_20", 110, "g"), ("ing_44", 35, "g"), ("ing_8", 100, "g"), ("ing_6", 80, "ml"), ("ing_14", 15, "g")]),
    ("rec_34", "Wagyu A5 Brioche Katsu Sando (แซนด์วิชเนื้อวากิว A5 บริยอชซอสทรัฟเฟิล)", "Main Course", 1090.0, 34.0, 115, [("ing_38", 110, "g"), ("ing_49", 1, "pcs"), ("ing_5", 10, "g"), ("ing_14", 15, "g")]),
    ("rec_35", "Bluefin Tuna Tataki with Truffle Ponzu (ทูน่าบลูฟินทาทากิซอสพอนสึทรัฟเฟิล)", "Appetizer", 690.0, 32.0, 175, [("ing_42", 110, "g"), ("ing_48", 25, "ml"), ("ing_26", 50, "g"), ("ing_17", 40, "g")]),
    ("rec_36", "Mentaiko Truffle Crispy Fries (เฟรนช์ฟรายส์ซอสเมนไทโกะทรัฟเฟิล)", "Appetizer", 245.0, 30.0, 540, [("ing_28", 180, "g"), ("ing_44", 25, "g"), ("ing_29", 8, "ml"), ("ing_7", 15, "g")]),
    ("rec_37", "Sicilian Pistachio Mascarpone Tiramisu (ทีรามิสุพิสตาชิโอซิซิลีมาสคาร์โปเน)", "Dessert", 340.0, 30.0, 390, [("ing_45", 70, "g"), ("ing_46", 25, "g"), ("ing_40", 0.5, "pack"), ("ing_6", 40, "ml")]),
    ("rec_38", "Nam Dok Mai Mango Passion Pavlova (พาฟโลวามะม่วงน้ำดอกไม้ซอสเสาวรส)", "Dessert", 240.0, 28.0, 410, [("ing_47", 140, "g"), ("ing_27", 35, "ml"), ("ing_6", 60, "ml"), ("ing_45", 35, "g")]),
    ("rec_39", "Pistachio Cream Brioche French Toast (บริยอชเฟรนช์โทสต์ครีมพิสตาชิโอ)", "Bakery", 295.0, 30.0, 340, [("ing_49", 1, "pcs"), ("ing_46", 20, "g"), ("ing_45", 40, "g"), ("ing_14", 15, "g"), ("ing_13", 1, "pcs")]),
    ("rec_40", "Strawberry Rose Uji Matcha Cloud (มัทฉะสตรอว์เบอร์รีกุหลาบคลาวด์เย็น)", "Beverage", 210.0, 28.0, 590, [("ing_21", 4, "g"), ("ing_50", 35, "ml"), ("ing_15", 140, "ml"), ("ing_39", 20, "ml")]),
]

# Expansion Batch v3: 12 New Chef Signature & Cafe Menus (rec_41 .. rec_52)
SEED_RECIPES_V3 = [
    ("rec_41", "Butter-Poached Lobster Saffron Risotto (รีซอตโต้ล็อบสเตอร์หญ้าฝรั่น)", "Seafood", 1290.0, 32.0, 135, [("ing_51", 120, "g"), ("ing_55", 95, "g"), ("ing_56", 0.15, "g"), ("ing_14", 25, "g"), ("ing_37", 40, "ml"), ("ing_7", 20, "g")]),
    ("rec_42", "Herb-Crusted NZ Lamb Rack with Balsamic Jus (ซี่โครงแกะนิวซีแลนด์ย่างสมุนไพร)", "Steak", 1150.0, 32.0, 165, [("ing_53", 220, "g"), ("ing_57", 75, "g"), ("ing_58", 15, "ml"), ("ing_16", 15, "g"), ("ing_14", 20, "g")]),
    ("rec_43", "Chargrilled Iberico Pork Secreto Miso Glaze (หมูไอเบอริโกย่างซอสมิโซะงาคั่ว)", "Main Course", 790.0, 30.0, 310, [("ing_54", 180, "g"), ("ing_65", 30, "ml"), ("ing_57", 65, "g"), ("ing_4", 15, "ml")]),
    ("rec_44", "Hamachi Crudo with Yuzu Ponzu & Avocado (ฮามาจิครูโดยูซุพอนสึอะโวคาโด)", "Appetizer", 590.0, 30.0, 290, [("ing_52", 100, "g"), ("ing_48", 25, "ml"), ("ing_26", 50, "g"), ("ing_4", 10, "ml")]),
    ("rec_45", "Canadian Lobster Bisque Tagliolini (พาสต้าซอสล็อบสเตอร์บิสก์เข้มข้น)", "Pasta", 780.0, 32.0, 245, [("ing_51", 80, "g"), ("ing_20", 110, "g"), ("ing_6", 70, "ml"), ("ing_37", 30, "ml"), ("ing_14", 15, "g")]),
    ("rec_46", "Warm Goat Cheese, Berry & Balsamic Salad (สลัดชีสนมแพะเบอร์รีสดบัลซามิก)", "Salad", 380.0, 28.0, 220, [("ing_59", 60, "g"), ("ing_63", 45, "g"), ("ing_17", 110, "g"), ("ing_58", 20, "ml"), ("ing_4", 15, "ml")]),
    ("rec_47", "Truffle & Roasted Asparagus Sourdough Tartine (ซาวโดวจ์หน่อไม้ฝรั่งทรัฟเฟิลชีสแพะ)", "Bakery", 340.0, 28.0, 360, [("ing_61", 1, "pcs"), ("ing_59", 45, "g"), ("ing_57", 60, "g"), ("ing_5", 8, "g"), ("ing_4", 10, "ml")]),
    ("rec_48", "Aburi Hamachi & Miso Sesame Donburi (ข้าวหน้าปลาฮามาจิเบิร์นซอสมิโซะงา)", "Main Course", 540.0, 32.0, 410, [("ing_52", 100, "g"), ("ing_3", 180, "g"), ("ing_65", 25, "ml"), ("ing_13", 1, "pcs"), ("ing_26", 30, "g")]),
    ("rec_49", "Madagascar Vanilla Bean Crème Brûlée & Berries (เครมบรูเล่วานิลลาบีนเบอร์รีสด)", "Dessert", 260.0, 26.0, 440, [("ing_6", 120, "ml"), ("ing_60", 5, "g"), ("ing_13", 2, "pcs"), ("ing_63", 35, "g")]),
    ("rec_50", "Kyoto Roasted Hojicha Cream Panna Cotta (พานาคอตต้าโฮจิฉะคั่วเข้มเกียวโต)", "Dessert", 230.0, 26.0, 320, [("ing_62", 5, "g"), ("ing_6", 90, "ml"), ("ing_15", 60, "ml"), ("ing_60", 2, "g")]),
    ("rec_51", "Iced Kyoto Hojicha Dirty Espresso (โฮจิฉะเดอร์ตี้เอสเพรสโซ่เย็น)", "Beverage", 175.0, 26.0, 550, [("ing_62", 3, "g"), ("ing_23", 18, "g"), ("ing_15", 140, "ml"), ("ing_6", 20, "ml")]),
    ("rec_52", "Sparkling Lychee Elderflower Yuzu Fizz (ลิ้นจี่เอลเดอร์ฟลาวเวอร์ยูซุโซดา)", "Beverage", 155.0, 24.0, 600, [("ing_64", 35, "ml"), ("ing_22", 20, "ml"), ("ing_63", 15, "g")]),
]

SEED_RECIPES = SEED_RECIPES_BASE + SEED_RECIPES_V2 + SEED_RECIPES_V3
_SEED_ING_LOOKUP = {item[0]: item for item in SEED_INGREDIENTS}
_SEED_REC_LOOKUP = {rec[0]: rec for rec in SEED_RECIPES}


def _compute_seed_recipe_unit_cost(rec_id: str) -> float:
    rec = _SEED_REC_LOOKUP[rec_id]
    total = 0.0
    for ing_id, qty_used, unit_used in rec[6]:
        ing = _SEED_ING_LOOKUP[ing_id]
        cost_per_base = UnitConverter.compute_cost_per_base_unit(ing[3], ing[4], ing[5])
        total += UnitConverter.calculate_item_cost(cost_per_base, qty_used, unit_used, ing[6])
    return round(total, 2)


def _build_historical_forecast_orders(now: datetime) -> list[tuple]:
    """
    Generates 28 realistic historical COMPLETED/SERVED POS orders spread across
    the trailing 7 days (days_ago = 6..1 + earlier today) so the Python NumPy
    np.polyfit regression engine has real multi-day daily order series out of the box.
    Includes rising-trend menus (v3 signatures & hero drinks), steady staples, and
    cooling menus so Forecast displays distinct real statistical trends.
    """
    # Each entry: (days_ago, hour_offset, table, order_type, [(recipe_id, qty, note), ...])
    schedule: list[tuple[int, int, str, str, list[tuple[str, int, str]]]] = [
        # Day -6 (6 days ago): baseline + cooling menus slightly busier
        (6, 5, "โต๊ะ 01", "ทานที่ร้าน (Dine-In)", [("rec_1", 1, ""), ("rec_6", 3, ""), ("rec_11", 3, ""), ("rec_18", 3, "")]),
        (6, 4, "โต๊ะ 03", "ทานที่ร้าน (Dine-In)", [("rec_4", 2, ""), ("rec_26", 3, ""), ("rec_8", 2, ""), ("rec_16", 2, "")]),
        (6, 3, "โต๊ะ 05", "ทานที่ร้าน (Dine-In)", [("rec_41", 1, ""), ("rec_43", 1, ""), ("rec_48", 1, ""), ("rec_51", 1, "")]),
        (6, 2, "รับกลับบ้าน (Takeaway)", "กลับบ้าน (Takeaway)", [("rec_12", 1, ""), ("rec_40", 1, ""), ("rec_49", 1, ""), ("rec_52", 1, "")]),
        # Day -5 (5 days ago)
        (5, 5, "โต๊ะ 02", "ทานที่ร้าน (Dine-In)", [("rec_1", 1, ""), ("rec_2", 1, ""), ("rec_6", 3, ""), ("rec_26", 2, "")]),
        (5, 4, "โต๊ะ 06", "ทานที่ร้าน (Dine-In)", [("rec_9", 2, ""), ("rec_11", 2, ""), ("rec_18", 2, ""), ("rec_30", 2, "")]),
        (5, 3, "VIP-01", "ทานที่ร้าน (Dine-In)", [("rec_42", 1, ""), ("rec_44", 1, ""), ("rec_45", 1, ""), ("rec_47", 1, "")]),
        (5, 2, "โต๊ะ 04", "ทานที่ร้าน (Dine-In)", [("rec_17", 1, ""), ("rec_43", 1, ""), ("rec_50", 1, ""), ("rec_51", 2, "")]),
        # Day -4 (4 days ago): mid-week build-up
        (4, 5, "โต๊ะ 01", "ทานที่ร้าน (Dine-In)", [("rec_1", 2, ""), ("rec_3", 1, ""), ("rec_8", 2, ""), ("rec_17", 2, "")]),
        (4, 4, "โต๊ะ 07", "ทานที่ร้าน (Dine-In)", [("rec_4", 2, ""), ("rec_6", 2, ""), ("rec_26", 2, ""), ("rec_11", 2, "")]),
        (4, 3, "โต๊ะ 03", "ทานที่ร้าน (Dine-In)", [("rec_41", 1, ""), ("rec_43", 2, ""), ("rec_48", 2, ""), ("rec_49", 2, "")]),
        (4, 2, "รับกลับบ้าน (Takeaway)", "กลับบ้าน (Takeaway)", [("rec_40", 2, ""), ("rec_46", 1, ""), ("rec_51", 2, ""), ("rec_52", 2, "")]),
        # Day -3 (3 days ago): rising signatures gain momentum
        (3, 5, "โต๊ะ 02", "ทานที่ร้าน (Dine-In)", [("rec_1", 2, ""), ("rec_2", 2, ""), ("rec_10", 2, ""), ("rec_17", 2, "")]),
        (3, 4, "โต๊ะ 08", "ทานที่ร้าน (Dine-In)", [("rec_4", 2, ""), ("rec_9", 2, ""), ("rec_18", 1, ""), ("rec_30", 2, "")]),
        (3, 3, "VIP-01", "ทานที่ร้าน (Dine-In)", [("rec_41", 2, ""), ("rec_42", 2, ""), ("rec_45", 2, ""), ("rec_48", 2, "")]),
        (3, 2, "โต๊ะ 05", "ทานที่ร้าน (Dine-In)", [("rec_43", 2, ""), ("rec_44", 2, ""), ("rec_47", 2, ""), ("rec_52", 3, "")]),
        # Day -2 (2 days ago): strong weekend-like surge
        (2, 5, "โต๊ะ 04", "ทานที่ร้าน (Dine-In)", [("rec_1", 3, ""), ("rec_2", 2, ""), ("rec_17", 3, ""), ("rec_33", 2, "")]),
        (2, 4, "โต๊ะ 06", "ทานที่ร้าน (Dine-In)", [("rec_4", 2, ""), ("rec_8", 2, ""), ("rec_6", 1, ""), ("rec_26", 1, "")]),
        (2, 3, "VIP-01", "ทานที่ร้าน (Dine-In)", [("rec_41", 2, ""), ("rec_42", 2, ""), ("rec_43", 3, ""), ("rec_49", 3, "")]),
        (2, 2, "รับกลับบ้าน (Takeaway)", "กลับบ้าน (Takeaway)", [("rec_40", 3, ""), ("rec_48", 3, ""), ("rec_50", 2, ""), ("rec_51", 3, "")]),
        # Day -1 (yesterday): peak demand for trending dishes
        (1, 5, "โต๊ะ 01", "ทานที่ร้าน (Dine-In)", [("rec_1", 3, ""), ("rec_2", 3, ""), ("rec_17", 3, ""), ("rec_36", 2, "")]),
        (1, 4, "โต๊ะ 03", "ทานที่ร้าน (Dine-In)", [("rec_4", 2, ""), ("rec_9", 2, ""), ("rec_11", 1, ""), ("rec_18", 1, "")]),
        (1, 3, "โต๊ะ 07", "ทานที่ร้าน (Dine-In)", [("rec_41", 3, ""), ("rec_43", 3, ""), ("rec_45", 2, ""), ("rec_48", 3, "")]),
        (1, 2, "โต๊ะ 05", "ทานที่ร้าน (Dine-In)", [("rec_42", 2, ""), ("rec_44", 3, ""), ("rec_47", 3, ""), ("rec_52", 4, "")]),
        # Day -1 late evening: café desserts & drinks
        (1, 1, "โต๊ะ 02", "ทานที่ร้าน (Dine-In)", [("rec_40", 3, ""), ("rec_46", 2, ""), ("rec_49", 3, ""), ("rec_51", 4, "")]),
        # Earlier today (morning/lunch service -> completes 7/7 days of series)
        (0, 4, "โต๊ะ 01", "ทานที่ร้าน (Dine-In)", [("rec_1", 2, ""), ("rec_17", 3, ""), ("rec_43", 2, ""), ("rec_48", 3, "")]),
        (0, 3, "โต๊ะ 04", "ทานที่ร้าน (Dine-In)", [("rec_41", 2, ""), ("rec_45", 2, ""), ("rec_49", 2, ""), ("rec_51", 3, "")]),
        (0, 2, "รับกลับบ้าน (Takeaway)", "กลับบ้าน (Takeaway)", [("rec_40", 2, ""), ("rec_50", 2, ""), ("rec_52", 3, "")]),
    ]

    result: list[tuple] = []
    for idx, (days_ago, hours_ago, table, ord_type, lines) in enumerate(schedule, start=1):
        ts = now - timedelta(days=days_ago, hours=hours_ago)
        o_items = []
        for rec_id, qty, note in lines:
            rec = _SEED_REC_LOOKUP[rec_id]
            o_items.append(
                (
                    rec_id,
                    rec[1],
                    qty,
                    float(rec[3]),
                    _compute_seed_recipe_unit_cost(rec_id),
                    note,
                )
            )
        result.append((f"ORD-HIST-{idx:02d}", table, ord_type, "SERVED", ts, o_items))
    return result


def _insert_ingredients(db: Session, items: list[tuple]) -> None:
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
        shelf_life_days,
    ) in items:
        cost_per_base = UnitConverter.compute_cost_per_base_unit(price, qty, unit)
        db.add(
            Ingredient(
                id=ing_id,
                name=name,
                category=category,
                purchase_price=Decimal(str(price)),
                purchase_quantity=Decimal(str(qty)),
                purchase_unit=unit,
                cost_per_base_unit=Decimal(str(cost_per_base)),
                yield_percent=Decimal(str(yield_pct)),
                current_stock=Decimal(str(stock)),
                min_stock_alert=Decimal(str(min_alert)),
                shelf_life_days=int(shelf_life_days),
                supplier=supplier,
            )
        )
    db.flush()


def _insert_recipes(db: Session, recipes: list[tuple], now: datetime) -> None:
    for (
        rec_id,
        name,
        category,
        selling_price,
        target_pct,
        units_sold,
        items,
    ) in recipes:
        db.add(
            Recipe(
                id=rec_id,
                name=name,
                category=category,
                selling_price=Decimal(str(selling_price)),
                target_cost_percent=Decimal(str(target_pct)),
                units_sold_monthly=units_sold,
            )
        )
        db.flush()
        for ing_id, qty_used, unit_used in items:
            db.add(
                RecipeIngredient(
                    recipe_id=rec_id,
                    ingredient_id=ing_id,
                    quantity_used=Decimal(str(qty_used)),
                    unit=unit_used,
                )
            )
        db.add(SalesLog(recipe_id=rec_id, quantity_sold=units_sold, period=now))


def _insert_orders(db: Session, sample_orders: list[tuple]) -> None:
    for ord_num, table, ord_type, kds_status, created_at, o_items in sample_orders:
        total_amt = sum(q * p for _, _, q, p, _, _ in o_items)
        total_cost = sum(q * c for _, _, q, _, c, _ in o_items)
        order = Order(
            order_number=ord_num,
            table_number=table,
            order_type=ord_type,
            total_amount=Decimal(str(round(total_amt, 2))),
            total_cost=Decimal(str(round(total_cost, 2))),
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
                    price_per_unit=Decimal(str(ppu)),
                    cost_per_unit=Decimal(str(cpu)),
                    note=note,
                    created_at=created_at,
                )
            )


def _build_v2_sample_orders(now: datetime) -> list[tuple]:
    return [
        (
            "ORD-7804",
            "โต๊ะ 02",
            "ทานที่ร้าน (Dine-In)",
            "SERVED",
            now - timedelta(minutes=85),
            [
                ("rec_31", "Uni & Hokkaido Scallop Cold Capellini (คาเปลลินีเย็นไข่หอยเม่นและหอยเชลล์ฮอกไกโด)", 1, 1190.0, 332.48, "เสิร์ฟเย็นจัด"),
                ("rec_32", "Crispy Skin Duck Breast with Yuzu Glaze (อกเป็ดฝรั่งเศสหนังกรอบซอสส้มยูซุ)", 1, 620.0, 185.83, "หนังกรอบพิเศษ"),
                ("rec_40", "Strawberry Rose Uji Matcha Cloud (มัทฉะสตรอว์เบอร์รีกุหลาบคลาวด์เย็น)", 2, 210.0, 57.96, "หวานน้อย 50%"),
            ],
        ),
        (
            "ORD-7805",
            "VIP-01",
            "ทานที่ร้าน (Dine-In)",
            "SERVED",
            now - timedelta(minutes=52),
            [
                ("rec_34", "Wagyu A5 Brioche Katsu Sando (แซนด์วิชเนื้อวากิว A5 บริยอชซอสทรัฟเฟิล)", 1, 1090.0, 415.08, "หั่น 4 ชิ้น"),
                ("rec_35", "Bluefin Tuna Tataki with Truffle Ponzu (ทูน่าบลูฟินทาทากิซอสพอนสึทรัฟเฟิล)", 1, 690.0, 232.03, ""),
                ("rec_37", "Sicilian Pistachio Mascarpone Tiramisu (ทีรามิสุพิสตาชิโอซิซิลีมาสคาร์โปเน)", 2, 340.0, 119.10, ""),
            ],
        ),
        (
            "ORD-7806",
            "โต๊ะ 06",
            "ทานที่ร้าน (Dine-In)",
            "READY",
            now - timedelta(minutes=18),
            [
                ("rec_33", "Creamy Mentaiko & Tiger Prawn Spaghetti (สปาเก็ตตี้ครีมไข่ปลาเมนไทโกะกุ้งลายเสือ)", 2, 420.0, 136.03, "เผ็ดกลาง"),
                ("rec_36", "Mentaiko Truffle Crispy Fries (เฟรนช์ฟรายส์ซอสเมนไทโกะทรัฟเฟิล)", 1, 245.0, 70.38, ""),
                ("rec_38", "Nam Dok Mai Mango Passion Pavlova (พาฟโลวามะม่วงน้ำดอกไม้ซอสเสาวรส)", 1, 240.0, 58.39, ""),
            ],
        ),
        (
            "ORD-7807",
            "รับกลับบ้าน (Takeaway)",
            "กลับบ้าน (Takeaway)",
            "COOKING",
            now - timedelta(minutes=4),
            [
                ("rec_39", "Pistachio Cream Brioche French Toast (บริยอชเฟรนช์โทสต์ครีมพิสตาชิโอ)", 2, 295.0, 85.40, "แยกครีมพิสตาชิโอ"),
                ("rec_40", "Strawberry Rose Uji Matcha Cloud (มัทฉะสตรอว์เบอร์รีกุหลาบคลาวด์เย็น)", 2, 210.0, 57.96, "แยกน้ำแข็ง"),
            ],
        ),
    ]


def _insert_v2_stock_movements(db: Session, now: datetime) -> None:
    ing_map = {
        i.id: i
        for i in db.query(Ingredient)
        .filter(Ingredient.id.in_(["ing_41", "ing_43", "ing_44", "ing_46", "ing_47"]))
        .all()
    }
    v2_samples = [
        ("ing_41", "RESTOCK", Decimal("250.00"), Decimal("150.00"), Decimal("400.00"), "PO-2026-092", "Manager", "รับเข้าไข่หอยเม่นฮอกไกโดล็อตใหม่ทางเครื่องบิน", now - timedelta(hours=4)),
        ("ing_43", "ORDER_DEDUCT", Decimal("-0.20"), Decimal("32.20"), Decimal("32.00"), "#ORD-7804", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM (โต๊ะ 02)", now - timedelta(minutes=85)),
        ("ing_44", "ORDER_DEDUCT", Decimal("-0.10"), Decimal("14.10"), Decimal("14.00"), "#ORD-7806", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM (โต๊ะ 06)", now - timedelta(minutes=18)),
        ("ing_47", "WASTE", Decimal("-1.20"), Decimal("46.20"), Decimal("45.00"), "WASTE-PM02", "Manager", "คัดออกมะม่วงน้ำดอกไม้สุกงอมเกินเกณฑ์", now - timedelta(hours=1, minutes=20)),
        ("ing_46", "ADJUSTMENT", Decimal("-0.15"), Decimal("12.15"), Decimal("12.00"), "STOCK-AUDIT", "Manager", "ตรวจนับยอดพาสต้าพิสตาชิโอจริงประจำวัน", now - timedelta(minutes=45)),
    ]
    for ing_id, m_type, qty, before, after, ref, actor, note, ts in v2_samples:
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


def _build_v3_sample_orders(now: datetime) -> list[tuple]:
    return [
        (
            "ORD-7808",
            "VIP-01",
            "ทานที่ร้าน (Dine-In)",
            "SERVED",
            now - timedelta(minutes=65),
            [
                ("rec_41", "Butter-Poached Lobster Saffron Risotto (รีซอตโต้ล็อบสเตอร์หญ้าฝรั่น)", 1, 1290.0, 382.97, "ข้าวอัลเดนเต้"),
                ("rec_42", "Herb-Crusted NZ Lamb Rack with Balsamic Jus (ซี่โครงแกะนิวซีแลนด์ย่างสมุนไพร)", 1, 1150.0, 339.24, "สุก Medium-Rare"),
                ("rec_49", "Madagascar Vanilla Bean Crème Brûlée & Berries (เครมบรูเล่วานิลลาบีนเบอร์รีสด)", 2, 260.0, 66.59, ""),
            ],
        ),
        (
            "ORD-7809",
            "โต๊ะ 03",
            "ทานที่ร้าน (Dine-In)",
            "READY",
            now - timedelta(minutes=12),
            [
                ("rec_43", "Chargrilled Iberico Pork Secreto Miso Glaze (หมูไอเบอริโกย่างซอสมิโซะงาคั่ว)", 1, 790.0, 223.80, "แยกซอสมิโซะ"),
                ("rec_44", "Hamachi Crudo with Yuzu Ponzu & Avocado (ฮามาจิครูโดยูซุพอนสึอะโวคาโด)", 1, 590.0, 173.49, ""),
                ("rec_52", "Sparkling Lychee Elderflower Yuzu Fizz (ลิ้นจี่เอลเดอร์ฟลาวเวอร์ยูซุโซดา)", 2, 155.0, 35.98, "น้ำแข็งน้อย"),
            ],
        ),
        (
            "ORD-7810",
            "รับกลับบ้าน (Takeaway)",
            "กลับบ้าน (Takeaway)",
            "COOKING",
            now - timedelta(minutes=3),
            [
                ("rec_47", "Truffle & Roasted Asparagus Sourdough Tartine (ซาวโดวจ์หน่อไม้ฝรั่งทรัฟเฟิลชีสแพะ)", 1, 340.0, 94.50, "อบกรอบพิเศษ"),
                ("rec_51", "Iced Kyoto Hojicha Dirty Espresso (โฮจิฉะเดอร์ตี้เอสเพรสโซ่เย็น)", 2, 175.0, 43.80, "หวาน 25%"),
            ],
        ),
    ]


def _insert_v3_stock_movements(db: Session, now: datetime) -> None:
    ing_map = {
        i.id: i
        for i in db.query(Ingredient)
        .filter(
            Ingredient.id.in_(
                ["ing_51", "ing_52", "ing_53", "ing_54", "ing_62", "ing_63"]
            )
        )
        .all()
    }
    v3_samples = [
        ("ing_51", "RESTOCK", Decimal("4.500"), Decimal("0.000"), Decimal("4.500"), "PO-2026-101", "Manager", "รับเข้าหางล็อบสเตอร์แคนาดาสดรอบเช้า (Ocean Fresh Co.)", now - timedelta(hours=3, minutes=30)),
        ("ing_52", "RESTOCK", Decimal("7.200"), Decimal("0.000"), Decimal("7.200"), "PO-2026-102", "Manager", "รับเข้าปลาฮามาจิซาชิมิจากตลาดโทโยสุ (Toyosu Market Direct)", now - timedelta(hours=3, minutes=15)),
        ("ing_53", "RESTOCK", Decimal("6.500"), Decimal("0.000"), Decimal("6.500"), "PO-2026-103", "Manager", "รับเข้าซี่โครงแกะนิวซีแลนด์เกรดพรีเมียม", now - timedelta(hours=2, minutes=50)),
        ("ing_62", "RESTOCK", Decimal("1800.000"), Decimal("0.000"), Decimal("1800.000"), "PO-2026-104", "Manager", "เติมสต็อกผงโฮจิฉะเกียวโตล็อตใหม่", now - timedelta(hours=2, minutes=10)),
        ("ing_51", "ORDER_DEDUCT", Decimal("-0.167"), Decimal("4.667"), Decimal("4.500"), "#ORD-7808", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM + Yield (VIP-01)", now - timedelta(minutes=65)),
        ("ing_54", "ORDER_DEDUCT", Decimal("-0.196"), Decimal("9.196"), Decimal("9.000"), "#ORD-7809", "Cashier (POS)", "ตัดสต็อกอัตโนมัติตามสูตร BOM + Yield (โต๊ะ 03)", now - timedelta(minutes=12)),
    ]
    for ing_id, m_type, qty, before, after, ref, actor, note, ts in v3_samples:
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


def seed_database_if_empty(db: Session) -> None:
    if db.query(Ingredient).count() > 0:
        return

    now = datetime.now(timezone.utc)

    # 1. Insert all 50 Ingredients (40 base + 10 signature expansion)
    _insert_ingredients(db, SEED_INGREDIENTS)

    # 2. Insert all 40 Recipes + RecipeIngredients + SalesLogs
    _insert_recipes(db, SEED_RECIPES, now)

    # 3. Insert 7 Sample Completed Orders (3 base + 4 v2 expansion)
    base_orders = [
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
    _insert_orders(
        db,
        _build_historical_forecast_orders(now)
        + base_orders
        + _build_v2_sample_orders(now)
        + _build_v3_sample_orders(now),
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
    _insert_v2_stock_movements(db, now)
    _insert_v3_stock_movements(db, now)
    db.commit()


def seed_expanded_menu_v2_if_missing(db: Session) -> None:
    """
    Idempotently appends the v2 Signature Menu expansion (ing_41..50, rec_31..40,
    ORD-7804..7807, and 5 audit entries) into an existing PostgreSQL database
    without modifying any existing stocks, orders, or demo low-stock items.
    """
    if db.query(Ingredient).filter(Ingredient.id == "ing_41").first() is not None:
        return

    now = datetime.now(timezone.utc)
    existing_ing_ids = {row[0] for row in db.query(Ingredient.id).all()}
    new_ings = [item for item in SEED_INGREDIENTS_V2 if item[0] not in existing_ing_ids]
    if new_ings:
        _insert_ingredients(db, new_ings)

    existing_rec_ids = {row[0] for row in db.query(Recipe.id).all()}
    new_recs = [rec for rec in SEED_RECIPES_V2 if rec[0] not in existing_rec_ids]
    if new_recs:
        _insert_recipes(db, new_recs, now)

    existing_ord_nums = {row[0] for row in db.query(Order.order_number).all()}
    new_orders = [
        o for o in _build_v2_sample_orders(now) if o[0] not in existing_ord_nums
    ]
    if new_orders:
        _insert_orders(db, new_orders)

    _insert_v2_stock_movements(db, now)
    db.commit()


def seed_expanded_menu_v3_if_missing(db: Session) -> None:
    """
    Idempotently appends the v3 Chef Signature & Cafe expansion (ing_51..65, rec_41..52,
    ORD-7808..7810, and 6 inventory ledger entries) into an existing database without
    disturbing existing stocks, orders, or demo low-stock items.
    """
    if db.query(Ingredient).filter(Ingredient.id == "ing_51").first() is not None:
        return

    now = datetime.now(timezone.utc)
    existing_ing_ids = {row[0] for row in db.query(Ingredient.id).all()}
    new_ings = [item for item in SEED_INGREDIENTS_V3 if item[0] not in existing_ing_ids]
    if new_ings:
        _insert_ingredients(db, new_ings)

    # Top up Eggs (ing_13) cleanly to support new Crème Brûlée & Donburi daily usage
    eggs = db.query(Ingredient).filter(Ingredient.id == "ing_13").first()
    if eggs and eggs.purchase_unit.strip().lower() == "pcs" and float(eggs.current_stock) <= 360.0:
        before = Decimal(str(eggs.current_stock))
        after = Decimal("540.000")
        eggs.current_stock = after
        eggs.min_stock_alert = Decimal("150.000")
        db.add(
            StockMovement(
                ingredient_id=eggs.id,
                ingredient_name=eggs.name,
                movement_type="RESTOCK",
                quantity_change=after - before,
                unit=eggs.purchase_unit,
                balance_before=before,
                balance_after=after,
                reference_code="PO-2026-105",
                actor_role="Manager",
                note="เติมสต็อกไข่ไก่เพิ่มรองรับเมนูใหม่ (Crème Brûlée & Donburi)",
                created_at=now - timedelta(hours=2),
            )
        )

    existing_rec_ids = {row[0] for row in db.query(Recipe.id).all()}
    new_recs = [rec for rec in SEED_RECIPES_V3 if rec[0] not in existing_rec_ids]
    if new_recs:
        _insert_recipes(db, new_recs, now)

    existing_ord_nums = {row[0] for row in db.query(Order.order_number).all()}
    new_orders = [
        o for o in _build_v3_sample_orders(now) if o[0] not in existing_ord_nums
    ]
    if new_orders:
        _insert_orders(db, new_orders)

    _insert_v3_stock_movements(db, now)
    db.commit()


def seed_historical_forecast_orders_if_missing(db: Session) -> None:
    """
    Idempotently seeds 28 historical SERVED POS orders across the last 7 days
    so the NumPy np.polyfit trend regression activates on real multi-day history
    even on an already-initialized database.
    """
    if db.query(Order).filter(Order.order_number == "ORD-HIST-01").first() is not None:
        return
    if db.query(Recipe).count() == 0:
        return

    now = datetime.now(timezone.utc)
    existing_nums = {row[0] for row in db.query(Order.order_number).all()}
    existing_rec_ids = {row[0] for row in db.query(Recipe.id).all()}
    hist_orders = []
    for o in _build_historical_forecast_orders(now):
        if o[0] in existing_nums:
            continue
        if all(it[0] in existing_rec_ids for it in o[5]):
            hist_orders.append(o)
    if hist_orders:
        _insert_orders(db, hist_orders)
        db.commit()


def migrate_legacy_data_fixes(db: Session) -> None:
    """
    Idempotently repairs legacy seed data in an existing database:
    1. Fixes ing_13 (Organic Hen Eggs) purchase_unit from 'pack' -> 'pcs' so
       30-egg trays (165 THB / 30 pcs = 5.50 THB/egg) match recipe 'pcs' units.
    2. Populates accurate per-ingredient shelf_life_days for seeded ingredients
       upgraded from the legacy schema (where ALTER TABLE defaulted all rows to 7).
    """
    changed = False

    seeded_rows = (
        db.query(Ingredient)
        .filter(Ingredient.id.in_(list(SEED_SHELF_LIFE_MAP.keys())))
        .all()
    )
    by_id = {row.id: row for row in seeded_rows}

    eggs = by_id.get("ing_13")
    if eggs and eggs.purchase_unit.strip().lower() == "pack":
        eggs.purchase_unit = "pcs"
        if float(eggs.current_stock) == 120.0:
            eggs.current_stock = Decimal("540.000")
        if float(eggs.min_stock_alert) == 20.0:
            eggs.min_stock_alert = Decimal("150.000")
        eggs.cost_per_base_unit = Decimal(
            str(
                UnitConverter.compute_cost_per_base_unit(
                    float(eggs.purchase_price),
                    float(eggs.purchase_quantity),
                    eggs.purchase_unit,
                )
            )
        )
        changed = True

    # Backfill realistic shelf_life_days if existing seeded rows still all have legacy default 7
    if seeded_rows and all(int(r.shelf_life_days) == 7 for r in seeded_rows):
        for row in seeded_rows:
            target_days = SEED_SHELF_LIFE_MAP.get(row.id)
            if target_days is not None and int(row.shelf_life_days) != target_days:
                row.shelf_life_days = target_days
                changed = True

    if changed:
        db.commit()
