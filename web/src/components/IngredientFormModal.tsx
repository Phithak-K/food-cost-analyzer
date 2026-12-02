"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import type { Ingredient } from "@/types";

export const INGREDIENT_CATEGORIES = [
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

const PURCHASE_UNITS = ["kg", "g", "L", "ml", "pcs", "pack", "can"];

interface IngredientFormModalProps {
  open: boolean;
  editing: Ingredient | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const DEFAULT_FORM = {
  name: "",
  category: "Specialty",
  purchasePrice: "300",
  purchaseQuantity: "1",
  purchaseUnit: "kg",
  yieldPercent: "100",
  currentStock: "20",
  minStockAlert: "5",
  shelfLifeDays: "7",
  supplier: "Gourmet Supplier",
};

export function IngredientFormModal({
  open,
  editing,
  onClose,
  onSuccess,
  onError,
}: IngredientFormModalProps) {
  const [formState, setFormState] = useState(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setFormState({
        name: editing.name,
        category: editing.category,
        purchasePrice: String(editing.purchasePrice),
        purchaseQuantity: String(editing.purchaseQuantity),
        purchaseUnit: editing.purchaseUnit,
        yieldPercent: String(editing.yieldPercent),
        currentStock: String(editing.currentStock),
        minStockAlert: String(editing.minStockAlert),
        shelfLifeDays: String(editing.shelfLifeDays ?? 7),
        supplier: editing.supplier,
      });
    } else {
      setFormState(DEFAULT_FORM);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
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
        shelfLifeDays: Math.max(1, parseInt(formState.shelfLifeDays, 10) || 7),
        supplier: formState.supplier.trim(),
      };
      if (editing) {
        await api.updateIngredient(editing.id, payload);
        await onSuccess(`อัปเดตวัตถุดิบ "${payload.name}" เรียบร้อย`);
      } else {
        await api.createIngredient(payload);
        await onSuccess(`เพิ่มวัตถุดิบ "${payload.name}" เข้าคลังแล้ว`);
      }
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-white">
            {editing ? "แก้ไขวัตถุดิบ" : "เพิ่มวัตถุดิบใหม่เข้าคลัง"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">
              ชื่อวัตถุดิบ *
            </label>
            <input
              required
              value={formState.name}
              onChange={(e) =>
                setFormState({ ...formState, name: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              หมวดหมู่
            </label>
            <select
              value={formState.category}
              onChange={(e) =>
                setFormState({ ...formState, category: e.target.value })
              }
              className="input-dark"
            >
              {INGREDIENT_CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-slate-900">
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              ซัพพลายเออร์
            </label>
            <input
              value={formState.supplier}
              onChange={(e) =>
                setFormState({ ...formState, supplier: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              ราคาซื้อ (บาท)
            </label>
            <input
              type="number"
              step="any"
              required
              value={formState.purchasePrice}
              onChange={(e) =>
                setFormState({ ...formState, purchasePrice: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                ปริมาณซื้อ
              </label>
              <input
                type="number"
                step="any"
                required
                value={formState.purchaseQuantity}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    purchaseQuantity: e.target.value,
                  })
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
                {PURCHASE_UNITS.map((u) => (
                  <option key={u} value={u} className="bg-slate-900">
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Yield % (1–100)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={formState.yieldPercent}
              onChange={(e) =>
                setFormState({ ...formState, yieldPercent: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              สต็อกคงเหลือ
            </label>
            <input
              type="number"
              step="any"
              min={0}
              value={formState.currentStock}
              onChange={(e) =>
                setFormState({ ...formState, currentStock: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              อายุเก็บรักษา (วัน)
            </label>
            <input
              type="number"
              min={1}
              max={730}
              required
              value={formState.shelfLifeDays}
              onChange={(e) =>
                setFormState({ ...formState, shelfLifeDays: e.target.value })
              }
              className="input-dark"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              เกณฑ์เตือนสต็อกต่ำ
            </label>
            <input
              type="number"
              step="any"
              min={0}
              value={formState.minStockAlert}
              onChange={(e) =>
                setFormState({ ...formState, minStockAlert: e.target.value })
              }
              className="input-dark"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost text-xs"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary text-xs"
          >
            {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </button>
        </div>
      </form>
    </div>
  );
}
