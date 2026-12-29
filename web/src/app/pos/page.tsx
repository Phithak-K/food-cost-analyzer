"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Utensils,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InsufficientStockModal } from "@/components/InsufficientStockModal";
import { PosCheckoutModal } from "@/components/PosCheckoutModal";
import { useApp } from "@/context/AppContext";
import { api, InsufficientStockApiError } from "@/lib/api";
import {
  calculateRawStockRequiredClient,
  formatCurrency,
} from "@/lib/formatters";
import type { PaymentMethod, PrintableReceiptData } from "@/lib/receipt";
import type { InsufficientIngredientDetail, Recipe } from "@/types";

interface CartItem {
  recipe: Recipe;
  quantity: number;
  note: string;
}

const TABLES = [
  "โต๊ะ 01",
  "โต๊ะ 02",
  "โต๊ะ 03",
  "โต๊ะ 04",
  "โต๊ะ 05",
  "โต๊ะ 06",
  "โต๊ะ 07",
  "โต๊ะ 08",
  "VIP-01",
];

function getCategoryAccentBar(category: string): string {
  const c = category.toLowerCase();
  if (c.includes("steak") || c.includes("grill") || c.includes("meat"))
    return "bg-rose-500";
  if (c.includes("sea") || c.includes("fish")) return "bg-sky-500";
  if (c.includes("pasta") || c.includes("noodle")) return "bg-amber-500";
  if (c.includes("salad") || c.includes("appetizer") || c.includes("soup"))
    return "bg-lime-500";
  if (c.includes("dessert") || c.includes("bakery") || c.includes("sweet"))
    return "bg-pink-500";
  if (c.includes("bev") || c.includes("drink") || c.includes("coffee"))
    return "bg-indigo-500";
  return "bg-emerald-500";
}

export default function QuickPosPage() {
  const { recipes, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [orderType, setOrderType] = useState<
    "ทานที่ร้าน (Dine-In)" | "กลับบ้าน (Takeaway)"
  >("ทานที่ร้าน (Dine-In)");
  const [tableNumber, setTableNumber] = useState("โต๊ะ 01");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [completedReceipt, setCompletedReceipt] =
    useState<PrintableReceiptData | null>(null);
  const [shortageItems, setShortageItems] = useState<
    InsufficientIngredientDetail[]
  >([]);
  const cartPanelRef = useRef<HTMLDivElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    recipes.forEach((r) => set.add(r.category));
    return Array.from(set);
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      if (onlyAvailable && !r.canCook) return false;
      const matchCat = category === "All" || r.category === category;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [recipes, category, search, onlyAvailable]);

  const getCartQty = (recipeId: string) =>
    cart.find((c) => c.recipe.id === recipeId)?.quantity ?? 0;

  // Aggregate raw stock already reserved across ALL recipes currently in the cart
  const cartIngredientUsage = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      for (const item of c.recipe.items) {
        const rawUsed = calculateRawStockRequiredClient(
          item.quantityUsed * c.quantity,
          item.unit,
          item.purchaseUnit,
          item.yieldPercent
        );
        map.set(item.ingredientId, (map.get(item.ingredientId) ?? 0) + rawUsed);
      }
    }
    return map;
  }, [cart]);

  // Compute remaining cookable portions after subtracting shared ingredients already in cart
  const getRemainingPortions = (recipe: Recipe): number => {
    if (!recipe.items.length) return 0;
    let maxMore = 999999;
    for (const item of recipe.items) {
      const reserved = cartIngredientUsage.get(item.ingredientId) ?? 0;
      const availableLeft = Math.max(0, item.currentStock - reserved);
      const rawPerDish = calculateRawStockRequiredClient(
        item.quantityUsed,
        item.unit,
        item.purchaseUnit,
        item.yieldPercent
      );
      if (rawPerDish <= 0) continue;
      const portions = Math.floor((availableLeft + 1e-9) / rawPerDish);
      if (portions < maxMore) maxMore = portions;
    }
    return maxMore === 999999 ? 0 : Math.max(0, maxMore);
  };

  const buildClientShortage = (
    recipe: Recipe
  ): InsufficientIngredientDetail[] => {
    const list: InsufficientIngredientDetail[] = [];
    for (const item of recipe.items) {
      const reservedInCart = cartIngredientUsage.get(item.ingredientId) ?? 0;
      const additionalNeeded = calculateRawStockRequiredClient(
        item.quantityUsed,
        item.unit,
        item.purchaseUnit,
        item.yieldPercent
      );
      const totalRequired = reservedInCart + additionalNeeded;
      if (item.currentStock + 1e-9 < totalRequired) {
        list.push({
          ingredientId: item.ingredientId,
          name: item.name,
          availableStock: Number(item.currentStock.toFixed(3)),
          requiredStock: Number(totalRequired.toFixed(3)),
          unit: item.purchaseUnit,
        });
      }
    }
    const desiredQty = getCartQty(recipe.id) + 1;
    return list.length > 0
      ? list
      : [
          {
            ingredientId: recipe.id,
            name: recipe.name,
            availableStock: recipe.maxPortionsAvailable,
            requiredStock: desiredQty,
            unit: "จาน",
          },
        ];
  };

  const handleAddRecipe = (recipe: Recipe) => {
    const remainingMore = getRemainingPortions(recipe);
    if (!recipe.canCook || remainingMore <= 0) {
      setShortageItems(buildClientShortage(recipe));
      return;
    }

    setCart((prev) => {
      const exists = prev.find((c) => c.recipe.id === recipe.id);
      if (exists) {
        return prev.map((c) =>
          c.recipe.id === recipe.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { recipe, quantity: 1, note: "" }];
    });
  };

  const updateCartNote = (recipeId: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.recipe.id === recipeId ? { ...c, note } : c))
    );
  };

  const decrementQty = (recipeId: string) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.recipe.id === recipeId ? { ...c, quantity: c.quantity - 1 } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.recipe.sellingPrice * item.quantity,
    0
  );
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleConfirmOrder = async (
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    changeDue?: number
  ) => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    const snapshotItems = cart.map((c) => ({
      name: c.recipe.name,
      quantity: c.quantity,
      pricePerUnit: c.recipe.sellingPrice,
      subtotal: c.recipe.sellingPrice * c.quantity,
      note: c.note.trim() || undefined,
    }));
    const resolvedTable =
      orderType === "กลับบ้าน (Takeaway)"
        ? "รับกลับบ้าน (Takeaway)"
        : tableNumber;
    try {
      const res = await api.createOrder({
        tableNumber: resolvedTable,
        orderType,
        items: cart.map((c) => ({
          recipeId: c.recipe.id,
          quantity: c.quantity,
          ...(c.note.trim() ? { note: c.note.trim() } : {}),
        })),
      });

      setCart([]);
      setCompletedReceipt({
        orderNumber: res.data.orderNumber,
        tableNumber: res.data.tableNumber,
        orderType: res.data.orderType,
        createdAt: res.data.createdAt,
        items: snapshotItems,
        totalAmount: res.data.totalAmount,
        paymentMethod,
        cashReceived,
        changeDue,
      });
      await refreshCatalog();
      showToast(
        `บันทึกออเดอร์ #${res.data.orderNumber} ตัดสต็อกและส่งเข้าจอครัว KDS เรียบร้อย!`,
        "success"
      );
    } catch (err) {
      if (err instanceof InsufficientStockApiError) {
        setCheckoutOpen(false);
        setShortageItems(err.insufficientItems);
      } else {
        showToast(
          err instanceof Error
            ? err.message
            : "เกิดข้อผิดพลาดในการสร้างออเดอร์",
          "danger"
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-16 lg:pb-0">
        {/* Left: Clean Touch-Friendly Menu Selection Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-black text-white tracking-tight">
                รับออเดอร์หน้าร้าน (Quick POS)
              </h1>
              <p className="text-xs text-slate-400">
                แตะการ์ดเมนูเพื่อเพิ่มเข้าตะกร้า • ซ่อนข้อมูลต้นทุนและกำไรเพื่อความเป็นส่วนตัวหน้าร้าน
              </p>
            </div>
            <span className="rounded-full bg-white/[0.04] border border-white/10 px-3 py-1 text-xs font-bold text-slate-300">
              แสดง {filteredRecipes.length} / {recipes.length} เมนู
            </span>
          </div>

          {/* Sticky Search + Category + Availability Toolbar */}
          <div className="sticky top-0 z-20 -mx-1 px-3 py-3 rounded-2xl glass-panel space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาเมนู เช่น Salmon, Wagyu, Pasta..."
                  className="input-dark pl-10 py-2.5 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-bold border transition ${
                  onlyAvailable
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.04] border-white/15 text-slate-300 hover:text-white"
                }`}
              >
                {onlyAvailable ? "✓ เฉพาะพร้อมขาย" : "ซ่อนเมนูหมด"}
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold border transition ${
                    category === cat
                      ? "bg-emerald-600 border-emerald-500 text-white"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:text-white"
                  }`}
                  data-on-accent={category === cat ? "true" : undefined}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Recipe Cards Grid — Clean, Large Type, High Touch Target, Zero Cost/Profit Leak */}
          {filteredRecipes.length === 0 ? (
            <div className="glass-card py-14 text-center text-sm text-slate-400">
              ไม่พบเมนูที่ตรงกับคำค้นหาหรือหมวดหมู่ที่เลือก
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredRecipes.map((recipe) => {
                const cartQty = getCartQty(recipe.id);
                const remainingNow = getRemainingPortions(recipe);
                const isLow = recipe.canCook && remainingNow <= 3;
                const accentBar = getCategoryAccentBar(recipe.category);

                return (
                  <div
                    key={recipe.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleAddRecipe(recipe)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleAddRecipe(recipe);
                      }
                    }}
                    className={`glass-card cursor-pointer select-none overflow-hidden text-left flex flex-col justify-between min-h-[164px] transition-all duration-150 ${
                      !recipe.canCook
                        ? "border-rose-500/35 opacity-70 hover:opacity-90"
                        : cartQty > 0
                        ? "border-emerald-500/80 ring-1 ring-emerald-500/40"
                        : remainingNow === 0
                        ? "border-amber-500/40 opacity-80"
                        : "hover:border-emerald-500/50 active:scale-[0.99]"
                    }`}
                  >
                    {/* Color-coded Category Top Strip */}
                    <div className={`h-1.5 w-full ${accentBar}`} />

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 truncate">
                            {recipe.category}
                          </span>

                          {!recipe.canCook ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[11px] font-extrabold text-rose-400 shrink-0">
                              <AlertTriangle className="h-3 w-3" />
                              หมด
                            </span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[11px] font-extrabold text-amber-300 shrink-0">
                              <Zap className="h-3 w-3" />
                              {remainingNow > 0
                                ? `เหลือ ${remainingNow}`
                                : "ครบสต็อก"}
                            </span>
                          ) : null}
                        </div>

                        <h3
                          className={`mt-2 text-base font-extrabold leading-snug line-clamp-2 ${
                            recipe.canCook ? "text-white" : "text-slate-500"
                          }`}
                        >
                          {recipe.name}
                        </h3>
                      </div>

                      <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2">
                        <p
                          className={`text-xl font-black tabular-nums leading-none ${
                            recipe.canCook
                              ? "text-[#00F5A0]"
                              : "text-slate-500"
                          }`}
                        >
                          {formatCurrency(recipe.sellingPrice)}
                        </p>

                        {!recipe.canCook ? (
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl border bg-white/[0.03] border-white/10 text-slate-500">
                            <Ban className="h-5 w-5" />
                          </div>
                        ) : cartQty > 0 ? (
                          <div
                            className="flex items-center rounded-xl bg-emerald-500/15 border border-emerald-500/60 overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => decrementQty(recipe.id)}
                              className="flex h-10 w-10 items-center justify-center text-white hover:bg-emerald-500/25 transition"
                              aria-label={`ลดจำนวน ${recipe.name}`}
                            >
                              <Minus className="h-4 w-4 stroke-[2.5]" />
                            </button>
                            <span className="min-w-[28px] text-center text-sm font-black text-[#00F5A0] tabular-nums">
                              {cartQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAddRecipe(recipe)}
                              className="flex h-10 w-10 items-center justify-center text-[#00F5A0] hover:bg-emerald-500/25 transition"
                              aria-label={`เพิ่มจำนวน ${recipe.name}`}
                            >
                              <Plus className="h-4 w-4 stroke-[2.5]" />
                            </button>
                          </div>
                        ) : (
                          <div
                            data-on-accent="true"
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm"
                          >
                            <Plus className="h-5 w-5 stroke-[2.5]" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Clean Order Cart Panel (No Profit/Cost Exposure) */}
        <div
          ref={cartPanelRef}
          className="lg:col-span-5 xl:col-span-4 glass-panel rounded-2xl p-5 lg:sticky lg:top-0 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[#00F5A0]">
                <ShoppingCart className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">
                  รายการสั่งอาหาร
                </h2>
                <p className="text-xs text-slate-400">
                  รวม {totalCount} รายการ
                </p>
              </div>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ล้างตะกร้า
              </button>
            )}
          </div>

          {/* Dine-In vs Takeaway Toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/[0.04] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setOrderType("ทานที่ร้าน (Dine-In)")}
              data-on-accent={
                orderType === "ทานที่ร้าน (Dine-In)" ? "true" : undefined
              }
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-extrabold transition ${
                orderType === "ทานที่ร้าน (Dine-In)"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Utensils className="h-4 w-4" />
              ทานที่ร้าน
            </button>
            <button
              type="button"
              onClick={() => setOrderType("กลับบ้าน (Takeaway)")}
              data-on-accent={
                orderType === "กลับบ้าน (Takeaway)" ? "true" : undefined
              }
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-extrabold transition ${
                orderType === "กลับบ้าน (Takeaway)"
                  ? "bg-sky-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              กลับบ้าน
            </button>
          </div>

          {orderType === "ทานที่ร้าน (Dine-In)" && (
            <div className="grid grid-cols-3 gap-1.5">
              {TABLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTableNumber(t)}
                  data-on-accent={tableNumber === t ? "true" : undefined}
                  className={`rounded-xl py-2 text-xs font-bold border transition ${
                    tableNumber === t
                      ? "bg-emerald-600 border-emerald-500 text-white"
                      : "bg-white/[0.03] border-white/10 text-slate-300 hover:text-white"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Cart Items */}
          <div className="border-y border-white/10 py-3 max-h-[340px] overflow-y-auto space-y-3">
            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingCart className="h-10 w-10 text-slate-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-200">
                  ยังไม่มีรายการในบิล
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  แตะเมนูด้านซ้ายเพื่อเพิ่มรายการสั่งอาหาร
                </p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.recipe.id}
                  className="space-y-2 pb-3 border-b border-white/[0.08] last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">
                        {item.recipe.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatCurrency(item.recipe.sellingPrice)} / จาน
                      </p>
                    </div>
                    <div className="flex items-center rounded-xl bg-white/[0.05] border border-white/15">
                      <button
                        type="button"
                        onClick={() => decrementQty(item.recipe.id)}
                        className="p-2 text-slate-300 hover:text-white"
                        aria-label={`ลด ${item.recipe.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2 text-sm font-black text-white tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddRecipe(
                            recipes.find((r) => r.id === item.recipe.id) ??
                              item.recipe
                          )
                        }
                        className="p-2 text-emerald-400 hover:text-emerald-300"
                        aria-label={`เพิ่ม ${item.recipe.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="w-20 text-right text-sm font-black text-[#00F5A0] tabular-nums">
                      {formatCurrency(item.recipe.sellingPrice * item.quantity)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) =>
                      updateCartNote(item.recipe.id, e.target.value)
                    }
                    placeholder="หมายเหตุครัว เช่น ไม่เผ็ด, สุก Medium-Rare, แยกซอส..."
                    maxLength={200}
                    className="input-dark py-1.5 px-3 text-xs"
                  />
                </div>
              ))
            )}
          </div>

          {/* Customer-Safe Totals Only (No Internal Cost / Profit) */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>จำนวนรายการทั้งหมด</span>
              <span className="font-bold text-slate-200">{totalCount} จาน</span>
            </div>
            <div className="flex justify-between items-baseline text-lg font-black text-white pt-2 border-t border-white/10">
              <span>ยอดชำระสุทธิ</span>
              <span className="text-2xl text-[#00F5A0] tabular-nums">
                {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={() => {
              setCompletedReceipt(null);
              setCheckoutOpen(true);
            }}
            className="btn-primary w-full py-3.5 text-base"
          >
            <CheckCircle2 className="h-5 w-5" />
            ชำระเงิน & ส่งเข้าครัว
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Floating Cart Jump Bar */}
      {totalCount > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-30 lg:hidden">
          <button
            type="button"
            data-on-accent="true"
            onClick={() =>
              cartPanelRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            className="w-full flex items-center justify-between rounded-2xl bg-emerald-600 px-5 py-3.5 text-white shadow-xl"
          >
            <span className="flex items-center gap-2 text-sm font-extrabold">
              <ShoppingCart className="h-5 w-5" />
              ตะกร้าอาหาร ({totalCount} รายการ)
            </span>
            <span className="flex items-center gap-1.5 text-base font-black tabular-nums">
              {formatCurrency(totalAmount)}
              <ChevronDown className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      <PosCheckoutModal
        open={checkoutOpen}
        tableNumber={
          orderType === "กลับบ้าน (Takeaway)"
            ? "รับกลับบ้าน (Takeaway)"
            : tableNumber
        }
        orderType={orderType}
        items={cart.map((c) => ({
          name: c.recipe.name,
          quantity: c.quantity,
          pricePerUnit: c.recipe.sellingPrice,
          subtotal: c.recipe.sellingPrice * c.quantity,
          note: c.note.trim() || undefined,
        }))}
        totalAmount={totalAmount}
        submitting={submitting}
        completedReceipt={completedReceipt}
        onConfirmPayment={handleConfirmOrder}
        onClose={() => {
          setCheckoutOpen(false);
          setCompletedReceipt(null);
        }}
        onPrintBlocked={() =>
          showToast(
            "เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์ใบเสร็จ",
            "warning"
          )
        }
      />

      <InsufficientStockModal
        items={shortageItems}
        onClose={() => setShortageItems([])}
      />
    </AppShell>
  );
}
