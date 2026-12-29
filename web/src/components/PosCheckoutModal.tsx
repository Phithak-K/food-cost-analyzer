"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Printer,
  QrCode,
  Receipt,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/formatters";
import {
  calculateCashChange,
  printThermalReceipt,
  type PaymentMethod,
  type PrintableReceiptData,
  type PrintableReceiptItem,
} from "@/lib/receipt";

interface PosCheckoutModalProps {
  open: boolean;
  tableNumber: string;
  orderType: string;
  items: PrintableReceiptItem[];
  totalAmount: number;
  submitting: boolean;
  completedReceipt: PrintableReceiptData | null;
  onConfirmPayment: (
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    changeDue?: number
  ) => Promise<void>;
  onClose: () => void;
  onPrintBlocked?: () => void;
}

const QUICK_CASH_PRESETS = [100, 500, 1000, 2000];

export function PosCheckoutModal({
  open,
  tableNumber,
  orderType,
  items,
  totalAmount,
  submitting,
  completedReceipt,
  onConfirmPayment,
  onClose,
  onPrintBlocked,
}: PosCheckoutModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashInput, setCashInput] = useState<string>("");

  useEffect(() => {
    if (open && !completedReceipt) {
      setPaymentMethod("CASH");
      setCashInput(String(Math.ceil(totalAmount)));
    }
  }, [open, completedReceipt, totalAmount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const cashNum = parseFloat(cashInput) || 0;
  const cashResult = calculateCashChange(totalAmount, cashNum);
  const canSubmit =
    !submitting &&
    (paymentMethod === "QR_TRANSFER" || cashResult.isSufficient);

  const handlePrint = () => {
    if (!completedReceipt) return;
    const ok = printThermalReceipt(completedReceipt);
    if (!ok) {
      onPrintBlocked?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="glass-panel w-full max-w-lg rounded-2xl overflow-hidden animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {completedReceipt ? (
          /* Phase 2: Confirmed + 80mm Digital Receipt Preview */
          <div className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-[#00F5A0]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-white">
                    รับออเดอร์ #{completedReceipt.orderNumber} สำเร็จ!
                  </h2>
                  <p className="text-xs text-slate-400">
                    ตัดสต็อก BOM และส่งคิวเข้าจอครัว KDS เรียบร้อยแล้ว
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="ปิดใบเสร็จ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Crisp 80mm Receipt Paper Preview */}
            <div className="rounded-xl bg-white text-slate-900 p-4 font-mono text-xs shadow-inner max-h-[340px] overflow-y-auto space-y-2.5 border border-slate-300">
              <div className="text-center border-b border-dashed border-slate-400 pb-2">
                <p className="text-sm font-black">MenuEng Pro Restaurant</p>
                <p className="text-[11px] text-slate-600">
                  ใบเสร็จรับเงินอย่างย่อ • #{completedReceipt.orderNumber}
                </p>
                <p className="text-[11px] text-slate-600">
                  {completedReceipt.tableNumber} •{" "}
                  {completedReceipt.paymentMethod === "CASH"
                    ? "เงินสด"
                    : "โอน / QR PromptPay"}
                </p>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2">
                {completedReceipt.items.map((it, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">
                        {it.quantity}x {it.name}
                      </span>
                      <span className="shrink-0 font-bold">
                        {formatCurrency(it.subtotal, 2)}
                      </span>
                    </div>
                    {it.note && (
                      <p className="text-[10px] text-slate-500 pl-5">
                        หมายเหตุ: {it.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-sm font-black">
                  <span>ยอดชำระสุทธิ</span>
                  <span>{formatCurrency(completedReceipt.totalAmount, 2)}</span>
                </div>
                {completedReceipt.paymentMethod === "CASH" &&
                  typeof completedReceipt.cashReceived === "number" && (
                    <>
                      <div className="flex justify-between text-slate-700">
                        <span>รับเงินสด</span>
                        <span>
                          {formatCurrency(completedReceipt.cashReceived, 2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-black">
                        <span>เงินทอน</span>
                        <span>
                          {formatCurrency(completedReceipt.changeDue ?? 0, 2)}
                        </span>
                      </div>
                    </>
                  )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handlePrint}
                className="btn-ghost flex-1 py-2.5 text-xs font-extrabold"
              >
                <Printer className="h-4 w-4" />
                พิมพ์ใบเสร็จ (80mm)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="btn-primary flex-1 py-2.5 text-xs"
              >
                เสร็จสิ้น / รับบิลถัดไป
              </button>
            </div>
          </div>
        ) : (
          /* Phase 1: Payment Method & Cash Change Calculator */
          <div className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[#00F5A0]">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-white">
                    ชำระเงิน & ส่งออเดอร์เข้าครัว
                  </h2>
                  <p className="text-xs text-slate-400">
                    {tableNumber} • {orderType} ({items.reduce((s, i) => s + i.quantity, 0)}{" "}
                    รายการ)
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="ปิดหน้าต่างชำระเงิน"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Grand Total Display */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-300">
                ยอดชำระสุทธิ
              </span>
              <span className="text-3xl font-black text-[#00F5A0] tabular-nums">
                {formatCurrency(totalAmount, 2)}
              </span>
            </div>

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("CASH")}
                data-on-accent={paymentMethod === "CASH" ? "true" : undefined}
                className={`flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-extrabold border transition ${
                  paymentMethod === "CASH"
                    ? "bg-emerald-600 border-emerald-500 text-white"
                    : "bg-white/[0.04] border-white/10 text-slate-300 hover:text-white"
                }`}
              >
                <Banknote className="h-4 w-4" />
                เงินสด (Cash)
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("QR_TRANSFER")}
                data-on-accent={
                  paymentMethod === "QR_TRANSFER" ? "true" : undefined
                }
                className={`flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-extrabold border transition ${
                  paymentMethod === "QR_TRANSFER"
                    ? "bg-sky-600 border-sky-500 text-white"
                    : "bg-white/[0.04] border-white/10 text-slate-300 hover:text-white"
                }`}
              >
                <QrCode className="h-4 w-4" />
                โอน / QR PromptPay
              </button>
            </div>

            {paymentMethod === "CASH" ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    รับเงินสดจากลูกค้า (บาท)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    className="input-dark text-lg font-black tabular-nums py-2.5"
                    placeholder="กรอกจำนวนเงินที่รับมา..."
                  />
                </div>

                {/* Quick Banknote Shortcuts */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCashInput(String(totalAmount))}
                    className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-xs font-extrabold text-[#00F5A0] hover:bg-emerald-500/25 transition"
                  >
                    รับพอดี ({formatCurrency(totalAmount)})
                  </button>
                  {QUICK_CASH_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashInput(String(amt))}
                      className="rounded-lg bg-white/[0.05] border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition"
                    >
                      ฿{amt.toLocaleString("th-TH")}
                    </button>
                  ))}
                </div>

                {/* Live Change / Shortfall Calculation */}
                <div
                  className={`rounded-xl border p-3.5 flex items-center justify-between ${
                    cashResult.isSufficient
                      ? "bg-emerald-500/10 border-emerald-500/35"
                      : "bg-rose-500/10 border-rose-500/35"
                  }`}
                >
                  <span className="text-xs font-bold text-slate-300">
                    {cashResult.isSufficient
                      ? "เงินทอนให้ลูกค้า"
                      : "ยอดเงินสดยังขาดอีก"}
                  </span>
                  <span
                    className={`text-xl font-black tabular-nums ${
                      cashResult.isSufficient
                        ? "text-[#00F5A0]"
                        : "text-rose-400"
                    }`}
                  >
                    {formatCurrency(
                      cashResult.isSufficient
                        ? cashResult.changeDue
                        : cashResult.shortfall,
                      2
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-4 text-xs text-sky-300 leading-relaxed">
                ตรวจสอบสลิปโอนเงิน / QR PromptPay ยอด{" "}
                <strong>{formatCurrency(totalAmount, 2)}</strong> เรียบร้อยแล้ว
                กดยืนยันด้านล่างเพื่อตัดสต็อกและส่งคิวเข้าครัวทันที
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="btn-ghost px-4 py-3 text-xs"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() =>
                  void onConfirmPayment(
                    paymentMethod,
                    paymentMethod === "CASH" ? cashNum : undefined,
                    paymentMethod === "CASH" ? cashResult.changeDue : undefined
                  )
                }
                className="btn-primary flex-1 py-3 text-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting
                  ? "กำลังบันทึก & ส่งเข้าครัว..."
                  : "ยืนยันรับเงิน & ส่งเข้าครัว"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
