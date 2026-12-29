"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  ArrowUpDown,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  Flame,
  Package,
  RefreshCw,
  Search,
  ShoppingBasket,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AutoPoModal } from "@/components/AutoPoModal";
import { SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/formatters";
import type { ForecastSummary, IngredientForecast } from "@/types";

const DAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
type RiskFilter = "ALL" | "CRITICAL" | "WARNING" | "SAFE";
type ForecastSort = "RISK" | "DAYS_ASC" | "WASTE_DESC" | "ORDER_DESC";

const RISK_PRIORITY: Record<IngredientForecast["riskLevel"], number> = {
  CRITICAL: 0,
  WARNING: 1,
  SAFE: 2,
};

export default function ForecastPage() {
  const { authVerified, role, stockSyncVersion, refreshCatalog, showToast } =
    useApp();
  const [data, setData] = useState<ForecastSummary | null>(null);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<ForecastSort>("RISK");
  const [selectedItem, setSelectedItem] = useState<IngredientForecast | null>(
    null
  );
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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (data?.items || []).filter((item) => {
      const matchRisk = riskFilter === "ALL" || item.riskLevel === riskFilter;
      const matchQuery =
        !q ||
        item.ingredientName.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q);
      return matchRisk && matchQuery;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "DAYS_ASC") return a.daysRemaining - b.daysRemaining;
      if (sortBy === "WASTE_DESC")
        return b.potentialWasteValue - a.potentialWasteValue;
      if (sortBy === "ORDER_DESC")
        return b.suggestedOrderValue - a.suggestedOrderValue;
      const diff = RISK_PRIORITY[a.riskLevel] - RISK_PRIORITY[b.riskLevel];
      if (diff !== 0) return diff;
      return a.daysRemaining - b.daysRemaining;
    });
  }, [data, riskFilter, search, sortBy]);

  // Keep selectedItem synced if filtered list changes and current selection is not in it
  useEffect(() => {
    if (filteredItems.length === 0) return;
    if (
      !selectedItem ||
      !filteredItems.some((i) => i.ingredientId === selectedItem.ingredientId)
    ) {
      setSelectedItem(filteredItems[0]);
    }
  }, [filteredItems, selectedItem]);

  const trendChartData =
    selectedItem?.projected7DayTrend.map((val, idx) => ({
      day:
        selectedItem.projected7DayLabels?.[idx] ||
        DAY_LABELS[idx] ||
        `D+${idx + 1}`,
      usage: val,
    })) || [];

  const getBadgeStyle = (risk: IngredientForecast["riskLevel"]) =>
    risk === "CRITICAL"
      ? "bg-rose-500/20 border-rose-500/45 text-rose-300"
      : risk === "WARNING"
      ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
      : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300";

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-black text-white tracking-tight">
                พยากรณ์ยอดใช้ & ป้องกันของเสีย (AI Forecast)
              </h1>
              <span className="rb-pill">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                <span>Python + NumPy</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              คลิกเลือกรายการฝั่งซ้ายเพื่อดูกราฟพยากรณ์ 7 วันและคำแนะนำฝั่งขวาได้ทันทีโดยไม่ต้องเลื่อนขึ้นลง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => void loadForecast()}
              className="btn-ghost text-xs"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              คำนวณใหม่
            </button>
            <button
              type="button"
              onClick={() => setAutoPoOpen(true)}
              className="btn-primary text-xs"
            >
              <ClipboardList className="h-4 w-4" />
              สร้างใบสั่งซื้อ (Smart Auto-PO)
            </button>
          </div>
        </div>

        {/* Interactive KPI Strip — click to filter instantly */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() =>
              setRiskFilter(riskFilter === "CRITICAL" ? "ALL" : "CRITICAL")
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                riskFilter === "CRITICAL"
                  ? "border-rose-400/75 shadow-glow-rose"
                  : "border-rose-500/30 hover:border-rose-400/55"
              }`}
              spotlightColor="rgba(244, 63, 94, 0.22)"
              borderGlowColor="rgba(244, 63, 94, 0.55)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>วิกฤต (Critical)</span>
                <AlertOctagon className="h-4 w-4 text-rose-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-rose-400 tabular-nums">
                {data ? `${data.criticalItemsCount} รายการ` : "0 รายการ"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                คลิกเพื่อกรองเฉพาะกลุ่มวิกฤต
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() =>
              setRiskFilter(riskFilter === "WARNING" ? "ALL" : "WARNING")
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                riskFilter === "WARNING"
                  ? "border-amber-400/75 shadow-glow-amber"
                  : "border-amber-500/30 hover:border-amber-400/55"
              }`}
              spotlightColor="rgba(245, 158, 11, 0.22)"
              borderGlowColor="rgba(245, 158, 11, 0.55)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>เสี่ยงของเสีย / เฝ้าระวัง</span>
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-amber-300 tabular-nums">
                {data ? formatCurrency(data.totalWasteValueAtRisk) : "—"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                เฝ้าระวัง {data?.warningItemsCount ?? 0} รายการ (คลิกกรอง)
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() => setAutoPoOpen(true)}
            className="text-left"
          >
            <SpotlightCard
              className="p-4 h-full border-emerald-500/30 hover:border-emerald-400/60"
              spotlightColor="rgba(0, 245, 160, 0.20)"
              borderGlowColor="rgba(0, 245, 160, 0.55)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>งบสั่งซื้อแนะนำ</span>
                <ShoppingBasket className="h-4 w-4 text-[#00F5A0]" />
              </div>
              <p className="mt-2 text-2xl font-black text-[#00F5A0] tabular-nums">
                {data ? formatCurrency(data.suggestedOrderTotalValue) : "—"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                คลิกเปิดใบสั่งซื้อ Smart Auto-PO
              </p>
            </SpotlightCard>
          </button>

          <button
            type="button"
            onClick={() =>
              setRiskFilter(riskFilter === "SAFE" ? "ALL" : "SAFE")
            }
            className="text-left"
          >
            <SpotlightCard
              className={`p-4 h-full ${
                riskFilter === "SAFE"
                  ? "border-violet-400/75 shadow-glow-purple"
                  : "hover:border-[#B19EEF]/40"
              }`}
              spotlightColor="rgba(139, 92, 246, 0.22)"
              borderGlowColor="rgba(177, 158, 239, 0.55)"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>สต็อกปลอดภัย (Safe)</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-white tabular-nums">
                {data ? `${data.safeItemsCount} รายการ` : "0 รายการ"}
              </p>
              <p className="text-[11px] text-[#B19EEF]/75 mt-0.5">
                วิเคราะห์จาก {data?.totalOrdersAnalyzed ?? 0} ออเดอร์ (14 วัน)
              </p>
            </SpotlightCard>
          </button>
        </div>

        {/* Master-Detail Split Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Searchable, Filterable Master List */}
          <div className="lg:col-span-5 glass-card overflow-hidden flex flex-col">
            {/* Sticky Controls */}
            <div className="p-3.5 border-b border-white/[0.08] space-y-3 bg-[#0D071D]/85">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ค้นหาวัตถุดิบ (เช่น Salmon, Wagyu)..."
                    className="input-dark pl-9 py-2 text-xs"
                  />
                </div>
                <div className="relative shrink-0">
                  <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B19EEF]" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ForecastSort)}
                    aria-label="เรียงลำดับรายการ"
                    className="rounded-xl bg-[#130B28] border border-[#B19EEF]/25 pl-8 pr-3 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:border-violet-400"
                  >
                    <option value="RISK">เสี่ยงสูงก่อน</option>
                    <option value="DAYS_ASC">เหลือน้อยวันสุด</option>
                    <option value="WASTE_DESC">เสี่ยงของเสียสูงสุด</option>
                    <option value="ORDER_DESC">งบสั่งซื้อสูงสุด</option>
                  </select>
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(["ALL", "CRITICAL", "WARNING", "SAFE"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRiskFilter(r)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition ${
                      riskFilter === r
                        ? "bg-[#5227FF]/25 border-[#B19EEF]/60 text-white"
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
            </div>

            {/* Scrollable Master List */}
            <div className="divide-y divide-white/[0.06] max-h-[540px] lg:max-h-[calc(100vh-305px)] overflow-y-auto">
              {loading && !data ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white/[0.04] p-3.5 space-y-2 animate-pulse"
                    >
                      <div className="h-3.5 w-2/3 rounded bg-white/10" />
                      <div className="h-2.5 w-1/2 rounded bg-white/[0.06]" />
                    </div>
                  ))}
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  ไม่พบวัตถุดิบที่ตรงกับเงื่อนไขการกรอง
                </div>
              ) : (
                filteredItems.map((item) => {
                  const isSelected =
                    selectedItem?.ingredientId === item.ingredientId;
                  const coveragePct = Math.min(
                    100,
                    Math.round((item.daysRemaining / Math.max(1, item.shelfLifeDays)) * 100)
                  );
                  const barColor =
                    item.riskLevel === "CRITICAL"
                      ? "bg-rose-400"
                      : item.riskLevel === "WARNING"
                      ? "bg-amber-400"
                      : "bg-[#00F5A0]";

                  return (
                    <button
                      key={item.ingredientId}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className={`w-full text-left px-4 py-3.5 transition relative ${
                        isSelected
                          ? "bg-gradient-to-r from-[#5227FF]/24 via-[#1B103A]/85 to-transparent"
                          : "hover:bg-white/[0.03]"
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gradient-to-b from-[#B19EEF] to-[#00F5A0]"
                        />
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3
                            className={`text-xs font-bold truncate ${
                              isSelected ? "text-white" : "text-slate-100"
                            }`}
                          >
                            {item.ingredientName}
                          </h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            คงเหลือ {item.currentStock} {item.purchaseUnit} • ใช้{" "}
                            {item.dailyConsumption}/วัน
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${getBadgeStyle(
                            item.riskLevel
                          )}`}
                        >
                          {item.riskLevel}
                        </span>
                      </div>

                      {/* Mini Stock Coverage Bar + Quick Highlight */}
                      <div className="mt-2.5 flex items-center justify-between gap-3 text-[11px]">
                        <div className="flex-1 flex items-center gap-2 min-w-0">
                          <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.max(6, coveragePct)}%` }}
                            />
                          </div>
                          <span className="shrink-0 font-bold text-slate-300">
                            {item.daysRemaining} วัน
                          </span>
                        </div>

                        {item.suggestedOrderValue > 0 ? (
                          <span className="shrink-0 text-sky-300 font-bold">
                            สั่ง +{formatCurrency(item.suggestedOrderValue)}
                          </span>
                        ) : item.potentialWasteValue > 0 ? (
                          <span className="shrink-0 text-rose-300 font-bold">
                            เสี่ยง {formatCurrency(item.potentialWasteValue)}
                          </span>
                        ) : (
                          <span className="shrink-0 text-emerald-400 font-semibold">
                            สมดุลดี
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: Sticky Detail & 7-Day NumPy Chart Panel */}
          <div className="lg:col-span-7 lg:sticky lg:top-0 space-y-4">
            {selectedItem ? (
              <SpotlightCard
                className="p-5 space-y-5"
                spotlightColor="rgba(82, 39, 255, 0.16)"
              >
                {/* Detail Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${getBadgeStyle(
                          selectedItem.riskLevel
                        )}`}
                      >
                        {selectedItem.riskLevel}
                      </span>
                      {selectedItem.activeHistoryDays !== undefined &&
                        selectedItem.activeHistoryDays >= 3 && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                              (selectedItem.trendSlopePercent ?? 0) > 1
                                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                : (selectedItem.trendSlopePercent ?? 0) < -1
                                ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                                : "bg-sky-500/15 border-sky-500/40 text-sky-300"
                            }`}
                          >
                            <TrendingUp className="h-3 w-3" />
                            แนวโน้ม 7 วัน:{" "}
                            {(selectedItem.trendSlopePercent ?? 0) > 0
                              ? "+"
                              : ""}
                            {(selectedItem.trendSlopePercent ?? 0).toFixed(1)}%
                            (บิลจริง {selectedItem.activeHistoryDays}/7 วัน)
                          </span>
                        )}
                    </div>
                    <h2 className="mt-2 text-lg font-black text-white">
                      {selectedItem.ingredientName}
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {selectedItem.message}
                    </p>
                  </div>
                </div>

                {/* 4 Quick Metric Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                    <span className="flex items-center gap-1 text-[10.5px] text-slate-400">
                      <Package className="h-3 w-3 text-[#B19EEF]" /> คงเหลือ
                    </span>
                    <p className="mt-1 text-base font-extrabold text-white">
                      {selectedItem.currentStock} {selectedItem.purchaseUnit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                    <span className="flex items-center gap-1 text-[10.5px] text-slate-400">
                      <Flame className="h-3 w-3 text-amber-400" /> ใช้เฉลี่ย/วัน
                    </span>
                    <p className="mt-1 text-base font-extrabold text-amber-300">
                      {selectedItem.dailyConsumption} {selectedItem.purchaseUnit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                    <span className="flex items-center gap-1 text-[10.5px] text-slate-400">
                      <Clock className="h-3 w-3 text-sky-400" /> พอใช้ได้อีก
                    </span>
                    <p
                      className={`mt-1 text-base font-extrabold ${
                        selectedItem.daysRemaining <= 2
                          ? "text-rose-400"
                          : "text-[#00F5A0]"
                      }`}
                    >
                      {selectedItem.daysRemaining} วัน
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                    <span className="flex items-center gap-1 text-[10.5px] text-slate-400">
                      <Sparkles className="h-3 w-3 text-purple-400" /> อายุเก็บรักษา
                    </span>
                    <p className="mt-1 text-base font-extrabold text-slate-200">
                      ~{selectedItem.shelfLifeDays} วัน
                    </p>
                  </div>
                </div>

                {/* 7-Day NumPy Forecast Chart */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#B19EEF]">
                      กราฟพยากรณ์ยอดใช้ 7 วันข้างหน้า (NumPy Seasonal + Trend)
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      หน่วย: {selectedItem.purchaseUnit}/วัน
                    </span>
                  </div>
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendChartData}>
                        <defs>
                          <linearGradient
                            id="usageGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#8B5CF6"
                              stopOpacity={0.45}
                            />
                            <stop
                              offset="95%"
                              stopColor="#8B5CF6"
                              stopOpacity={0.0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.06)"
                        />
                        <XAxis
                          dataKey="day"
                          stroke="#94A3B8"
                          tick={{ fill: "#94A3B8", fontSize: 12 }}
                        />
                        <YAxis
                          stroke="#94A3B8"
                          tick={{ fill: "#94A3B8", fontSize: 11 }}
                        />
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
                </div>

                {/* Action Recommendation & Financial Callout */}
                <div className="rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 p-4 text-xs text-emerald-200 leading-relaxed">
                  <p className="font-extrabold text-[#00F5A0] mb-1">
                    💡 คำแนะนำเชิงปฏิบัติจาก AI
                  </p>
                  <p>{selectedItem.actionRecommendation}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-sky-500/[0.08] border border-sky-500/25 p-3.5">
                    <p className="text-[11px] text-sky-300 font-bold">
                      ปริมาณสั่งซื้อแนะนำ (
                      {selectedItem.orderHorizonDays ??
                        Math.min(7, selectedItem.shelfLifeDays)}{" "}
                      วัน)
                    </p>
                    <p className="mt-1 text-base font-black text-white">
                      {selectedItem.suggestedOrder7Days > 0
                        ? `${selectedItem.suggestedOrder7Days} ${selectedItem.purchaseUnit}`
                        : "ยังไม่จำเป็นต้องสั่งเพิ่ม"}
                    </p>
                    {selectedItem.suggestedOrderValue > 0 && (
                      <p className="text-[11px] text-sky-300/90 mt-0.5">
                        งบประมาณ ~
                        {formatCurrency(selectedItem.suggestedOrderValue)}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-rose-500/[0.08] border border-rose-500/25 p-3.5">
                    <p className="text-[11px] text-rose-300 font-bold">
                      มูลค่าความเสี่ยงเน่าเสียก่อนใช้หมด
                    </p>
                    <p className="mt-1 text-base font-black text-white">
                      {selectedItem.potentialWasteValue > 0
                        ? formatCurrency(selectedItem.potentialWasteValue)
                        : "฿0 (ไม่พบความเสี่ยง)"}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      คำนวณจากอายุเก็บรักษา {selectedItem.shelfLifeDays} วัน
                    </p>
                  </div>
                </div>
              </SpotlightCard>
            ) : (
              <div className="glass-card p-12 text-center text-sm text-slate-400">
                เลือกวัตถุดิบจากรายการด้านซ้ายเพื่อดูรายละเอียดการพยากรณ์
              </div>
            )}
          </div>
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
