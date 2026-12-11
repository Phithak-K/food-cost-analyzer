"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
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
import { BlurText, StarBorder } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api, InsufficientStockApiError } from "@/lib/api";
import {
  calculateRawStockRequiredClient,
  formatCurrency,
} from "@/lib/formatters";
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

export default function QuickPosPage() {
  const { recipes, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [orderType, setOrderType] = useState<"ทานที่ร้าน (Dine-In)" | "กลับบ้าน (Takeaway)">(
    "ทานที่ร้าน (Dine-In)"
  );
  const [tableNumber, setTableNumber] = useState("โต๊ะ 01");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [shortageItems, setShortageItems] = useState<InsufficientIngredientDetail[]>([]);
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
        !q || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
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

  const buildClientShortage = (recipe: Recipe): InsufficientIngredientDetail[] => {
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
  const totalCost = cart.reduce(
    (sum, item) => sum + item.recipe.totalCost * item.quantity,
    0
  );
  const totalProfit = totalAmount - totalCost;
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleConfirmOrder = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.createOrder({
        tableNumber:
          orderType === "กลับบ้าน (Takeaway)"
            ? "รับกลับบ้าน (Takeaway)"
            : tableNumber,
        orderType,
        items: cart.map((c) => ({
          recipeId: c.recipe.id,
          quantity: c.quantity,
          ...(c.note.trim() ? { note: c.note.trim() } : {}),
        })),
      });

      setCart([]);
      await refreshCatalog();
      showToast(
        `บันทึกออเดอร์ #${res.data.orderNumber} ตัดสต็อกและส่งเข้าจอครัว KDS เรียบร้อย!`,
        "success"
      );
    } catch (err) {
      if (err instanceof InsufficientStockApiError) {
        setShortageItems(err.insufficientItems);
      } else {
        showToast(
          err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสร้างออเดอร์",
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
        {/* Left: Menu Selection Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <BlurText
                text="รับออเดอร์หน้าร้าน (Quick POS)"
                className="text-xl font-black text-white tracking-tight"
              />
              <p className="text-xs text-[#B19EEF]/75">
                เช็กสต็อกสดตามสูตรอาหารแบบ Real-Time • กดการ์ดเพื่อเพิ่มหรือปรับจำนวนได้ทันที
              </p>
            </div>
            <span className="rounded-full bg-white/[0.04] border border-white/10 px-3 py-1 text-[11px] font-bold text-slate-300">
              แสดง {filteredRecipes.length} / {recipes.length} เมนู
            </span>
          </div>

          {/* Sticky Search + Category + Availability Toolbar */}
          <div className="sticky top-0 z-20 -mx-1 px-3 py-3 rounded-2xl bg-[#090416]/94 backdrop-blur-md border border-[#B19EEF]/[0.15] space-y-2.5 shadow-[0_12px_28px_-12px_rgba(0,0,0,0.8)]">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาเมนู เช่น Foie Gras, Salmon, Wagyu..."
                  className="input-dark pl-10 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                  onlyAvailable
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.03] border-white/10 text-slate-300 hover:text-white"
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
                  className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-bold border transition ${
                    category === cat
                      ? "bg-[#5227FF]/25 border-[#B19EEF]/60 text-white"
                      : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Recipe Cards Grid */}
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
                  className={`cursor-pointer select-none text-left rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between min-h-[172px] [contain:layout_paint] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${
                    !recipe.canCook
                      ? "bg-[#0B0618]/78 border-rose-500/30 opacity-75 hover:opacity-95"
                      : cartQty > 0
                      ? "bg-gradient-to-br from-[#5227FF]/24 via-[#150C2E]/95 to-[#00F5A0]/14 border-[#B19EEF]/65 shadow-glow-purple"
                      : remainingNow === 0
                      ? "bg-[#0E081F]/88 border-amber-500/35 opacity-80"
                      : "bg-gradient-to-b from-[#130C27]/92 to-[#0B0619]/96 border-[#B19EEF]/[0.15] hover:border-[#B19EEF]/45 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-10px_rgba(82,39,255,0.35)]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {recipe.category}
                        </span>
                        {isLow && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                            <Zap className="h-3 w-3" />
                            {remainingNow > 0 ? `เหลือ ${remainingNow} ที่` : "ครบสต็อกในตะกร้า"}
                          </span>
                        )}
                      </div>

                      {!recipe.canCook ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-400">
                          <AlertTriangle className="h-3 w-3" />
                          หมด
                        </span>
                      ) : cartQty > 0 ? (
                        <span className="rounded-full bg-[#00F5A0] px-2 py-0.5 text-[10.5px] font-extrabold text-[#060010]">
                          x{cartQty} ในตะกร้า
                        </span>
                      ) : null}
                    </div>

                    <h3
                      className={`mt-2.5 text-sm font-bold leading-snug line-clamp-2 ${
                        recipe.canCook ? "text-slate-50" : "text-slate-500"
                      }`}
                    >
                      {recipe.name}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {recipe.items.length} วัตถุดิบตามสูตร
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/[0.08] flex items-end justify-between gap-2">
                    <div>
                      <p
                        className={`text-lg font-extrabold leading-none ${
                          recipe.canCook ? "text-[#00F5A0]" : "text-slate-500"
                        }`}
                      >
                        {formatCurrency(recipe.sellingPrice)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        กำไร {formatCurrency(recipe.contributionMargin)} (
                        {(100 - recipe.foodCostPercentage).toFixed(0)}%)
                      </p>
                    </div>

                    {!recipe.canCook ? (
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-white/[0.03] border-white/10 text-slate-500">
                        <Ban className="h-4 w-4" />
                      </div>
                    ) : cartQty > 0 ? (
                      <div
                        className="flex items-center rounded-xl bg-[#090415]/90 border border-[#00F5A0]/50 overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => decrementQty(recipe.id)}
                          className="p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
                          aria-label={`ลดจำนวน ${recipe.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2 text-xs font-extrabold text-[#00F5A0] tabular-nums">
                          {cartQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddRecipe(recipe)}
                          className="p-1.5 text-[#00F5A0] hover:bg-emerald-500/20 transition"
                          aria-label={`เพิ่มจำนวน ${recipe.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-white/[0.07] border-white/10 text-white">
                        <Plus className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* Right: Order Cart Panel (Side-by-side at lg+ & sticky) */}
        <div
          ref={cartPanelRef}
          className="lg:col-span-5 xl:col-span-4 glass-panel rounded-2xl p-5 lg:sticky lg:top-0 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-[#00F5A0]">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  รายการสั่งอาหาร (Order Cart)
                </h2>
                <p className="text-[11px] text-slate-400">
                  จำนวนรวม ({totalCount} รายการ)
                </p>
              </div>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ล้างตะกร้า
              </button>
            )}
          </div>

          {/* Dine-In vs Takeaway Toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-900/70 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setOrderType("ทานที่ร้าน (Dine-In)")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                orderType === "ทานที่ร้าน (Dine-In)"
                  ? "bg-emerald-500/20 text-[#00F5A0] border border-emerald-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Utensils className="h-3.5 w-3.5" />
              ทานที่ร้าน
            </button>
            <button
              type="button"
              onClick={() => setOrderType("กลับบ้าน (Takeaway)")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                orderType === "กลับบ้าน (Takeaway)"
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              กลับบ้าน
            </button>
          </div>

          {orderType === "ทานที่ร้าน (Dine-In)" && (
            <div className="flex flex-wrap gap-1.5">
              {TABLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTableNumber(t)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
                    tableNumber === t
                      ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                      : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Cart Items */}
          <div className="border-y border-white/10 py-3 max-h-[320px] overflow-y-auto space-y-3">
            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingCart className="h-10 w-10 text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-300">
                  ยังไม่มีรายการอาหาร
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  คลิกที่การ์ดเมนูด้านซ้ายเพื่อเพิ่มเข้าตะกร้า
                </p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.recipe.id}
                  className="space-y-1.5 pb-2.5 border-b border-white/[0.06] last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-100 truncate">
                        {item.recipe.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatCurrency(item.recipe.sellingPrice)} / จาน
                      </p>
                    </div>
                    <div className="flex items-center rounded-lg bg-white/5 border border-white/10">
                      <button
                        onClick={() => decrementQty(item.recipe.id)}
                        className="p-1.5 text-slate-400 hover:text-white"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2 text-xs font-bold text-white">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() =>
                          handleAddRecipe(
                            recipes.find((r) => r.id === item.recipe.id) ??
                              item.recipe
                          )
                        }
                        className="p-1.5 text-emerald-400 hover:text-emerald-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="w-16 text-right text-xs font-bold text-[#00F5A0]">
                      {formatCurrency(item.recipe.sellingPrice * item.quantity)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) => updateCartNote(item.recipe.id, e.target.value)}
                    placeholder="หมายเหตุครัว เช่น ไม่เผ็ด, สุก Medium-Rare, แยกซอส..."
                    maxLength={200}
                    className="w-full rounded-lg bg-slate-900/70 border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
                  />
                </div>
              ))
            )}
          </div>

          {/* Totals */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>ต้นทุนวัตถุดิบรวม (BOM)</span>
              <span>{formatCurrency(totalCost, 2)}</span>
            </div>
            <div className="flex justify-between text-emerald-400 font-semibold">
              <span>กำไรขั้นต้นคาดการณ์</span>
              <span>+{formatCurrency(totalProfit, 2)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-white pt-2 border-t border-white/10">
              <span>ยอดชำระสุทธิ</span>
              <span className="text-[#00F5A0]">{formatCurrency(totalAmount)}</span>
            </div>
          </div>

          <StarBorder
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={handleConfirmOrder}
            className="w-full"
            color="#00F5A0"
            innerClassName="py-3 text-sm bg-gradient-to-r from-[#1A0D3D] via-[#13092C] to-[#0B1F1C]"
          >
            {submitting
              ? "กำลังตัดสต็อก & ส่งเข้าครัว..."
              : "ยืนยันออเดอร์ & ตัดสต็อก (Confirm & Deduct)"}
          </StarBorder>
        </div>
      </div>

      {/* Mobile / Tablet Floating Cart Jump Bar */}
      {totalCount > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-30 lg:hidden">
          <button
            type="button"
            onClick={() =>
              cartPanelRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            className="w-full flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#5227FF] via-violet-600 to-emerald-500 px-4 py-3 text-white shadow-[0_12px_32px_rgba(82,39,255,0.55)]"
          >
            <span className="flex items-center gap-2 text-xs font-extrabold">
              <ShoppingCart className="h-4 w-4" />
              ตะกร้าอาหาร ({totalCount} รายการ)
            </span>
            <span className="flex items-center gap-1.5 text-sm font-black">
              {formatCurrency(totalAmount)}
              <ChevronDown className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      <InsufficientStockModal
        items={shortageItems}
        onClose={() => setShortageItems([])}
      />
    </AppShell>
  );
}
