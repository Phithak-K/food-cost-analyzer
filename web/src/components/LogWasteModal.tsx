"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Flame, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/formatters";
import type { Ingredient } from "@/types";

const QUICK_WASTE_REASONS = [
  "วัตถุดิบหมดอายุ (Expired)",
  "ตกหล่น / ชำรุดในครัว",
  "ตัดแต่งเสีย (Trim Waste)",
  "คุณภาพไม่ผ่านเกณฑ์รับเข้า",
];

interface LogWasteModalProps {
  open: boolean;
  ingredients: Ingredient[];
  onClose: () => void;
  onSuccess: (summaryMessage: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function LogWasteModal({
  open,
  ingredients,
  onClose,
  onSuccess,
  onError,
}: LogWasteModalProps) {
  const [wasteIngId, setWasteIngId] = useState("");
  const [wasteAmount, setWasteAmount] = useState("0.5");
  const [wasteRef, setWasteRef] = useState("WASTE-LOG");
  const [wasteNote, setWasteNote] = useState(QUICK_WASTE_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultIng =
      ingredients.find((i) => i.currentStock > 0) || ingredients[0];
    setWasteIngId(defaultIng?.id || "");
    setWasteAmount(defaultIng?.purchaseUnit === "g" ? "100" : "0.5");
    setWasteRef("WASTE-LOG");
    setWasteNote(QUICK_WASTE_REASONS[0]);
  }, [open, ingredients]);

  const selectedIng = useMemo(
    () => ingredients.find((i) => i.id === wasteIngId) || null,
    [ingredients, wasteIngId]
  );

  if (!open) return null;

  const parsedAmount = parseFloat(wasteAmount) || 0;
  const exceedsStock =
    selectedIng !== null && parsedAmount > selectedIng.currentStock;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIng || parsedAmount <= 0 || exceedsStock) return;
    setSubmitting(true);
    try {
      await api.recordWaste(selectedIng.id, parsedAmount, {
        referenceCode: wasteRef || "WASTE-LOG",
        note: wasteNote || "ตัดของเสีย/วัตถุดิบชำรุด",
      });
      await onSuccess(
        `บันทึกของเสีย ${selectedIng.name} -${parsedAmount} ${selectedIng.purchaseUnit} เรียบร้อย`
      );
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "บันทึกของเสียไม่สำเร็จ");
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
        className="glass-panel w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">
                บันทึกของเสีย / วัตถุดิบชำรุด (Log Waste)
              </h3>
              <p className="text-[11px] text-slate-400">
                หักยอดสต็อกจริงแบบ Row-Level Lock และบันทึกลง Audit Ledger ทันที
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

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              เลือกวัตถุดิบที่เสียหาย *
            </label>
            <select
              required
              value={wasteIngId}
              onChange={(e) => {
                const nextId = e.target.value;
                setWasteIngId(nextId);
                const found = ingredients.find((i) => i.id === nextId);
                if (found) {
                  setWasteAmount(found.purchaseUnit === "g" ? "100" : "0.5");
                }
              }}
              className="input-dark"
            >
              {ingredients.map((ing) => (
                <option key={ing.id} value={ing.id} className="bg-slate-900">
                  {ing.name} — คงเหลือ {ing.currentStock} {ing.purchaseUnit}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                ปริมาณของเสีย ({selectedIng?.purchaseUnit || "หน่วย"}) *
              </label>
              <input
                type="number"
                step="any"
                min={0.01}
                required
                value={wasteAmount}
                onChange={(e) => setWasteAmount(e.target.value)}
                className="input-dark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                รหัสอ้างอิง (Ref Code)
              </label>
              <input
                type="text"
                value={wasteRef}
                onChange={(e) => setWasteRef(e.target.value)}
                placeholder="WASTE-LOG"
                className="input-dark"
              />
            </div>
          </div>

          {selectedIng && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between ${
                exceedsStock
                  ? "bg-rose-500/15 border-rose-500/45 text-rose-200"
                  : "bg-white/[0.03] border-white/10 text-slate-300"
              }`}
            >
              {exceedsStock ? (
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                  ปริมาณของเสียมากกว่าสต็อกคงเหลือ ({selectedIng.currentStock}{" "}
                  {selectedIng.purchaseUnit})
                </span>
              ) : (
                <>
                  <span>ยอดสต็อกหลังบันทึก:</span>
                  <span className="font-bold tabular-nums">
                    {formatNumber(selectedIng.currentStock, 2)} →{" "}
                    <span className="text-rose-300">
                      {formatNumber(
                        Math.max(0, selectedIng.currentStock - parsedAmount),
                        2
                      )}{" "}
                      {selectedIng.purchaseUnit}
                    </span>
                  </span>
                </>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              สาเหตุ / หมายเหตุ
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_WASTE_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setWasteNote(reason)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                    wasteNote === reason
                      ? "bg-rose-500/20 border-rose-500/45 text-rose-200"
                      : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={wasteNote}
              onChange={(e) => setWasteNote(e.target.value)}
              placeholder="ระบุรายละเอียดเพิ่มเติม..."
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
            disabled={
              submitting || !selectedIng || parsedAmount <= 0 || exceedsStock
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-40 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {submitting ? "กำลังบันทึก..." : "ยืนยันตัดของเสีย"}
          </button>
        </div>
      </form>
    </div>
  );
}
