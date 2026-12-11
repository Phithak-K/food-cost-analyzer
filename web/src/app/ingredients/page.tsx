"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  History,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  INGREDIENT_CATEGORIES,
  IngredientFormModal,
} from "@/components/IngredientFormModal";
import { RestockIngredientModal } from "@/components/RestockIngredientModal";
import { BlurText, StarBorder } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { Ingredient } from "@/types";

export default function IngredientsPage() {
  const { ingredients, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [restockTarget, setRestockTarget] = useState<Ingredient | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);

  const criticalItems = ingredients.filter(
    (i) => i.isCriticalStock || i.isLowStock
  );

  const filtered = useMemo(() => {
    return ingredients.filter((i) => {
      const matchCat = category === "All" || i.category === category;
      const q = search.trim().toLowerCase();
      return (
        matchCat &&
        (!q ||
          i.name.toLowerCase().includes(q) ||
          i.supplier.toLowerCase().includes(q))
      );
    });
  }, [ingredients, category, search]);

  const openAddModal = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEditModal = (ing: Ingredient) => {
    setEditing(ing);
    setFormOpen(true);
  };

  const handleDelete = async (ing: Ingredient) => {
    if (!confirm(`ยืนยันลบวัตถุดิบ "${ing.name}" ออกจากคลัง?`)) return;
    try {
      await api.deleteIngredient(ing.id);
      await refreshCatalog();
      showToast(`ลบ "${ing.name}" ออกจากคลังแล้ว`, "info");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "ไม่สามารถลบวัตถุดิบนี้ได้",
        "danger"
      );
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="คลังวัตถุดิบ & Yield Management (Inventory)"
              className="text-2xl font-black text-white tracking-tight"
            />
            <p className="text-xs text-[#B19EEF]/75 mt-0.5">
              ทั้งหมด {ingredients.length} รายการ • ตัดสต็อกอัตโนมัติทุกครั้งที่มีออเดอร์จาก POS (ความละเอียด 1 กรัม)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/stock-movements" className="btn-ghost text-xs">
              <History className="h-4 w-4 text-[#B19EEF]" />
              ประวัติเข้า-ออกคลัง
            </Link>
            <StarBorder onClick={openAddModal} color="#00F5A0">
              <Plus className="h-4 w-4 text-[#00F5A0]" />
              เพิ่มวัตถุดิบใหม่
            </StarBorder>
          </div>
        </div>

        {/* Critical Low Stock Highlight Banner */}
        {criticalItems.length > 0 && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-extrabold text-rose-300">
                  แจ้งเตือนสต็อกต่ำกว่าเกณฑ์ ({criticalItems.length} รายการ)
                </p>
                <p className="text-xs text-rose-200/80 mt-0.5">
                  {criticalItems
                    .map(
                      (i) =>
                        `${i.name.split("(")[0].trim()} (${i.currentStock} ${i.purchaseUnit})`
                    )
                    .join(" • ")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            {["All", ...INGREDIENT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                  category === cat
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาวัตถุดิบหรือซัพพลายเออร์..."
              className="input-dark pl-10 py-2"
            />
          </div>
        </div>

        {/* Ingredients Table */}
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3">วัตถุดิบ / ซัพพลายเออร์</th>
                  <th className="px-4 py-3">หมวดหมู่</th>
                  <th className="px-4 py-3 text-right">ราคาซื้อ</th>
                  <th className="px-4 py-3 text-right">Yield %</th>
                  <th className="px-4 py-3 text-right">สต็อกคงเหลือ</th>
                  <th className="px-4 py-3">สถานะ</th>
                  <th className="px-5 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((ing) => (
                  <tr
                    key={ing.id}
                    className={`hover:bg-white/[0.03] transition ${
                      ing.isCriticalStock ? "bg-rose-500/[0.05]" : ""
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-100">{ing.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {ing.supplier}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                        {ing.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-200 font-semibold">
                      {formatCurrency(ing.purchasePrice)} /{" "}
                      {ing.purchaseQuantity} {ing.purchaseUnit}
                    </td>
                    <td className="px-4 py-3.5 text-right text-sky-300 font-semibold">
                      {ing.yieldPercent}%
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-extrabold ${
                        ing.isCriticalStock
                          ? "text-rose-400"
                          : ing.isLowStock
                          ? "text-amber-400"
                          : "text-[#00F5A0]"
                      }`}
                    >
                      {ing.currentStock} {ing.purchaseUnit}
                    </td>
                    <td className="px-4 py-3.5">
                      {ing.isCriticalStock ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/45 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-300">
                          <AlertTriangle className="h-3 w-3" /> Critical Low
                        </span>
                      ) : ing.isLowStock ? (
                        <span className="inline-flex rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          ปกติ (In Stock)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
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
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(ing)}
                          className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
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
    </AppShell>
  );
}
