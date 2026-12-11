"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Cpu,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AutoPoModal } from "@/components/AutoPoModal";
import {
  BlurText,
  CountUp,
  ShinyText,
  SpotlightCard,
  StarBorder,
} from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { ForecastSummary, IngredientForecast } from "@/types";

const DAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

export default function ForecastPage() {
  const { authVerified, role, stockSyncVersion, refreshCatalog, showToast } = useApp();
  const [data, setData] = useState<ForecastSummary | null>(null);
  const [riskFilter, setRiskFilter] = useState<"ALL" | "CRITICAL" | "WARNING" | "SAFE">("ALL");
  const [selectedItem, setSelectedItem] = useState<IngredientForecast | null>(null);
  const [autoPoOpen, setAutoPoOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadForecast = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getForecast();
      setData(res);
      setSelectedItem((prev) =>
        prev
          ? res.items.find((i) => i.ingredientId === prev.ingredientId) ||
            res.items[0] ||
            null
          : res.items[0] || null
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authVerified || role !== "manager") return;
    void loadForecast();
  }, [authVerified, role, loadForecast, stockSyncVersion]);

  const filteredItems =
    data?.items.filter((i) => riskFilter === "ALL" || i.riskLevel === riskFilter) || [];

  const trendChartData =
    selectedItem?.projected7DayTrend.map((val, idx) => ({
      day: selectedItem.projected7DayLabels?.[idx] || DAY_LABELS[idx] || `D+${idx + 1}`,
      usage: val,
    })) || [];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <BlurText
                text="พยากรณ์ยอดใช้ & ป้องกันของเสีย (AI Forecast)"
                className="text-2xl font-black text-white tracking-tight"
              />
              <span className="rb-pill">
                <Cpu className="h-3.5 w-3.5 text-[#00F5A0]" />
                <ShinyText text="Python + NumPy" speed={4} />
              </span>
            </div>
            <p className="text-xs text-[#B19EEF]/75 mt-1">
              {data?.engine || "กำลังวิเคราะห์ความเร็วการบริโภค อายุเก็บรักษา และพยากรณ์ 7 วันข้างหน้า"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={() => void loadForecast()} className="btn-ghost text-xs">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              คำนวณใหม่
            </button>
            <StarBorder onClick={() => setAutoPoOpen(true)} color="#00F5A0">
              <ClipboardList className="h-4 w-4 text-[#00F5A0]" />
              สร้างใบสั่งซื้อ (Smart Auto-PO)
            </StarBorder>
          </div>
        </div>

        {/* Magic Bento KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SpotlightCard
            className="p-5 border-rose-500/30"
            spotlightColor="rgba(244, 63, 94, 0.22)"
            borderGlowColor="rgba(244, 63, 94, 0.55)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>รายการวิกฤต (Critical Risk)</span>
              <AlertOctagon className="h-4 w-4 text-rose-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-rose-400">
              {data ? <CountUp to={data.criticalItemsCount} suffix=" รายการ" /> : "0 รายการ"}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              เสี่ยงขาดสต็อกใน 2 วัน หรือเน่าเสียมูลค่าสูง
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 border-amber-500/30"
            spotlightColor="rgba(245, 158, 11, 0.22)"
            borderGlowColor="rgba(245, 158, 11, 0.55)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>มูลค่าความเสี่ยงของเสีย</span>
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-amber-300">
              {data ? <CountUp to={data.totalWasteValueAtRisk} prefix="฿" /> : "—"}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              เฝ้าระวัง {data?.warningItemsCount ?? 0} รายการ
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 border-emerald-500/30"
            spotlightColor="rgba(0, 245, 160, 0.20)"
            borderGlowColor="rgba(0, 245, 160, 0.55)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>งบสั่งซื้อแนะนำ (ตามอายุเก็บ)</span>
              <ShoppingBasket className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-[#00F5A0]">
              {data ? <CountUp to={data.suggestedOrderTotalValue} prefix="฿" /> : "—"}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              คำนวณตาม Seasonal Curve + np.polyfit จริง
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(139, 92, 246, 0.22)"
            borderGlowColor="rgba(177, 158, 239, 0.55)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>สต็อกปลอดภัย (Safe)</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-white">
              {data ? <CountUp to={data.safeItemsCount} suffix=" รายการ" /> : "0 รายการ"}
            </p>
            <p className="text-[11px] text-[#B19EEF]/75 mt-1">
              วิเคราะห์จาก {data?.totalOrdersAnalyzed ?? 0} ออเดอร์ล่าสุด (14 วัน)
            </p>
          </SpotlightCard>
        </div>

        {/* NumPy 7-Day Seasonal Demand Projection Chart */}
        {selectedItem && (
          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(82, 39, 255, 0.16)"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  <h2 className="text-base font-bold text-white">
                    กราฟพยากรณ์ปริมาณการใช้ 7 วันข้างหน้า (NumPy Model):{" "}
                    <span className="text-[#00F5A0]">
                      {selectedItem.ingredientName}
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  อัตราใช้เฉลี่ย {selectedItem.dailyConsumption}{" "}
                  {selectedItem.purchaseUnit}/วัน • คงเหลือ{" "}
                  {selectedItem.currentStock} {selectedItem.purchaseUnit} (พอใช้{" "}
                  {selectedItem.daysRemaining} วัน)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedItem.activeHistoryDays !== undefined &&
                  selectedItem.activeHistoryDays >= 3 && (
                    <span
                      className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                        (selectedItem.trendSlopePercent ?? 0) > 1
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : (selectedItem.trendSlopePercent ?? 0) < -1
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                          : "bg-sky-500/15 border-sky-500/40 text-sky-300"
                      }`}
                    >
                      แนวโน้ม 7 วัน:{" "}
                      {(selectedItem.trendSlopePercent ?? 0) > 0 ? "+" : ""}
                      {(selectedItem.trendSlopePercent ?? 0).toFixed(1)}% (บิลจริง{" "}
                      {selectedItem.activeHistoryDays}/7 วัน)
                    </span>
                  )}
                <span className="rounded-lg bg-white/5 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-300">
                  อายุเก็บรักษา ~{selectedItem.shelfLifeDays} วัน
                </span>
              </div>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <defs>
                    <linearGradient id="usageGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="day" stroke="#94A3B8" tick={{ fill: "#94A3B8", fontSize: 12 }} />
                  <YAxis stroke="#94A3B8" tick={{ fill: "#94A3B8", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0D071D",
                      border: "1px solid rgba(177,158,239,0.28)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                    formatter={(v: number) => [
                      `${v} ${selectedItem.purchaseUnit}`,
                      "คาดการณ์การใช้งาน",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="usage"
                    stroke="#B19EEF"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#usageGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SpotlightCard>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 flex-wrap">
          {(["ALL", "CRITICAL", "WARNING", "SAFE"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRiskFilter(r)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition ${
                riskFilter === r
                  ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                  : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {r === "ALL"
                ? `ทั้งหมด (${data?.items.length ?? 0})`
                : r === "CRITICAL"
                ? `วิกฤต (${data?.criticalItemsCount ?? 0})`
                : r === "WARNING"
                ? `เฝ้าระวัง (${data?.warningItemsCount ?? 0})`
                : `ปลอดภัย (${data?.safeItemsCount ?? 0})`}
            </button>
          ))}
        </div>

        {/* Forecast Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const isSelected = selectedItem?.ingredientId === item.ingredientId;
            const badgeClass =
              item.riskLevel === "CRITICAL"
                ? "bg-rose-500/20 border-rose-500/45 text-rose-300"
                : item.riskLevel === "WARNING"
                ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300";

            return (
              <button
                key={item.ingredientId}
                type="button"
                onClick={() => setSelectedItem(item)}
                className={`text-left glass-card p-5 space-y-3 transition ${
                  isSelected
                    ? "border-purple-500/60 shadow-glow-purple"
                    : "hover:border-white/20"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {item.ingredientName}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      คงเหลือ {item.currentStock} {item.purchaseUnit} • ใช้{" "}
                      {item.dailyConsumption} {item.purchaseUnit}/วัน • เหลือ{" "}
                      <strong>{item.daysRemaining} วัน</strong>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badgeClass}`}
                  >
                    {item.riskLevel}
                  </span>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">
                  {item.message}
                </p>

                <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-3.5 py-2.5 text-[11px] text-emerald-300">
                  💡 {item.actionRecommendation}
                </div>

                {(item.suggestedOrder7Days > 0 || item.potentialWasteValue > 0) && (
                  <div className="flex items-center justify-between text-[11px] pt-1">
                    {item.suggestedOrder7Days > 0 ? (
                      <span className="text-sky-300 font-bold">
                        สั่งเพิ่มแนะนำ ({item.orderHorizonDays ?? Math.min(7, item.shelfLifeDays)} วัน):{" "}
                        {item.suggestedOrder7Days}{" "}
                        {item.purchaseUnit} ({formatCurrency(item.suggestedOrderValue)})
                      </span>
                    ) : (
                      <span />
                    )}
                    {item.potentialWasteValue > 0 && (
                      <span className="text-rose-300 font-bold">
                        ความเสี่ยงของเสีย: {formatCurrency(item.potentialWasteValue)}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <AutoPoModal
        open={autoPoOpen}
        onClose={() => setAutoPoOpen(false)}
        onReceived={async (msg) => {
          showToast(msg, "success");
          await Promise.all([refreshCatalog(), loadForecast()]);
        }}
        onError={(msg) => showToast(msg, "danger")}
      />
    </AppShell>
  );
}
