"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BlurText, SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import type { SimulationResult } from "@/types";

export default function WhatIfSimulationPage() {
  const { authVerified, role, ingredients } = useApp();
  const [adjustments, setAdjustments] = useState<Record<string, number>>({
    ing_1: 20, // Default demo shock: Salmon +20%
    ing_2: 15, // Wagyu +15%
  });
  const [threshold, setThreshold] = useState(35);
  const [search, setSearch] = useState("");
  const [showModifiedOnly, setShowModifiedOnly] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);

  const modifiedCount = useMemo(
    () => Object.values(adjustments).filter((v) => v !== 0).length,
    [adjustments]
  );

  const visibleIngredients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ingredients.filter((ing) => {
      if (showModifiedOnly && (adjustments[ing.id] ?? 0) === 0) return false;
      if (!q) return true;
      return (
        ing.name.toLowerCase().includes(q) ||
        ing.category.toLowerCase().includes(q)
      );
    });
  }, [ingredients, search, showModifiedOnly, adjustments]);

  useEffect(() => {
    if (!authVerified || role !== "manager") return;
    const activeAdjustments = Object.entries(adjustments)
      .filter(([, pct]) => pct !== 0)
      .map(([ingredientId, percentChange]) => ({ ingredientId, percentChange }));

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.simulateWhatIf({
          adjustments: activeAdjustments,
          targetCostThreshold: threshold,
        });
        setResult(res);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [authVerified, role, adjustments, threshold]);

  const setPct = (id: string, val: number) => {
    setAdjustments((prev) => ({ ...prev, [id]: val }));
  };

  const resetAll = () => {
    setAdjustments({});
  };

  const summary = result?.summary;
  const impactedOnly =
    result?.recipeComparisons.filter((r) => r.usedAdjustedIngredients.length > 0) ||
    [];

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="จำลองความผันผวนราคาต้นทุน (What-If Price Shock Simulator)"
              className="text-2xl font-black text-white tracking-tight"
            />
            <p className="text-xs text-[#B19EEF]/75 mt-1">
              ทดลองปรับราคาตลาดวัตถุดิบครบทั้ง {ingredients.length} รายการโดยไม่กระทบข้อมูลจริง เพื่อดูผลกระทบต่อกำไรรายเดือนและเมนูที่ทะลุเกณฑ์ {threshold}%
            </p>
          </div>
          <button onClick={resetAll} className="btn-ghost text-xs">
            <RotateCcw className="h-4 w-4" />
            รีเซ็ตค่าทั้งหมด (0%)
          </button>
        </div>

        {/* Summary Impact Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(82, 39, 255, 0.22)"
          >
            <p className="text-xs text-slate-400">ผลกระทบกำไรสุทธิต่อเดือน</p>
            <p
              className={`mt-2 text-2xl font-black flex items-center gap-1.5 ${
                (summary?.netProfitDifference ?? 0) < 0
                  ? "text-rose-400"
                  : (summary?.netProfitDifference ?? 0) > 0
                  ? "text-[#00F5A0]"
                  : "text-white"
              }`}
            >
              {(summary?.netProfitDifference ?? 0) < 0 ? (
                <TrendingDown className="h-5 w-5" />
              ) : (
                <TrendingUp className="h-5 w-5" />
              )}
              {summary
                ? `${summary.netProfitDifference >= 0 ? "+" : ""}${formatCurrency(
                    summary.netProfitDifference
                  )}`
                : "—"}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {loading ? "กำลังจำลอง..." : "คำนวณแบบ Real-Time ผ่าน FastAPI"}
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(177, 158, 239, 0.20)"
          >
            <p className="text-xs text-slate-400">Food Cost % ทั้งร้าน (เดิม → ใหม่)</p>
            <p className="mt-2 text-2xl font-black text-white">
              {summary
                ? `${summary.oldOverallCostPercentage.toFixed(1)}% → ${summary.newOverallCostPercentage.toFixed(1)}%`
                : "—"}
            </p>
            <p
              className={`text-[11px] mt-1 font-bold ${
                (summary?.costPercentageDifference ?? 0) > 0
                  ? "text-rose-400"
                  : "text-[#00F5A0]"
              }`}
            >
              เปลี่ยนแปลง{" "}
              {summary
                ? `${summary.costPercentageDifference >= 0 ? "+" : ""}${summary.costPercentageDifference.toFixed(2)}%`
                : "0%"}
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(245, 158, 11, 0.20)"
          >
            <p className="text-xs text-slate-400">เมนูที่ได้รับผลกระทบ</p>
            <p className="mt-2 text-2xl font-black text-amber-300">
              {summary?.impactedRecipesCount ?? 0} เมนู
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              ใช้วัตถุดิบที่กำลังจำลองราคา
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 border-rose-500/30"
            spotlightColor="rgba(244, 63, 94, 0.22)"
          >
            <p className="text-xs text-slate-400">เมนูทะลุเกณฑ์วิกฤตใหม่ (&gt;{threshold}%)</p>
            <p className="mt-2 text-2xl font-black text-rose-400">
              +{summary?.newlyCriticalRecipesCount ?? 0} เมนู
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              รวมเกินเกณฑ์ทั้งหมด {summary?.totalCriticalRecipesCount ?? 0} เมนู
            </p>
          </SpotlightCard>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Ingredient Price Shock Sliders */}
          <div className="xl:col-span-5 glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-white">
                  ตัวควบคุมจำลองราคาตลาด (%)
                </h2>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400">เพดานเตือน:</span>
                <select
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="rounded-lg bg-slate-800 border border-white/10 px-2 py-1 text-xs text-white"
                >
                  {[30, 32, 35, 40].map((t) => (
                    <option key={t} value={t}>
                      {t}%
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`ค้นหาวัตถุดิบทั้ง ${ingredients.length} รายการ...`}
                  className="input-dark pl-9 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowModifiedOnly((v) => !v)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition shrink-0 ${
                  showModifiedOnly
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                กำลังปรับ ({modifiedCount})
              </button>
            </div>

            <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
              {visibleIngredients.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  ไม่พบวัตถุดิบที่ตรงเงื่อนไขการค้นหา
                </p>
              ) : (
                visibleIngredients.map((ing) => {
                  const pct = adjustments[ing.id] ?? 0;
                  const simPrice = ing.purchasePrice * (1 + pct / 100);
                  const qtyUnitLabel = `${ing.purchaseQuantity} ${ing.purchaseUnit}`;
                  return (
                    <div
                      key={ing.id}
                      className={`rounded-xl p-3.5 border transition ${
                        pct !== 0
                          ? pct > 0
                            ? "bg-rose-500/10 border-rose-500/35"
                            : "bg-emerald-500/10 border-emerald-500/35"
                          : "bg-white/[0.02] border-white/[0.07]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {ing.name}
                        </span>
                        <span
                          className={`text-xs font-extrabold shrink-0 ${
                            pct > 0
                              ? "text-rose-400"
                              : pct < 0
                              ? "text-[#00F5A0]"
                              : "text-slate-400"
                          }`}
                        >
                          {pct > 0 ? `+${pct}%` : `${pct}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-40}
                        max={100}
                        step={5}
                        value={pct}
                        onChange={(e) => setPct(ing.id, Number(e.target.value))}
                        className="w-full accent-emerald-400 cursor-pointer"
                      />
                      <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                        <span>
                          เดิม: {formatCurrency(ing.purchasePrice)} / {qtyUnitLabel}
                        </span>
                        <span className="font-semibold text-slate-200">
                          จำลอง: {formatCurrency(simPrice)} / {qtyUnitLabel}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Impacted Recipes Comparison Table */}
          <div className="xl:col-span-7 glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10">
              <h2 className="text-sm font-bold text-white">
                ผลกระทบรายเมนู ({impactedOnly.length} เมนูที่ได้รับผลกระทบ)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                เปรียบเทียบต้นทุนและกำไรรายเดือนก่อน vs หลังจำลองราคา
              </p>
            </div>

            {impactedOnly.length === 0 ? (
              <div className="py-20 text-center text-sm text-slate-400">
                ลองเลื่อนแถบปรับราคาวัตถุดิบทางซ้าย เพื่อดูผลกระทบแบบ Real-Time
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/[0.03] text-slate-400 text-[11px]">
                    <tr>
                      <th className="px-4 py-3">เมนูอาหาร</th>
                      <th className="px-3 py-3 text-right">ต้นทุนเดิม → ใหม่</th>
                      <th className="px-3 py-3 text-right">Food Cost %</th>
                      <th className="px-4 py-3 text-right">กำไร/เดือนที่เปลี่ยน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {impactedOnly.map((r) => (
                      <tr
                        key={r.recipeId}
                        className={r.becameCritical ? "bg-rose-500/10" : ""}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {r.becameCritical && (
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                            )}
                            <span className="font-bold text-slate-100">
                              {r.recipeName}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-400 mt-0.5">
                            กระทบจาก: {r.usedAdjustedIngredients.join(", ")}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <span className="text-slate-400">
                            {formatCurrency(r.oldCost, 1)}
                          </span>{" "}
                          →{" "}
                          <span className="font-bold text-white">
                            {formatCurrency(r.newCost, 1)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap font-bold">
                          <span className="text-slate-400">
                            {formatPercent(r.oldFoodCostPercentage)}
                          </span>{" "}
                          →{" "}
                          <span
                            className={
                              r.isOverThreshold ? "text-rose-400" : "text-emerald-400"
                            }
                          >
                            {formatPercent(r.newFoodCostPercentage)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-extrabold whitespace-nowrap ${
                            r.monthlyProfitDifference < 0
                              ? "text-rose-400"
                              : "text-[#00F5A0]"
                          }`}
                        >
                          {r.monthlyProfitDifference >= 0 ? "+" : ""}
                          {formatCurrency(r.monthlyProfitDifference)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
