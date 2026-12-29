"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  ChevronDown,
  ChevronUp,
  Percent,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { VoidOrderModal } from "@/components/VoidOrderModal";
import { SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatThaiTime } from "@/lib/formatters";
import { printThermalReceipt } from "@/lib/receipt";
import type { OrderRecord } from "@/types";

export default function SalesHistoryPage() {
  const { authVerified, role, stockSyncVersion, refreshCatalog, showToast } = useApp();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [summary, setSummary] = useState({
    totalRevenue: 0,
    totalCost: 0,
    totalProfit: 0,
    averageFoodCostPct: 0,
    activeCount: 0,
    cancelledCount: 0,
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<OrderRecord | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "CANCELLED" | "DINE_IN" | "TAKEAWAY"
  >("ALL");
  const [loading, setLoading] = useState(true);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const isCancelled = o.status === "CANCELLED";
      const isTakeaway = o.orderType.includes("กลับบ้าน");
      if (statusFilter === "ACTIVE" && isCancelled) return false;
      if (statusFilter === "CANCELLED" && !isCancelled) return false;
      if (statusFilter === "DINE_IN" && isTakeaway) return false;
      if (statusFilter === "TAKEAWAY" && !isTakeaway) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.tableNumber.toLowerCase().includes(q) ||
        o.items.some((it) => it.recipeName.toLowerCase().includes(q))
      );
    });
  }, [orders, search, statusFilter]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getOrders();
      setOrders(res.data);
      setSummary({
        totalRevenue: res.summary.totalRevenue,
        totalCost: res.summary.totalCost,
        totalProfit: res.summary.totalProfit,
        averageFoodCostPct: res.summary.averageFoodCostPct,
        activeCount:
          res.summary.activeCount ??
          res.data.filter((o) => o.status !== "CANCELLED").length,
        cancelledCount:
          res.summary.cancelledCount ??
          res.data.filter((o) => o.status === "CANCELLED").length,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authVerified || (role !== "manager" && role !== "cashier")) return;
    void loadOrders();
  }, [authVerified, role, loadOrders, stockSyncVersion]);

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              ประวัติการขายและกำไรต่อบิล (Sales History)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              บันทึกทุกออเดอร์จาก Quick POS พร้อมคำนวณต้นทุน BOM และรองรับการยกเลิกบิลคืนสต็อกอัตโนมัติ (Void)
            </p>
          </div>
          <button onClick={() => void loadOrders()} className="btn-ghost text-xs">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            รีเฟรชรายการ
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(82, 39, 255, 0.22)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ยอดขายสุทธิ (ไม่รวมบิลยกเลิก)</span>
              <Wallet className="h-4 w-4 text-[#B19EEF]" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-white tabular-nums">
              {formatCurrency(summary.totalRevenue)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {summary.activeCount} บิลสำเร็จ
              {summary.cancelledCount > 0 && (
                <span className="text-rose-400">
                  {" "}
                  • ยกเลิก {summary.cancelledCount} บิล
                </span>
              )}
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(245, 158, 11, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ต้นทุนวัตถุดิบรวม (BOM)</span>
              <Receipt className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-amber-300 tabular-nums">
              {formatCurrency(summary.totalCost, 2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">หักสต็อกตามสูตรจริง + Yield</p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(0, 245, 160, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>กำไรขั้นต้นสะสม</span>
              <TrendingUp className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-[#00F5A0] tabular-nums">
              +{formatCurrency(summary.totalProfit, 2)}
            </p>
            <p className="text-[11px] text-emerald-400 mt-1">Gross Profit Margin</p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(56, 189, 248, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Food Cost % เฉลี่ยจริง</span>
              <Percent className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-sky-300 tabular-nums">
              {summary.averageFoodCostPct.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1">จากบิลขายจริงทั้งระบบ (SQL Sum)</p>
          </SpotlightCard>
        </div>

        {/* Search & Filter Bar */}
        <div className="glass-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { key: "ALL" as const, label: `ทั้งหมด (${orders.length})` },
              { key: "ACTIVE" as const, label: `บิลสำเร็จ (${summary.activeCount})` },
              { key: "CANCELLED" as const, label: `ยกเลิกแล้ว (${summary.cancelledCount})` },
              { key: "DINE_IN" as const, label: "ทานที่ร้าน" },
              { key: "TAKEAWAY" as const, label: "กลับบ้าน" },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                  statusFilter === f.key
                    ? "bg-[#5227FF]/25 border-[#B19EEF]/60 text-white"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขบิล, โต๊ะ หรือชื่อเมนู..."
              className="input-dark pl-9 py-1.5 text-xs"
            />
          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-3">
          {filteredOrders.length === 0 ? (
            <div className="glass-card py-12 text-center text-sm text-slate-400">
              ไม่พบรายการบิลที่ตรงกับเงื่อนไขการค้นหา
            </div>
          ) : (
            filteredOrders.map((order) => {
            const expanded = expandedId === order.id;
            const isTakeaway = order.orderType.includes("กลับบ้าน");
            const isCancelled = order.status === "CANCELLED";
            return (
              <div
                key={order.id}
                className={`glass-card overflow-hidden ${
                  isCancelled ? "opacity-75 border-rose-500/25" : ""
                }`}
              >
                <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition">
                  <button
                    onClick={() => setExpandedId(expanded ? null : order.id)}
                    className="flex-1 flex flex-wrap items-center justify-between gap-4 text-left"
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`rounded-xl border px-3 py-1.5 text-sm font-extrabold ${
                          isCancelled
                            ? "bg-rose-500/15 border-rose-500/35 text-rose-300 line-through"
                            : "bg-slate-800 border-white/10 text-white"
                        }`}
                      >
                        #{order.orderNumber}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold border ${
                              isTakeaway
                                ? "bg-sky-500/15 border-sky-500/35 text-sky-300"
                                : "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                            }`}
                          >
                            {isTakeaway ? (
                              <ShoppingBag className="h-3 w-3" />
                            ) : (
                              <Utensils className="h-3 w-3" />
                            )}
                            {order.tableNumber}
                          </span>
                          {isCancelled && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-300">
                              <Ban className="h-3 w-3" /> ยกเลิกแล้ว (VOID + คืนสต็อก)
                            </span>
                          )}
                          <span className="text-xs text-slate-400">
                            {formatThaiTime(order.createdAt)} • {order.items.length} เมนู
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-5">
                      <div className="text-right">
                        <p
                          className={`text-sm font-extrabold ${
                            isCancelled ? "text-slate-400 line-through" : "text-white"
                          }`}
                        >
                          {formatCurrency(order.totalAmount)}
                        </p>
                        <p
                          className={`text-[11px] font-semibold ${
                            isCancelled ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {isCancelled
                            ? "คืนสต็อกวัตถุดิบแล้ว"
                            : `กำไร +${formatCurrency(order.totalProfit, 2)} (FC ${order.foodCostPercentage.toFixed(1)}%)`}
                        </p>
                      </div>
                      {expanded ? (
                        <ChevronUp className="h-5 w-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {!isCancelled && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const ok = printThermalReceipt({
                            orderNumber: order.orderNumber,
                            tableNumber: order.tableNumber,
                            orderType: order.orderType,
                            createdAt: order.createdAt,
                            totalAmount: order.totalAmount,
                            items: order.items.map((it) => ({
                              name: it.recipeName,
                              quantity: it.quantity,
                              pricePerUnit: it.pricePerUnit,
                              subtotal: it.subtotal,
                            })),
                          });
                          if (!ok) {
                            showToast(
                              "เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตเพื่อพิมพ์ใบเสร็จ",
                              "warning"
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 border border-white/15 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 transition"
                        title="พิมพ์ใบเสร็จ 80mm"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        ใบเสร็จ
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoidTarget(order)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 transition"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Void & คืนสต็อก
                      </button>
                    </div>
                  )}
                </div>

                {expanded && (
                  <div className="border-t border-white/10 bg-slate-950/50 px-5 py-4">
                    <table className="w-full text-xs">
                      <thead className="text-slate-400">
                        <tr>
                          <th className="text-left pb-2">เมนูอาหาร</th>
                          <th className="text-right pb-2">จำนวน</th>
                          <th className="text-right pb-2">ราคา/จาน</th>
                          <th className="text-right pb-2">ต้นทุน/จาน</th>
                          <th className="text-right pb-2">ยอดรวม</th>
                          <th className="text-right pb-2">กำไร</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {order.items.map((it) => (
                          <tr key={it.id}>
                            <td className="py-2 font-semibold text-slate-100">
                              {it.recipeName}
                            </td>
                            <td className="py-2 text-right text-slate-300">
                              x{it.quantity}
                            </td>
                            <td className="py-2 text-right text-slate-300">
                              {formatCurrency(it.pricePerUnit)}
                            </td>
                            <td className="py-2 text-right text-amber-300">
                              {formatCurrency(it.costPerUnit, 2)}
                            </td>
                            <td className="py-2 text-right font-bold text-white">
                              {formatCurrency(it.subtotal)}
                            </td>
                            <td className="py-2 text-right font-bold text-[#00F5A0]">
                              +{formatCurrency(it.profit, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
          )}
        </div>
      </div>

      <VoidOrderModal
        order={voidTarget}
        onClose={() => setVoidTarget(null)}
        onSuccess={async (orderNum, restored, stockRestored) => {
          showToast(
            stockRestored
              ? `ยกเลิกบิล #${orderNum} และคืนสต็อกวัตถุดิบ ${restored.length} รายการเรียบร้อย!`
              : `ยกเลิกบิล #${orderNum} เรียบร้อยแล้ว (ไม่คืนสต็อกวัตถุดิบ)`,
            "success"
          );
          await Promise.all([loadOrders(), refreshCatalog()]);
        }}
        onError={(msg) => showToast(msg, "danger")}
      />
    </AppShell>
  );
}
