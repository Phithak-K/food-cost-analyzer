"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  Printer,
  RefreshCw,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency, formatStockQty } from "@/lib/formatters";
import type { AutoPoSummary, AutoPurchaseOrder } from "@/types";

interface AutoPoModalProps {
  open: boolean;
  onClose: () => void;
  onReceived: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function printPurchaseOrder(
  po: AutoPurchaseOrder,
  selectedRows: Array<{
    ingredientName: string;
    unit: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
  }>
): void {
  const total = selectedRows.reduce((s, r) => s + r.lineTotal, 0);
  const dateStr = escapeHtml(
    new Date().toLocaleDateString("th-TH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })
  );
  const safePoNumber = escapeHtml(po.poNumber);
  const safeSupplier = escapeHtml(po.supplier);
  const html = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>ใบสั่งซื้อ ${safePoNumber}</title>
<style>
  body { font-family: "Prompt", "Segoe UI", sans-serif; padding: 32px; color: #0f172a; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; }
  th { background: #f1f5f9; text-align: left; }
  .num { text-align: right; }
  .total { font-size: 16px; font-weight: 800; margin-top: 16px; text-align: right; }
</style>
</head>
<body>
  <h1>ใบสั่งซื้อวัตถุดิบ (Purchase Order) — ${safePoNumber}</h1>
  <div class="meta">
    ซัพพลายเออร์: <strong>${safeSupplier}</strong> • วันที่ออกใบสั่งซื้อ: ${dateStr}<br/>
    สร้างอัตโนมัติโดย MenuEng Pro v2 (Python + NumPy AI Forecast)
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>รายการวัตถุดิบ</th>
        <th class="num">จำนวนสั่งซื้อ</th>
        <th class="num">ราคาต่อหน่วย</th>
        <th class="num">รวมเป็นเงิน</th>
      </tr>
    </thead>
    <tbody>
      ${selectedRows
        .map(
          (r, i) => `<tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(r.ingredientName)}</td>
            <td class="num">${r.qty.toLocaleString("th-TH")} ${escapeHtml(r.unit)}</td>
            <td class="num">฿${r.unitPrice.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
            <td class="num">฿${r.lineTotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
          </tr>`
        )
        .join("")}
    </tbody>
  </table>
  <div class="total">ยอดประมาณการรวมทั้งสิ้น: ฿${total.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</div>
</body>
</html>`;
  const win = window.open("", "_blank", "width=840,height=680");
  if (!win) return;
  win.opener = null;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function AutoPoModal({
  open,
  onClose,
  onReceived,
  onError,
}: AutoPoModalProps) {
  const [summary, setSummary] = useState<AutoPoSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPoNum, setSelectedPoNum] = useState<string>("");
  const [customQtys, setCustomQtys] = useState<Record<string, string>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [receiving, setReceiving] = useState(false);

  const loadAutoPo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAutoPurchaseOrders();
      setSummary(res);
      const nextQtys: Record<string, string> = {};
      const nextChecked: Record<string, boolean> = {};
      for (const po of res.purchaseOrders) {
        for (const it of po.items) {
          nextQtys[it.ingredientId] = String(it.suggestedQty);
          nextChecked[it.ingredientId] = true;
        }
      }
      setCustomQtys(nextQtys);
      setCheckedIds(nextChecked);
      if (res.purchaseOrders.length > 0) {
        setSelectedPoNum((prev) =>
          res.purchaseOrders.some((p) => p.poNumber === prev)
            ? prev
            : res.purchaseOrders[0].poNumber
        );
      } else {
        setSelectedPoNum("");
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "โหลด Smart Auto-PO ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    if (open) {
      void loadAutoPo();
    }
  }, [open, loadAutoPo]);

  const activePo = useMemo(
    () =>
      summary?.purchaseOrders.find((p) => p.poNumber === selectedPoNum) ||
      summary?.purchaseOrders[0] ||
      null,
    [summary, selectedPoNum]
  );

  if (!open) return null;

  const selectedRows = activePo
    ? activePo.items
        .filter((it) => checkedIds[it.ingredientId] !== false)
        .map((it) => {
          const qty = Math.max(
            0,
            parseFloat(customQtys[it.ingredientId] ?? String(it.suggestedQty)) ||
              0
          );
          return {
            ...it,
            qty,
            lineTotal: qty * it.unitPrice,
          };
        })
        .filter((it) => it.qty > 0)
    : [];

  const activePoTotal = selectedRows.reduce((s, r) => s + r.lineTotal, 0);

  const handleReceivePo = async () => {
    if (!activePo || selectedRows.length === 0) return;
    setReceiving(true);
    try {
      const res = await api.receivePurchaseOrder({
        poNumber: activePo.poNumber,
        supplier: activePo.supplier,
        note: `รับสินค้าอัตโนมัติตามใบสั่งซื้อ ${activePo.poNumber}`,
        items: selectedRows.map((r) => ({
          ingredientId: r.ingredientId,
          amount: r.qty,
        })),
      });
      await onReceived(
        `รับของเข้าคลังตามใบ ${res.poNumber} (${res.receivedCount} รายการ) สำเร็จและบันทึก Audit Log แล้ว!`
      );
      await loadAutoPo();
    } catch (err) {
      onError(err instanceof Error ? err.message : "รับสินค้าตามใบ PO ไม่สำเร็จ");
    } finally {
      setReceiving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-5xl rounded-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-[#00F5A0]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white">
                Smart Auto-PO — ใบสั่งซื้ออัตโนมัติแยกตามซัพพลายเออร์
              </h3>
              <p className="text-xs text-slate-400">
                คำนวณจาก NumPy AI Forecast 7 วัน + สต็อกต่ำกว่าเกณฑ์ • รับของเข้าคลังได้ทั้งใบแบบ Atomic Transaction
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAutoPo()}
              className="btn-ghost text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              คำนวณใหม่
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading && !summary ? (
          <div className="py-16 text-center text-sm text-slate-400">
            กำลังคำนวณใบสั่งซื้อจาก AI Forecast และแยกตามซัพพลายเออร์...
          </div>
        ) : !summary || summary.purchaseOrders.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <CheckCircle2 className="h-10 w-10 text-[#00F5A0] mx-auto" />
            <p className="text-sm font-bold text-white">
              สต็อกทุกรายการอยู่ในเกณฑ์ปลอดภัย!
            </p>
            <p className="text-xs text-slate-400">
              ไม่มีรายการวัตถุดิบที่ต้องออกใบสั่งซื้อเพิ่มเติมในรอบ 7 วันนี้
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 overflow-hidden">
            {/* Supplier PO List */}
            <div className="lg:col-span-4 space-y-2 overflow-y-auto pr-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                ซัพพลายเออร์ ({summary.supplierCount} ใบ • รวม{" "}
                {formatCurrency(summary.grandTotalCost)})
              </p>
              {summary.purchaseOrders.map((po) => {
                const isSelected = activePo?.poNumber === po.poNumber;
                return (
                  <button
                    key={po.poNumber}
                    type="button"
                    onClick={() => setSelectedPoNum(po.poNumber)}
                    className={`w-full text-left rounded-xl border p-3.5 transition ${
                      isSelected
                        ? "bg-emerald-500/15 border-emerald-500/45 shadow-glow"
                        : "bg-white/[0.02] border-white/10 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#00F5A0]">
                        {po.poNumber}
                      </span>
                      {po.criticalCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          ด่วน {po.criticalCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-bold text-white flex items-center gap-1.5 truncate">
                      <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      {po.supplier}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{po.itemCount} รายการ</span>
                      <span className="font-bold text-slate-200">
                        {formatCurrency(po.estimatedTotalCost)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active PO Detail */}
            {activePo && (
              <div className="lg:col-span-8 flex flex-col min-h-0 rounded-xl border border-white/10 bg-slate-950/60 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03]">
                  <div>
                    <p className="text-sm font-extrabold text-white">
                      {activePo.poNumber} — {activePo.supplier}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      เลือก {selectedRows.length}/{activePo.itemCount} รายการ •
                      งบประมาณรวม {formatCurrency(activePoTotal)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={selectedRows.length === 0}
                    onClick={() => printPurchaseOrder(activePo, selectedRows)}
                    className="btn-ghost text-xs py-1.5"
                  >
                    <Printer className="h-3.5 w-3.5 text-sky-400" />
                    พิมพ์ / Save PDF
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.02] text-slate-400 text-[11px] sticky top-0">
                      <tr>
                        <th className="px-3 py-2.5 w-8">เลือก</th>
                        <th className="px-3 py-2.5">วัตถุดิบ</th>
                        <th className="px-3 py-2.5 text-right">คงเหลือ</th>
                        <th className="px-3 py-2.5 text-right">สั่งซื้อ</th>
                        <th className="px-4 py-2.5 text-right">รวม (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {activePo.items.map((it) => {
                        const checked = checkedIds[it.ingredientId] !== false;
                        const qtyVal =
                          customQtys[it.ingredientId] ?? String(it.suggestedQty);
                        const numQty = Math.max(0, parseFloat(qtyVal) || 0);
                        return (
                          <tr
                            key={it.ingredientId}
                            className={!checked ? "opacity-45" : ""}
                          >
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setCheckedIds((prev) => ({
                                    ...prev,
                                    [it.ingredientId]: e.target.checked,
                                  }))
                                }
                                className="accent-emerald-400 h-4 w-4 rounded"
                              />
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-bold text-slate-100">
                                {it.ingredientName}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {formatCurrency(it.unitPrice, 2)}/{it.unit}
                                {it.isCriticalStock && (
                                  <span className="ml-1.5 text-rose-400 font-bold">
                                    • Critical Low
                                  </span>
                                )}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-amber-300 font-semibold">
                              {formatStockQty(it.currentStock)} {it.unit}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  step="any"
                                  min={0.1}
                                  disabled={!checked}
                                  value={qtyVal}
                                  onChange={(e) =>
                                    setCustomQtys((prev) => ({
                                      ...prev,
                                      [it.ingredientId]: e.target.value,
                                    }))
                                  }
                                  className="input-dark py-1 px-2 w-20 text-right text-xs"
                                />
                                <span className="text-[11px] text-slate-400 w-7 text-left">
                                  {it.unit}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-white tabular-nums">
                              {formatCurrency(numQty * it.unitPrice)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-white/10 bg-white/[0.03]">
                  <p className="text-xs text-slate-300">
                    ยอดสุทธิใบสั่งซื้อนี้:{" "}
                    <strong className="text-[#00F5A0] text-sm">
                      {formatCurrency(activePoTotal)}
                    </strong>
                  </p>
                  <button
                    type="button"
                    disabled={receiving || selectedRows.length === 0}
                    onClick={() => void handleReceivePo()}
                    className="btn-primary text-xs"
                  >
                    <PackageCheck className="h-4 w-4" />
                    {receiving
                      ? "กำลังรับของเข้าคลัง..."
                      : `รับของเข้าคลังทั้งใบ (${selectedRows.length} รายการ)`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

