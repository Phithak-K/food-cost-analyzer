"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BlurText } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import {
  calculateLineCostClient,
  formatCurrency,
  formatPercent,
  getCompatibleUnitsClient,
} from "@/lib/formatters";

interface IngredientRow {
  key: string;
  ingredientId: string;
  quantity: string;
  unit: string;
}

const CATEGORIES = [
  "Main Course",
  "Appetizer",
  "Pasta",
  "Steak",
  "Seafood",
  "Salad",
  "Dessert",
  "Bakery",
  "Beverage",
];

const UNITS = ["g", "kg", "ml", "L", "tbsp", "tsp", "pcs", "pack", "can"];

function RecipeBuilderInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const { ingredients, recipes, refreshCatalog, showToast } = useApp();

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Main Course");
  const [sellingPrice, setSellingPrice] = useState("350");
  const [targetCostPercent, setTargetCostPercent] = useState("30");
  const [unitsSold, setUnitsSold] = useState("150");
  const [rows, setRows] = useState<IngredientRow[]>([
    { key: "row_1", ingredientId: "", quantity: "100", unit: "g" },
  ]);
  const [saving, setSaving] = useState(false);

  // Pre-fill when editing existing recipe
  useEffect(() => {
    if (!editId) return;
    const existing = recipes.find((r) => r.id === editId);
    if (existing) {
      setName(existing.name);
      setCategory(existing.category);
      setSellingPrice(String(existing.sellingPrice));
      setTargetCostPercent(String(existing.targetCostPercent ?? 30));
      setUnitsSold(String(existing.unitsSoldMonthly));
      setRows(
        existing.items.map((it, i) => ({
          key: `edit_${i}_${it.ingredientId}`,
          ingredientId: it.ingredientId,
          quantity: String(it.quantityUsed),
          unit: it.unit,
        }))
      );
    }
  }, [editId, recipes]);

  const ingMap = useMemo(() => {
    const m = new Map(ingredients.map((i) => [i.id, i]));
    return m;
  }, [ingredients]);

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const ing = ingMap.get(row.ingredientId);
      const qty = parseFloat(row.quantity) || 0;
      const cost = ing
        ? calculateLineCostClient(
            ing.costPerBaseUnit,
            qty,
            row.unit,
            ing.yieldPercent
          )
        : 0;
      return { ...row, ing, qty, cost };
    });
  }, [rows, ingMap]);

  const totalCost = computedRows.reduce((s, r) => s + r.cost, 0);
  const priceNum = parseFloat(sellingPrice) || 0;
  const targetPctNum = Math.min(80, Math.max(5, parseFloat(targetCostPercent) || 30));
  const volumeNum = parseInt(unitsSold, 10) || 0;
  const foodCostPct = priceNum > 0 ? (totalCost / priceNum) * 100 : 0;
  const margin = priceNum - totalCost;
  const monthlyProfit = margin * volumeNum;
  const suggestedPrice =
    totalCost > 0 ? Math.ceil(totalCost / (targetPctNum / 100) / 5) * 5 : 0;

  const isHealthy = foodCostPct <= targetPctNum;
  const isCaution = foodCostPct > targetPctNum && foodCostPct <= targetPctNum + 5;

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ingredientId: "",
        quantity: "50",
        unit: "g",
      },
    ]);
  };

  const updateRow = (key: string, patch: Partial<IngredientRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const removeRow = (key: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = computedRows
      .filter((r) => r.ingredientId && r.qty > 0)
      .map((r) => ({
        ingredientId: r.ingredientId,
        quantityUsed: r.qty,
        unit: r.unit,
      }));

    if (!name.trim()) {
      showToast("กรุณาระบุชื่อเมนูอาหาร", "warning");
      return;
    }
    if (priceNum <= 0) {
      showToast("กรุณาระบุราคาขายที่มากกว่า 0", "warning");
      return;
    }
    if (validItems.length === 0) {
      showToast("กรุณาเลือกวัตถุดิบอย่างน้อย 1 รายการ", "warning");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        sellingPrice: priceNum,
        targetCostPercent: targetPctNum,
        unitsSoldMonthly: volumeNum,
        items: validItems,
      };
      if (editId) {
        await api.updateRecipe(editId, payload);
        showToast(`อัปเดตสูตรอาหาร "${payload.name}" สำเร็จ!`, "success");
      } else {
        await api.createRecipe(payload);
        showToast(`บันทึกสูตรอาหาร "${payload.name}" เข้าสู่ระบบและ POS แล้ว!`, "success");
      }
      await refreshCatalog();
      router.push("/recipes");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "บันทึกสูตรไม่สำเร็จ",
        "danger"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/recipes" className="btn-ghost p-2">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <BlurText
              text={
                editId
                  ? "แก้ไขสูตรอาหาร & ต้นทุน (Edit Recipe)"
                  : "สร้างสูตรอาหาร & คำนวณต้นทุนสด (Live Recipe Builder)"
              }
              className="text-xl font-black text-white tracking-tight"
            />
            <p className="text-xs text-[#B19EEF]/75">
              คำนวณ Yield % และ Food Cost % ทันทีที่เพิ่มวัตถุดิบหรือปรับราคาขาย
            </p>
          </div>
        </div>
        <button type="submit" disabled={saving} className="btn-primary text-xs">
          <Save className="h-4 w-4" />
          {saving ? "กำลังบันทึก..." : "บันทึกสูตรอาหาร"}
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Recipe Form + Ingredients */}
        <div className="xl:col-span-7 space-y-5">
          {/* Basic Info */}
          <div className="glass-card p-5 space-y-4">
            <h2 className="text-base font-bold text-white">
              1. ข้อมูลพื้นฐานของเมนู
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  ชื่อเมนูอาหาร *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น Hokkaido Scallop Risotto with Truffle Oil"
                  className="input-dark"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  หมวดหมู่ (Category)
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="input-dark"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-slate-900">
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  ราคาขาย (บาท) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="input-dark"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  เป้าหมาย Food Cost % (Target)
                </label>
                <input
                  type="number"
                  min={5}
                  max={80}
                  step="0.5"
                  value={targetCostPercent}
                  onChange={(e) => setTargetCostPercent(e.target.value)}
                  className="input-dark"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  ยอดขายคาดการณ์ต่อเดือน (จาน/เดือน)
                </label>
                <input
                  type="number"
                  min={0}
                  value={unitsSold}
                  onChange={(e) => setUnitsSold(e.target.value)}
                  className="input-dark"
                />
              </div>
            </div>
          </div>

          {/* Ingredients BOM Builder */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  2. ส่วนผสมวัตถุดิบตามสูตร (Bill of Materials)
                </h2>
                <p className="text-xs text-slate-400">
                  ระบบจะคำนวณ Yield % อัตโนมัติจากฐานข้อมูลคลังวัตถุดิบ
                </p>
              </div>
              <button
                type="button"
                onClick={addRow}
                className="btn-ghost text-xs py-1.5 border-emerald-500/40 text-[#00F5A0]"
              >
                <Plus className="h-4 w-4" />
                เพิ่มวัตถุดิบ
              </button>
            </div>

            <div className="space-y-3">
              {computedRows.map((row, idx) => (
                <div
                  key={row.key}
                  className="rounded-xl bg-white/[0.03] border border-white/10 p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="md:col-span-6 flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-[11px] font-bold text-[#00F5A0]">
                      {idx + 1}
                    </span>
                    <select
                      value={row.ingredientId}
                      onChange={(e) => {
                        const ing = ingMap.get(e.target.value);
                        const defaultUnit =
                          ing?.purchaseUnit === "kg"
                            ? "g"
                            : ing?.purchaseUnit === "L"
                            ? "ml"
                            : ing?.purchaseUnit || "g";
                        updateRow(row.key, {
                          ingredientId: e.target.value,
                          unit: defaultUnit,
                        });
                      }}
                      className="input-dark py-2 text-xs"
                    >
                      <option value="" className="bg-slate-900">
                        -- เลือกวัตถุดิบ --
                      </option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id} className="bg-slate-900">
                          {ing.name} ({formatCurrency(ing.purchasePrice)}/{ing.purchaseQuantity}{ing.purchaseUnit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={row.quantity}
                      onChange={(e) =>
                        updateRow(row.key, { quantity: e.target.value })
                      }
                      placeholder="ปริมาณ"
                      className="input-dark py-2 text-xs"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <select
                      value={row.unit}
                      onChange={(e) =>
                        updateRow(row.key, { unit: e.target.value })
                      }
                      className="input-dark py-2 text-xs"
                    >
                      {(row.ing
                        ? getCompatibleUnitsClient(row.ing.purchaseUnit)
                        : UNITS
                      ).map((u) => (
                        <option key={u} value={u} className="bg-slate-900">
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-white">
                        {formatCurrency(row.cost, 2)}
                      </p>
                      <p className="text-[10px] text-slate-500">ต้นทุน</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      className="p-1.5 text-rose-400 hover:bg-rose-500/15 rounded-lg"
                      title="ลบแถวนี้"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Sticky Live Costing Preview Card */}
        <div
          className={`xl:col-span-5 glass-card p-6 sticky top-0 space-y-5 border ${
            isHealthy
              ? "border-emerald-500/40 shadow-glow"
              : isCaution
              ? "border-amber-500/40 shadow-glow-amber"
              : "border-rose-500/50 shadow-glow-rose"
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">
              คำนวณต้นทุนสด (Live Costing)
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold border ${
                isHealthy
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : isCaution
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                  : "bg-rose-500/15 border-rose-500/40 text-rose-300"
              }`}
            >
              {isHealthy ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Healthy Margin
                </>
              ) : isCaution ? (
                <>
                  <Info className="h-3.5 w-3.5" /> Caution Margin
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" /> High Food Cost Alert
                </>
              )}
            </span>
          </div>

          <p
            className={`rounded-xl px-4 py-3 text-xs border leading-relaxed ${
              isHealthy
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                : isCaution
                ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                : "bg-rose-500/10 border-rose-500/30 text-rose-200"
            }`}
          >
            {isHealthy
              ? `ต้นทุนอยู่ในเกณฑ์เป้าหมาย (≤ ${targetPctNum}%) อัตรากำไรขั้นต้นปลอดภัยสูง`
              : isCaution
              ? `ต้นทุนเริ่มเกินเป้าหมายเล็กน้อย (${targetPctNum}–${targetPctNum + 5}%) ควรควบคุมสเปกการตักในครัวอย่างเคร่งครัด`
              : `ต้นทุนพุ่งสูงเกินเกณฑ์มาตรฐาน (> ${targetPctNum + 5}%)! แนะนำปรับราคาขายตามราคาแนะนำด้านล่าง หรือลดสัดส่วนวัตถุดิบ`}
          </p>

          {/* Animated Gradient Food Cost Progress Bar */}
          <div>
            <div className="flex items-end justify-between mb-2">
              <span className="text-xs text-slate-400">Food Cost % ต่อจาน</span>
              <span
                className={`text-3xl font-black ${
                  isHealthy
                    ? "text-[#00F5A0]"
                    : isCaution
                    ? "text-amber-400"
                    : "text-rose-400"
                }`}
              >
                {formatPercent(foodCostPct)}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isHealthy
                    ? "bg-gradient-to-r from-emerald-500 to-[#00F5A0]"
                    : isCaution
                    ? "bg-gradient-to-r from-amber-500 to-yellow-400"
                    : "bg-gradient-to-r from-red-500 to-rose-400"
                }`}
                style={{ width: `${Math.min(100, Math.max(2, foodCostPct))}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>0%</span>
              <span>เป้าหมาย {targetPctNum}%</span>
              <span>เตือน {targetPctNum + 5}%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
              <p className="text-[11px] text-slate-400">ต้นทุนรวมต่อจาน</p>
              <p className="text-lg font-extrabold text-amber-300 mt-1">
                {formatCurrency(totalCost, 2)}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
              <p className="text-[11px] text-slate-400">กำไรขั้นต้น / จาน</p>
              <p
                className={`text-lg font-extrabold mt-1 ${
                  margin >= 0 ? "text-[#00F5A0]" : "text-rose-400"
                }`}
              >
                {formatCurrency(margin, 2)}
              </p>
            </div>
            <div className="col-span-2 rounded-xl bg-white/[0.04] border border-white/10 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">
                  กำไรคาดการณ์ต่อเดือน ({volumeNum} จาน)
                </p>
                <p className="text-xl font-black text-white mt-0.5">
                  {formatCurrency(monthlyProfit)}
                </p>
              </div>
              <Sparkles className="h-6 w-6 text-emerald-400" />
            </div>
          </div>

          {/* Suggested Price Assistant */}
          {suggestedPrice > 0 && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-sky-300">
                  ราคาขายแนะนำ (เพื่อให้ได้ Food Cost ≤ {targetPctNum}%)
                </p>
                <p className="text-xl font-black text-white mt-0.5">
                  {formatCurrency(suggestedPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSellingPrice(String(suggestedPrice))}
                className="rounded-xl bg-sky-400 px-3.5 py-2 text-xs font-extrabold text-[#0B0F19] hover:brightness-110 transition shrink-0"
              >
                ใช้ราคานี้เลย
              </button>
            </div>
          )}

          <button type="submit" disabled={saving} className="w-full btn-primary py-3">
            <Save className="h-4 w-4" />
            {saving ? "กำลังบันทึกสูตรอาหาร..." : "บันทึกสูตรอาหารลงระบบ"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function RecipeBuilderPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="glass-card p-10 text-center text-sm text-slate-400">
            กำลังโหลดเครื่องมือสร้างสูตรอาหาร...
          </div>
        }
      >
        <RecipeBuilderInner />
      </Suspense>
    </AppShell>
  );
}
