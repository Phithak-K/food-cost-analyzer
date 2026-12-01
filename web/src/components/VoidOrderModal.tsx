"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RotateCcw, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { OrderRecord, VoidOrderRestoredItem } from "@/types";

const QUICK_VOID_REASONS = [
  "ลูกค้าขอยกเลิกรายการ",
  "กดออเดอร์ผิดเมนู / ผิดโต๊ะ",
  "วัตถุดิบไม่พร้อมเสิร์ฟ",
  "ทดสอบระบบ POS / Demo",
];

interface VoidOrderModalProps {
  order: OrderRecord | null;
  onClose: () => void;
  onSuccess: (
    orderNumber: string,
    restoredItems: VoidOrderRestoredItem[]
  ) => Promise<void> | void;
  onError: (message: string) => void;
}

export function VoidOrderModal({
  order,
  onClose,
  onSuccess,
  onError,
}: VoidOrderModalProps) {
  const [reason, setReason] = useState(QUICK_VOID_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (order) {
      setReason(QUICK_VOID_REASONS[0]);
    }
  }, [order]);

  if (!order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.voidOrder(
        order.id,
        reason.trim() || QUICK_VOID_REASONS[0]
      );
      await onSuccess(order.orderNumber, res.restoredItems);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "ยกเลิกบิลไม่สำเร็จ");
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">
                ยกเลิกบิล & คืนสต็อกอัตโนมัติ
              </h3>
              <p className="text-[11px] text-slate-400">
                Compensating ACID Transaction • คืนวัตถุดิบตามสูตร BOM ครบทุกตัว
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 text-xs space-y-1">
          <p className="font-bold text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            บิล #{order.orderNumber} • {order.tableNumber}
          </p>
          <p className="text-amber-100/80">
            ยอดขาย {formatCurrency(order.totalAmount)} ({order.items.length} เมนู)
            — ระบบจะคืนสต็อกวัตถุดิบทั้งหมดกลับเข้าคลัง บันทึกลง{" "}
            <span className="font-mono">stock_movements (ORDER_VOID)</span>{" "}
            และนำคิวออกจากจอครัวทันที
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            เหตุผลในการยกเลิกบิล (Audit Note)
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {QUICK_VOID_REASONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setReason(item)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                  reason === item
                    ? "bg-rose-500/20 border-rose-500/45 text-rose-200"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="ระบุเหตุผลการยกเลิก..."
            className="input-dark"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            ปิดหน้าต่าง
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-40 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {submitting ? "กำลังคืนสต็อก..." : "ยืนยันยกเลิกบิล & คืนสต็อก"}
          </button>
        </div>
      </form>
    </div>
  );
}
