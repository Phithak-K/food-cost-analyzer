"use client";

import { useEffect, useState } from "react";
import { Package, X } from "lucide-react";
import { api } from "@/lib/api";
import type { Ingredient } from "@/types";

interface RestockIngredientModalProps {
  target: Ingredient | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function RestockIngredientModal({
  target,
  onClose,
  onSuccess,
  onError,
}: RestockIngredientModalProps) {
  const [amount, setAmount] = useState("10");
  const [refCode, setRefCode] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    setAmount(target.purchaseUnit === "g" ? "500" : "10");
    setRefCode("");
    setNote("");
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount) || 0;
    if (amt <= 0) return;
    setSubmitting(true);
    try {
      await api.restockIngredient(target.id, amt, {
        referenceCode: refCode || undefined,
        note: note || undefined,
      });
      await onSuccess(
        `เติมสต็อก ${target.name} +${amt} ${target.purchaseUnit} สำเร็จ!`
      );
      onClose();
    } catch {
      onError("เติมสต็อกไม่สำเร็จ");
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
        className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">เติมสต็อกวัตถุดิบ</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300">
          <strong>{target.name}</strong> (คงเหลือปัจจุบัน{" "}
          <span className="text-amber-300 font-bold">
            {target.currentStock} {target.purchaseUnit}
          </span>
          )
        </p>

        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">
            จำนวนที่ต้องการเติมเพิ่ม ({target.purchaseUnit})
          </label>
          <input
            type="number"
            step="any"
            min={0.1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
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
            value={refCode}
            onChange={(e) => setRefCode(e.target.value)}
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
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น รับของรอบเช้าจากซัพพลายเออร์"
            className="input-dark"
          />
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
            {submitting ? "กำลังบันทึก..." : "ยืนยันเติมสต็อก"}
          </button>
        </div>
      </form>
    </div>
  );
}
