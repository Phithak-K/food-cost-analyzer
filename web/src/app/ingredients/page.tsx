"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  History,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmDialogModal } from "@/components/ConfirmDialogModal";
import {
  INGREDIENT_CATEGORIES,
  IngredientFormModal,
} from "@/components/IngredientFormModal";
import { RestockIngredientModal } from "@/components/RestockIngredientModal";
import { SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { Ingredient } from "@/types";

type StockFilter = "ALL" | "ALERT" | "CRITICAL" | "LOW" | "OK";
type IngredientSort = "URGENCY" | "NAME" | "PRICE_DESC" | "STOCK_ASC";

export default function IngredientsPage() {
  const { ingredients, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [stockFilter, setStockFilter] = useState<StockFilter>("ALL");
  const [sortBy, setSortBy] = useState<IngredientSort>("URGENCY");
  const [restockTarget, setRestockTarget] = useState<Ingredient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);

  const stats = useMemo(() => {
    let critical = 0;
    let lowOnly = 0;
    let totalValue = 0;
    for (const ing of ingredients) {
      if (ing.isCriticalStock) critical += 1;
      else if (ing.isLowStock) lowOnly += 1;
      const unitPrice =
        ing.purchaseQuantity > 0
          ? ing.purchasePrice / ing.purchaseQuantity
          : ing.purchasePrice;
      totalValue += Math.max(0, ing.currentStock) * unitPrice;
    }
    return {
      total: ingredients.length,
      critical,
      lowOnly,
      alertTotal: critical + lowOnly,
      totalValue,
    };
  }, [ingredients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ingredients.filter((i) => {
      const matchCat = category === "All" || i.category === category;
      const matchStock =
        stockFilter === "ALL"
          ? true
          : stockFilter === "ALERT"
          ? i.isCriticalStock || i.isLowStock
          : stockFilter === "CRITICAL"
          ? i.isCriticalStock
          : stockFilter === "LOW"
          ? i.isLowStock && !i.isCriticalStock
          : !i.isCriticalStock && !i.isLowStock;
      const matchQuery =
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.supplier.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q);
      return matchCat && matchStock && matchQuery;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "NAME") return a.name.localeCompare(b.name);
      if (sortBy === "PRICE_DESC") return b.purchasePrice - a.purchasePrice;
      if (sortBy === "STOCK_ASC") return a.currentStock - b.currentStock;
      const rank = (x: Ingredient) =>
        x.isCriticalStock ? 0 : x.isLowStock ? 1 : 2;
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      const ratioA = a.minStockAlert > 0 ? a.currentStock / a.minStockAlert : 99;
      const ratioB = b.minStockAlert > 0 ? b.currentStock / b.minStockAlert : 99;
      return ratioA - ratioB;
    });
  }, [ingredients, category, stockFilter, search, sortBy]);

  const openAddModal = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEditModal = (ing: Ingredient) => {
    setEditing(ing);
    setFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteIngredient(deleteTarget.id);
      await refreshCatalog();
      showToast(`ลบ "${deleteTarget.name}" ออกจากคลังแล้ว`, "info");
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "ไม่สามารถลบวัตถุดิบนี้ได้",
        "danger"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              คลังวัตถุดิบ & Yield Management (Inventory)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              คลิกการ์ดสถานะด้านล่างเพื่อกรองวัตถุดิบที่ต้องเติมด่วนได้ทันที • ตัดสต็อกความละเอียด 1 กรัม
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/stock-movements" className="btn-ghost text-xs">
              <History className="h-4 w-4 text-slate-400" />
              ประวัติเข้า-ออกคลัง
            </Link>
            <button type="button" onClick={openAddModal} className="btn-primary text-xs">
              <Plus className="h-4 w-4" />
              เพิ่มวัตถุดิบใหม่
            </button>
          </div>
        </div>

        {/* Interactive Summary KPI Strip */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setStockFilter("ALL")}
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                stockFilter === "ALL" ? "border-[#B19EEF]/60" : ""
              }`}
              spotlightColor="rgba(82, 39, 255, 0.2)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>วัตถุดิบทั้งหมด</span>
                <Package className="h-4 w-4 text-[#B19EEF]" />
              </div>
              <p className="mt-2 text-2xl font-black text-white tabular-nums">
                {stats.total} รายการ
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                กำลังแสดง {filtered.length} รายการ
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() =>
              setStockFilter(stockFilter === "CRITICAL" ? "ALL" : "CRITICAL")
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                stockFilter === "CRITICAL"
                  ? "border-rose-400/75 shadow-glow-rose"
                  : "border-rose-500/30"
              }`}
              spotlightColor="rgba(244, 63, 94, 0.22)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>วิกฤต (Critical Low)</span>
                <AlertOctagon className="h-4 w-4 text-rose-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-rose-400 tabular-nums">
                {stats.critical} รายการ
              </p>
              <p className="text-[11px] text-rose-300/80 mt-0.5">
                คลิกเพื่อกรองเฉพาะต้องเติมด่วน
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() =>
              setStockFilter(stockFilter === "LOW" ? "ALL" : "LOW")
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                stockFilter === "LOW"
                  ? "border-amber-400/75 shadow-glow-amber"
                  : "border-amber-500/30"
              }`}
              spotlightColor="rgba(245, 158, 11, 0.22)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>ใกล้หมด (Low Stock)</span>
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-amber-300 tabular-nums">
                {stats.lowOnly} รายการ
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                ต่ำกว่า Min Threshold
              </p>
            </SpotlightCard>
          </button>

          <SpotlightCard
            className="p-4 h-full border-emerald-500/25"
            spotlightColor="rgba(0, 245, 160, 0.18)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>มูลค่าสต็อกคงเหลือรวม</span>
              <Wallet className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2 text-2xl font-black text-[#00F5A0] tabular-nums">
              {formatCurrency(stats.totalValue)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              คำนวณตามราคาซื้อล่าสุด
            </p>
          </SpotlightCard>
        </div>

        {/* Unified Filter & Search Toolbar */}
        <div className="glass-card p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Quick Stock Status Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "ALL" as const, label: `ทั้งหมด (${stats.total})` },
                {
                  key: "ALERT" as const,
                  label: `⚠️ ต้องเติม/ต่ำกว่าเกณฑ์ (${stats.alertTotal})`,
                },
                {
                  key: "OK" as const,
                  label: `ปกติ (${stats.total - stats.alertTotal})`,
                },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStockFilter(st.key)}
                  className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                    stockFilter === st.key
                      ? "bg-[#5227FF]/25 border-[#B19EEF]/60 text-white"
                      : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาวัตถุดิบ / ซัพพลายเออร์..."
                  className="input-dark pl-9 py-1.5 text-xs"
                />
              </div>
              <div className="relative shrink-0">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B19EEF]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as IngredientSort)}
                  aria-label="เรียงลำดับวัตถุดิบ"
                  className="rounded-xl bg-[#130B28] border border-[#B19EEF]/25 pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-200 focus:outline-none focus:border-violet-400"
                >
                  <option value="URGENCY">วิกฤต/ใกล้หมดก่อน</option>
                  <option value="STOCK_ASC">สต็อกน้อยสุดก่อน</option>
                  <option value="PRICE_DESC">ราคาซื้อสูงสุด</option>
                  <option value="NAME">ชื่อ A–Z</option>
                </select>
              </div>
            </div>
          </div>

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {["All", ...INGREDIENT_CATEGORIES].map((cat) => (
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

        {/* Ingredients Sticky-Header Table */}
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto max-h-[calc(100vh-320px)] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#120A24] text-slate-300 uppercase text-[11px] border-b border-[#B19EEF]/15">
                <tr>
                  <th className="px-5 py-3">วัตถุดิบ / ซัพพลายเออร์</th>
                  <th className="px-4 py-3">หมวดหมู่</th>
                  <th className="px-4 py-3 text-right">ราคาซื้อ</th>
                  <th className="px-4 py-3 text-right">Yield %</th>
                  <th className="px-4 py-3 text-right">สต็อกคงเหลือ / ขั้นต่ำ</th>
                  <th className="px-4 py-3">สถานะ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-slate-400"
                    >
                      ไม่พบวัตถุดิบที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  filtered.map((ing) => {
                    const ratio =
                      ing.minStockAlert > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (ing.currentStock / (ing.minStockAlert * 2.5)) *
                                100
                            )
                          )
                        : 100;
                    const barColor = ing.isCriticalStock
                      ? "bg-rose-400"
                      : ing.isLowStock
                      ? "bg-amber-400"
                      : "bg-[#00F5A0]";

                    return (
                      <tr
                        key={ing.id}
                        className={`hover:bg-white/[0.03] transition ${
                          ing.isCriticalStock ? "bg-rose-500/[0.05]" : ""
                        }`}
                      >
                        <td className="px-5 py-3">
                          <p className="font-bold text-slate-100">{ing.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {ing.supplier}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                            {ing.category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-200 font-semibold whitespace-nowrap">
                          {formatCurrency(ing.purchasePrice)} /{" "}
                          {ing.purchaseQuantity} {ing.purchaseUnit}
                        </td>
                        <td className="px-4 py-3 text-right text-sky-300 font-semibold">
                          {ing.yieldPercent}%
                        </td>
                        <td className="px-4 py-3 text-right">
                          <p
                            className={`font-extrabold ${
                              ing.isCriticalStock
                                ? "text-rose-400"
                                : ing.isLowStock
                                ? "text-amber-400"
                                : "text-[#00F5A0]"
                            }`}
                          >
                            {ing.currentStock} {ing.purchaseUnit}
                          </p>
                          <div className="mt-1 flex items-center justify-end gap-1.5">
                            <div className="h-1 w-16 rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.max(6, ratio)}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-slate-500">
                              min {ing.minStockAlert}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {ing.isCriticalStock ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/45 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-300">
                              <AlertTriangle className="h-3 w-3" /> Critical
                            </span>
                          ) : ing.isLowStock ? (
                            <span className="inline-flex rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> ปกติ
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setRestockTarget(ing)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-[#00F5A0] hover:bg-emerald-500/25 transition"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              เติมสต็อก
                            </button>
                            <button
                              onClick={() => openEditModal(ing)}
                              className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"
                              title="แก้ไขวัตถุดิบ"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(ing)}
                              className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/15"
                              title="ลบวัตถุดิบ"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <RestockIngredientModal
        target={restockTarget}
        onClose={() => setRestockTarget(null)}
        onSuccess={async (msg) => {
          showToast(msg, "success");
          await refreshCatalog();
        }}
        onError={(msg) => showToast(msg, "danger")}
      />

      <IngredientFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSuccess={async (msg) => {
          showToast(msg, "success");
          await refreshCatalog();
        }}
        onError={(msg) => showToast(msg, "danger")}
      />

      <ConfirmDialogModal
        open={deleteTarget !== null}
        title="ยืนยันการลบวัตถุดิบ"
        description={
          deleteTarget
            ? `ต้องการลบ "${deleteTarget.name}" ออกจากคลังวัตถุดิบใช่หรือไม่? (หากวัตถุดิบนี้ยังถูกใช้อยู่ในสูตรอาหาร ระบบจะป้องกันการลบอัตโนมัติ)`
            : ""
        }
        confirmLabel="ลบวัตถุดิบ"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
