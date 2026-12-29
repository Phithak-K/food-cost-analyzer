"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  LayoutGrid,
  List,
  Pencil,
  Percent,
  PlusCircle,
  Search,
  Trash2,
  UtensilsCrossed,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmDialogModal } from "@/components/ConfirmDialogModal";
import { SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/formatters";

type RecipeFilterMode = "ALL" | "OVER_TARGET" | "OUT_OF_STOCK";
type RecipeSort = "FC_DESC" | "MARGIN_DESC" | "UNITS_DESC" | "NAME";

export default function RecipesPage() {
  const { recipes, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [filterMode, setFilterMode] = useState<RecipeFilterMode>("ALL");
  const [sortBy, setSortBy] = useState<RecipeSort>("FC_DESC");
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const categories = useMemo(() => {
    const s = new Set<string>(["All"]);
    recipes.forEach((r) => s.add(r.category));
    return Array.from(s);
  }, [recipes]);

  const stats = useMemo(() => {
    const cookable = recipes.filter((r) => r.canCook).length;
    const outOfStock = recipes.length - cookable;
    const overTarget = recipes.filter((r) => r.isOverTarget).length;
    return { total: recipes.length, cookable, outOfStock, overTarget };
  }, [recipes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = recipes.filter((r) => {
      if (filterMode === "OVER_TARGET" && !r.isOverTarget) return false;
      if (filterMode === "OUT_OF_STOCK" && r.canCook) return false;
      const matchCat = category === "All" || r.category === category;
      return (
        matchCat &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "FC_DESC") return b.foodCostPercentage - a.foodCostPercentage;
      if (sortBy === "MARGIN_DESC")
        return b.contributionMargin - a.contributionMargin;
      if (sortBy === "UNITS_DESC") return b.unitsSoldMonthly - a.unitsSoldMonthly;
      return a.name.localeCompare(b.name);
    });
  }, [recipes, category, search, filterMode, sortBy]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteRecipe(deleteTarget.id);
      await refreshCatalog();
      showToast(`ลบสูตรอาหาร "${deleteTarget.name}" เรียบร้อยแล้ว`, "info");
      setDeleteTarget(null);
    } catch {
      showToast(
        "ไม่สามารถลบสูตรอาหารนี้ได้ (อาจมีประวัติการขายผูกอยู่)",
        "danger"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              สูตรอาหารและต้นทุนมาตรฐาน (Recipes & BOM)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              จัดการสูตรอาหารทั้ง {recipes.length} เมนู สลับมุมมองการ์ด/ตาราง และเรียงดูเมนูต้นทุนสูงได้ทันที
            </p>
          </div>
          <Link href="/recipes/builder" className="btn-primary text-xs">
            <PlusCircle className="h-4 w-4" />
            สร้างสูตรอาหารใหม่ (Recipe Builder)
          </Link>
        </div>

        {/* Interactive Summary KPI Strip */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterMode("ALL")}
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                filterMode === "ALL" ? "border-[#B19EEF]/60" : ""
              }`}
              spotlightColor="rgba(82, 39, 255, 0.2)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>เมนูทั้งหมด</span>
                <UtensilsCrossed className="h-4 w-4 text-[#B19EEF]" />
              </div>
              <p className="mt-2 text-2xl font-black text-white tabular-nums">
                {stats.total} เมนู
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                แสดงผล {filtered.length} เมนู
              </p>
            </SpotlightCard>
          </button>

          <SpotlightCard
            className="p-4 h-full border-emerald-500/25"
            spotlightColor="rgba(0, 245, 160, 0.18)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>พร้อมขาย (In Stock)</span>
              <CheckCircle2 className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2 text-2xl font-black text-[#00F5A0] tabular-nums">
              {stats.cookable} เมนู
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              วัตถุดิบเพียงพอตามสูตร BOM
            </p>
          </SpotlightCard>

          <button
            type="button"
            onClick={() =>
              setFilterMode(
                filterMode === "OVER_TARGET" ? "ALL" : "OVER_TARGET"
              )
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                filterMode === "OVER_TARGET"
                  ? "border-amber-400/75 shadow-glow-amber"
                  : "border-amber-500/30"
              }`}
              spotlightColor="rgba(245, 158, 11, 0.22)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>เกินเป้า Food Cost %</span>
                <Percent className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-amber-300 tabular-nums">
                {stats.overTarget} เมนู
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                คลิกเพื่อตรวจสูตรที่ต้องปรับราคา/ปริมาณ
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() =>
              setFilterMode(
                filterMode === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK"
              )
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                filterMode === "OUT_OF_STOCK"
                  ? "border-rose-400/75 shadow-glow-rose"
                  : "border-rose-500/30"
              }`}
              spotlightColor="rgba(244, 63, 94, 0.22)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>วัตถุดิบหมด (Out of Stock)</span>
                <AlertTriangle className="h-4 w-4 text-rose-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-rose-400 tabular-nums">
                {stats.outOfStock} เมนู
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                คลิกเพื่อดูเมนูที่ต้องเติมสต็อก
              </p>
            </SpotlightCard>
          </button>
        </div>

        {/* Search, Sort, View Toggle & Category Toolbar */}
        <div className="glass-card p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px] sm:max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อเมนูหรือหมวดอาหาร..."
                className="input-dark pl-10 py-1.5 text-xs"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B19EEF]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RecipeSort)}
                  aria-label="เรียงลำดับเมนู"
                  className="rounded-xl bg-[#130B28] border border-[#B19EEF]/25 pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-200 focus:outline-none focus:border-violet-400"
                >
                  <option value="FC_DESC">Food Cost % สูงสุดก่อน</option>
                  <option value="MARGIN_DESC">กำไร/จาน สูงสุดก่อน</option>
                  <option value="UNITS_DESC">ขายดีสุด (จาน/เดือน)</option>
                  <option value="NAME">ชื่อเมนู A–Z</option>
                </select>
              </div>

              {/* Grid / Table View Switcher */}
              <div className="inline-flex items-center rounded-xl bg-[#0D071D] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode("GRID")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    viewMode === "GRID"
                      ? "bg-[#5227FF]/30 text-white border border-[#B19EEF]/40"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  การ์ด
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TABLE")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    viewMode === "TABLE"
                      ? "bg-[#5227FF]/30 text-white border border-[#B19EEF]/40"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  ตาราง
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                  category === cat
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Recipes Content: Grid OR Compact Table */}
        {filtered.length === 0 ? (
          <div className="glass-card py-14 text-center text-sm text-slate-400">
            ไม่พบสูตรอาหารที่ตรงกับตัวกรองที่เลือก
          </div>
        ) : viewMode === "TABLE" ? (
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto max-h-[calc(100vh-320px)] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[#120A24] text-slate-300 uppercase text-[11px] border-b border-[#B19EEF]/15">
                  <tr>
                    <th className="px-5 py-3">ชื่อเมนู / หมวดหมู่</th>
                    <th className="px-4 py-3 text-right">ราคาขาย</th>
                    <th className="px-4 py-3 text-right">ต้นทุน BOM</th>
                    <th className="px-4 py-3 text-right">Food Cost %</th>
                    <th className="px-4 py-3 text-right">กำไร/จาน</th>
                    <th className="px-4 py-3 text-right">ขาย/เดือน</th>
                    <th className="px-4 py-3">สต็อก</th>
                    <th className="px-5 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filtered.map((recipe) => {
                    const fcColor = !recipe.isOverTarget
                      ? "text-emerald-400"
                      : recipe.foodCostPercentage <= recipe.targetCostPercent + 5
                      ? "text-amber-400"
                      : "text-rose-400";
                    return (
                      <tr
                        key={recipe.id}
                        className="hover:bg-white/[0.03] transition"
                      >
                        <td className="px-5 py-3">
                          <p className="font-bold text-white">{recipe.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {recipe.category} • {recipe.items.length} วัตถุดิบ
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-100">
                          {formatCurrency(recipe.sellingPrice)}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-300 font-semibold">
                          {formatCurrency(recipe.totalCost, 1)}
                        </td>
                        <td className={`px-4 py-3 text-right font-extrabold ${fcColor}`}>
                          {formatPercent(recipe.foodCostPercentage)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#00F5A0]">
                          {formatCurrency(recipe.contributionMargin)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {recipe.unitsSoldMonthly}
                        </td>
                        <td className="px-4 py-3">
                          {!recipe.canCook ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-300">
                              หมด
                            </span>
                          ) : recipe.maxPortionsAvailable <= 3 ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                              เหลือ {recipe.maxPortionsAvailable}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              พร้อมขาย ({recipe.maxPortionsAvailable})
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/recipes/builder?id=${recipe.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-[#00F5A0] transition"
                            >
                              <Pencil className="h-3 w-3" />
                              แก้ไข
                            </Link>
                            <button
                              onClick={() =>
                                setDeleteTarget({
                                  id: recipe.id,
                                  name: recipe.name,
                                })
                              }
                              className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/15 transition"
                              title="ลบสูตร"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((recipe) => {
              const fcColor = !recipe.isOverTarget
                ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/35"
                : recipe.foodCostPercentage <= recipe.targetCostPercent + 5
                ? "text-amber-400 bg-amber-500/15 border-amber-500/35"
                : "text-rose-400 bg-rose-500/15 border-rose-500/35";
              const visibleItems = recipe.items.slice(0, 4);
              const extraCount = recipe.items.length - visibleItems.length;

              return (
                <div
                  key={recipe.id}
                  className="glass-card glass-card-hover p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="rounded-md bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                        {recipe.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!recipe.canCook ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-400">
                            <AlertTriangle className="h-3 w-3" /> Out of Stock
                          </span>
                        ) : recipe.maxPortionsAvailable <= 3 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                            <Zap className="h-3 w-3" /> เหลือ{" "}
                            {recipe.maxPortionsAvailable} ที่
                          </span>
                        ) : null}
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${fcColor}`}
                        >
                          FC {formatPercent(recipe.foodCostPercentage)}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-white leading-snug line-clamp-2">
                      {recipe.name}
                    </h3>

                    {/* Balanced Ingredient Tags (max 4 + overflow count) */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {visibleItems.map((it) => (
                        <span
                          key={it.ingredientId}
                          className="rounded-lg bg-slate-900/80 border border-white/[0.06] px-2 py-0.5 text-[10.5px] text-slate-300"
                        >
                          {it.name.split("(")[0].trim()} • {it.quantityUsed}
                          {it.unit}
                        </span>
                      ))}
                      {extraCount > 0 && (
                        <span className="rounded-lg bg-[#5227FF]/20 border border-[#B19EEF]/25 px-2 py-0.5 text-[10.5px] font-semibold text-[#B19EEF]">
                          +{extraCount} รายการ
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 text-center">
                      <div>
                        <p className="text-[10px] text-slate-400">ราคาขาย</p>
                        <p className="text-sm font-extrabold text-white mt-0.5">
                          {formatCurrency(recipe.sellingPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">ต้นทุน BOM</p>
                        <p className="text-sm font-bold text-amber-300 mt-0.5">
                          {formatCurrency(recipe.totalCost, 1)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">กำไร/จาน</p>
                        <p className="text-sm font-extrabold text-[#00F5A0] mt-0.5">
                          {formatCurrency(recipe.contributionMargin)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        ยอดขาย {recipe.unitsSoldMonthly} จาน/เดือน
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/recipes/builder?id=${recipe.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-[#00F5A0] transition"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          แก้ไข
                        </Link>
                        <button
                          onClick={() =>
                            setDeleteTarget({
                              id: recipe.id,
                              name: recipe.name,
                            })
                          }
                          className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/40 transition"
                          title="ลบสูตร"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ConfirmDialogModal
        open={deleteTarget !== null}
        title="ยืนยันการลบสูตรอาหาร"
        description={
          deleteTarget
            ? `ต้องการลบสูตรอาหาร "${deleteTarget.name}" ออกจากระบบใช่หรือไม่?`
            : ""
        }
        confirmLabel="ลบสูตรอาหาร"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
