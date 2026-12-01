"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Percent,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { formatCurrency, formatPercent, formatThaiTime } from "@/lib/formatters";
import type { OrderRecord } from "@/types";

export default function SalesHistoryPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [summary, setSummary] = useState({
    totalRevenue: 0,
    totalCost: 0,
    totalProfit: 0,
    averageFoodCostPct: 0,
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await api.getOrders();
      setOrders(res.data);
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-white">
              ประวัติการขายและกำไรต่อบิล (Sales History)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              บันทึกทุกออเดอร์ที่ยืนยันผ่าน Quick POS พร้อมคำนวณต้นทุน BOM และกำไรสุทธิรายบิล
            </p>
          </div>
          <button onClick={loadOrders} className="btn-ghost text-xs">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            รีเฟรชรายการ
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ยอดขายรวมทั้งหมด</span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-white">
              {formatCurrency(summary.totalRevenue)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">{orders.length} บิลที่สำเร็จ</p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ต้นทุนวัตถุดิบรวม (BOM)</span>
              <Receipt className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-amber-300">
              {formatCurrency(summary.totalCost, 2)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">หักสต็อกตามสูตรจริง</p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>กำไรขั้นต้นสะสม</span>
              <TrendingUp className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-[#00F5A0]">
              +{formatCurrency(summary.totalProfit, 2)}
            </p>
            <p className="text-[11px] text-emerald-400 mt-1">Gross Profit Margin</p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Food Cost % เฉลี่ยจริง</span>
              <Percent className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-sky-300">
              {formatPercent(summary.averageFoodCostPct)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">จากบิลขายจริงในระบบ</p>
          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-3">
          {orders.map((order) => {
            const expanded = expandedId === order.id;
            const isTakeaway = order.orderType.includes("กลับบ้าน");
            return (
              <div key={order.id} className="glass-card overflow-hidden">
                <button
                  onClick={() => setExpandedId(expanded ? null : order.id)}
                  className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="rounded-xl bg-slate-800 border border-white/10 px-3 py-1.5 text-sm font-extrabold text-white">
                      #{order.orderNumber}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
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
                        <span className="text-xs text-slate-400">
                          {formatThaiTime(order.createdAt)} • {order.items.length} เมนู
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-white">
                        {formatCurrency(order.totalAmount)}
                      </p>
                      <p className="text-[11px] text-emerald-400 font-semibold">
                        กำไร +{formatCurrency(order.totalProfit, 2)} (FC{" "}
                        {order.foodCostPercentage.toFixed(1)}%)
                      </p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-5 w-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-slate-400" />
                    )}
                  </div>
                </button>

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
          })}
        </div>
      </div>
    </AppShell>
  );
}
