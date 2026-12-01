"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  History,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { Ingredient } from "@/types";

const ING_CATEGORIES = [
  "Meat",
  "Seafood",
  "Dairy",
  "Produce",
  "Dry Goods",
  "Specialty",
  "Oil & Condiments",
  "Bakery",
  "Beverage",
];

export default function IngredientsPage() {
  const { ingredients, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [restockTarget, setRestockTarget] = useState<Ingredient | null>(null);
  const [restockAmount, setRestockAmount] = useState("10");
  const [restockRef, setRestockRef] = useState("");
  const [restockNote, setRestockNote] = useState("");

  // Add / Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [formState, setFormState] = useState({
    name: "",
    category: "Specialty",
    purchasePrice: "300",
    purchaseQuantity: "1",
    purchaseUnit: "kg",
    yieldPercent: "100",
    currentStock: "20",
    minStockAlert: "5",
    supplier: "General Supplier",
  });

  const criticalItems = ingredients.filter((i) => i.isCriticalStock || i.isLowStock);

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
    setFormState({
      name: "",
      category: "Specialty",
      purchasePrice: "300",
      purchaseQuantity: "1",
      purchaseUnit: "kg",
      yieldPercent: "100",
      currentStock: "20",
      minStockAlert: "5",
      supplier: "Gourmet Supplier",
    });
    setFormOpen(true);
  };

  const openEditModal = (ing: Ingredient) => {
    setEditing(ing);
    setFormState({
      name: ing.name,
      category: ing.category,
      purchasePrice: String(ing.purchasePrice),
      purchaseQuantity: String(ing.purchaseQuantity),
      purchaseUnit: ing.purchaseUnit,
      yieldPercent: String(ing.yieldPercent),
      currentStock: String(ing.currentStock),
      minStockAlert: String(ing.minStockAlert),
      supplier: ing.supplier,
    });
    setFormOpen(true);
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formState.name.trim(),
        category: formState.category,
        purchasePrice: parseFloat(formState.purchasePrice) || 1,
        purchaseQuantity: parseFloat(formState.purchaseQuantity) || 1,
        purchaseUnit: formState.purchaseUnit,
        yieldPercent: parseFloat(formState.yieldPercent) || 100,
        currentStock: parseFloat(formState.currentStock) || 0,
        minStockAlert: parseFloat(formState.minStockAlert) || 5,
        supplier: formState.supplier.trim(),
      };
      if (editing) {
        await api.updateIngredient(editing.id, payload);
        showToast(`อัปเดตวัตถุดิบ "${payload.name}" เรียบร้อย`, "success");
      } else {
        await api.createIngredient(payload);
        showToast(`เพิ่มวัตถุดิบ "${payload.name}" เข้าคลังแล้ว`, "success");
      }
      setFormOpen(false);
      await refreshCatalog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ", "danger");
    }
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const amt = parseFloat(restockAmount) || 0;
    if (amt <= 0) return;
    try {
      await api.restockIngredient(restockTarget.id, amt, {
        referenceCode: restockRef || undefined,
        note: restockNote || undefined,
      });
      showToast(
        `เติมสต็อก ${restockTarget.name} +${amt} ${restockTarget.purchaseUnit} สำเร็จ!`,
        "success"
      );
      setRestockTarget(null);
      setRestockRef("");
      setRestockNote("");
      await refreshCatalog();
    } catch {
      showToast("เติมสต็อกไม่สำเร็จ", "danger");
    }
  };

  const handleDelete = async (ing: Ingredient) => {
    if (!confirm(`ยืนยันลบวัตถุดิบ "${ing.name}" ออกจากคลัง?`)) return;
    try {
      await api.deleteIngredient(ing.id);
      await refreshCatalog();
      showToast(`ลบ "${ing.name}" ออกจากคลังแล้ว`, "info");
    } catch {
      showToast("ไม่สามารถลบวัตถุดิบนี้ได้", "danger");
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-white">
              คลังวัตถุดิบ & Yield Management (Inventory)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              ทั้งหมด {ingredients.length} รายการ • ตัดสต็อกอัตโนมัติทุกครั้งที่มีออเดอร์จาก POS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/stock-movements" className="btn-ghost text-xs">
              <History className="h-4 w-4 text-emerald-400" />
              ประวัติเข้า-ออกคลัง
            </Link>
            <button onClick={openAddModal} className="btn-primary text-xs">
              <Plus className="h-4 w-4" />
              เพิ่มวัตถุดิบใหม่
            </button>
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
            {["All", ...ING_CATEGORIES].map((cat) => (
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
                      <p className="text-[11px] text-slate-500">{ing.supplier}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                        {ing.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-200 font-semibold">
                      {formatCurrency(ing.purchasePrice)} / {ing.purchaseQuantity}{" "}
                      {ing.purchaseUnit}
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
                          onClick={() => {
                            setRestockTarget(ing);
                            setRestockAmount(
                              ing.purchaseUnit === "g" ? "500" : "10"
                            );
                            setRestockRef("");
                            setRestockNote("");
                          }}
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

      {/* Quick Restock Modal */}
      {restockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setRestockTarget(null)}
        >
          <form
            onSubmit={handleRestock}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Package className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">เติมสต็อกวัตถุดิบ</h3>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              <strong>{restockTarget.name}</strong> (คงเหลือปัจจุบัน{" "}
              <span className="text-amber-300 font-bold">
                {restockTarget.currentStock} {restockTarget.purchaseUnit}
              </span>
              )
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                จำนวนที่ต้องการเติมเพิ่ม ({restockTarget.purchaseUnit})
              </label>
              <input
                type="number"
                step="any"
                min={0.1}
                value={restockAmount}
                onChange={(e) => setRestockAmount(e.target.value)}
                className="input-dark"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                เลขที่อ้างอิง / ใบส่งของ (PO) (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={restockRef}
                onChange={(e) => setRestockRef(e.target.value)}
                placeholder="เช่น PO-2026-015"
                className="input-dark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                หมายเหตุการรับเข้า (Audit Log)
              </label>
              <input
                type="text"
                value={restockNote}
                onChange={(e) => setRestockNote(e.target.value)}
                placeholder="เช่น รับของรอบเช้าจากซัพพลายเออร์"
                className="input-dark"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="btn-ghost text-xs"
              >
                ยกเลิก
              </button>
              <button type="submit" className="btn-primary text-xs">
                ยืนยันเติมสต็อก
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add/Edit Ingredient Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSaveIngredient}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                {editing ? "แก้ไขวัตถุดิบ" : "เพิ่มวัตถุดิบใหม่เข้าคลัง"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">ชื่อวัตถุดิบ *</label>
                <input
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">หมวดหมู่</label>
                <select
                  value={formState.category}
                  onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                  className="input-dark"
                >
                  {ING_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-slate-900">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">ซัพพลายเออร์</label>
                <input
                  value={formState.supplier}
                  onChange={(e) => setFormState({ ...formState, supplier: e.target.value })}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">ราคาซื้อ (บาท)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={formState.purchasePrice}
                  onChange={(e) => setFormState({ ...formState, purchasePrice: e.target.value })}
                  className="input-dark"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">ปริมาณซื้อ</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.purchaseQuantity}
                    onChange={(e) =>
                      setFormState({ ...formState, purchaseQuantity: e.target.value })
                    }
                    className="input-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">หน่วย</label>
                  <select
                    value={formState.purchaseUnit}
                    onChange={(e) =>
                      setFormState({ ...formState, purchaseUnit: e.target.value })
                    }
                    className="input-dark"
                  >
                    {["kg", "g", "L", "ml", "pcs", "pack", "can"].map((u) => (
                      <option key={u} value={u} className="bg-slate-900">
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Yield % (1–100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formState.yieldPercent}
                  onChange={(e) => setFormState({ ...formState, yieldPercent: e.target.value })}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">สต็อกคงเหลือ</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={formState.currentStock}
                  onChange={(e) => setFormState({ ...formState, currentStock: e.target.value })}
                  className="input-dark"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="btn-ghost text-xs"
              >
                ยกเลิก
              </button>
              <button type="submit" className="btn-primary text-xs">
                บันทึกข้อมูล
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
