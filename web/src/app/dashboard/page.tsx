"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  ArrowUpDown,
  Download,
  Flame,
  Puzzle,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  Wallet,
  Percent,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  BlurText,
  CountUp,
  SpotlightCard,
  StarBorder,
} from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/formatters";
import type { MenuMatrixAnalytics, MenuMatrixItem } from "@/types";

const QUADRANT_COLORS: Record<MenuMatrixItem["quadrant"], string> = {
  STAR: "#10B981",
  PLOWHORSE: "#F59E0B",
  PUZZLE: "#8B5CF6",
  DOG: "#F43F5E",
};

export default function DashboardPage() {
  const { authVerified, role, stockSyncVersion, showToast } = useApp();
  const [matrix, setMatrix] = useState<MenuMatrixAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedQuadrant, setSelectedQuadrant] = useState<
    "ALL" | MenuMatrixItem["quadrant"]
  >("ALL");
  const [tableSearch, setTableSearch] = useState("");
  const [tableSort, setTableSort] = useState<
    "PROFIT_DESC" | "FC_DESC" | "UNITS_DESC" | "MARGIN_DESC"
  >("PROFIT_DESC");

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getMenuMatrix();
      setMatrix(data);
    } catch {
      showToast("ไม่สามารถโหลดข้อมูล Menu Matrix จาก FastAPI ได้", "danger");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!authVerified || role !== "manager") return;
    void loadMatrix();
  }, [authVerified, role, loadMatrix, stockSyncVersion]);

  const exportCsv = () => {
    if (!matrix) return;
    const headers = [
      "Recipe",
      "Category",
      "Quadrant",
      "SellingPrice",
      "FoodCost",
      "FoodCostPct",
      "Margin",
      "MonthlyUnits",
      "MonthlyProfit",
    ];
    const rows = matrix.items.map((i) => [
      `"${i.name.replace(/"/g, '""')}"`,
      i.category,
      i.quadrant,
      i.sellingPrice,
      i.totalCost,
      i.foodCostPercentage,
      i.contributionMargin,
      i.unitsSold,
      i.totalProfit,
    ]);
    const csv =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `menueng_matrix_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("ส่งออกรายงาน Menu Matrix CSV สำเร็จ", "success");
  };

  const filteredItems = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list =
      matrix?.items.filter((i) => {
        const matchQuad =
          selectedQuadrant === "ALL" || i.quadrant === selectedQuadrant;
        const matchQuery =
          !q ||
          i.name.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q);
        return matchQuad && matchQuery;
      }) || [];

    return [...list].sort((a, b) => {
      if (tableSort === "FC_DESC")
        return b.foodCostPercentage - a.foodCostPercentage;
      if (tableSort === "UNITS_DESC") return b.unitsSold - a.unitsSold;
      if (tableSort === "MARGIN_DESC")
        return b.contributionMargin - a.contributionMargin;
      return b.totalProfit - a.totalProfit;
    });
  }, [matrix, selectedQuadrant, tableSearch, tableSort]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="ภาพรวมธุรกิจ & Menu Engineering Matrix"
              className="text-2xl font-black text-white tracking-tight"
            />
            <p className="text-xs text-[#B19EEF]/75 mt-1">
              วิเคราะห์ความสามารถในการทำกำไรตามหลัก Kasavana & Smith (70% Rule & Weighted Avg CM) คำนวณสดจาก Python FastAPI
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button onClick={loadMatrix} className="btn-ghost text-xs">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              รีเฟรชข้อมูล
            </button>
            <StarBorder onClick={exportCsv} color="#B19EEF">
              <Download className="h-4 w-4 text-[#00F5A0]" />
              Export CSV Report
            </StarBorder>
          </div>
        </div>

        {/* Magic Bento KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SpotlightCard
            className="p-5 hover:-translate-y-0.5"
            spotlightColor="rgba(82, 39, 255, 0.24)"
            borderGlowColor="rgba(177, 158, 239, 0.55)"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B19EEF]/80">
                รายได้คาดการณ์ต่อเดือน
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5227FF]/20 border border-[#B19EEF]/30 text-[#B19EEF]">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-black text-white">
              {matrix ? <CountUp to={matrix.totalRevenue} prefix="฿" /> : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#00F5A0] font-semibold">
              จากทั้งหมด {matrix?.items.length ?? 0} เมนูในระบบ
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 hover:-translate-y-0.5"
            spotlightColor="rgba(0, 245, 160, 0.20)"
            borderGlowColor="rgba(0, 245, 160, 0.55)"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B19EEF]/80">
                กำไรขั้นต้นรวม (Gross Profit)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/30 text-[#00F5A0]">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-black text-[#00F5A0]">
              {matrix ? (
                <CountUp to={matrix.totalGrossProfit} prefix="฿" />
              ) : (
                "—"
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Weighted CM{" "}
              {matrix ? formatCurrency(matrix.averageContributionMargin) : "—"} / จาน
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 hover:-translate-y-0.5"
            spotlightColor="rgba(245, 158, 11, 0.22)"
            borderGlowColor="rgba(245, 158, 11, 0.5)"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B19EEF]/80">
                Food Cost % เฉลี่ยทั้งร้าน
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-3 text-2xl font-black ${
                (matrix?.overallFoodCostPercentage ?? 0) <= 32
                  ? "text-[#00F5A0]"
                  : "text-amber-400"
              }`}
            >
              {matrix ? (
                <CountUp
                  to={matrix.overallFoodCostPercentage}
                  decimals={1}
                  suffix="%"
                />
              ) : (
                "—"
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              เกณฑ์มาตรฐานร้านอาหาร: 25% – 32%
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5 hover:-translate-y-0.5"
            spotlightColor="rgba(168, 85, 247, 0.24)"
            borderGlowColor="rgba(192, 132, 252, 0.55)"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B19EEF]/80">
                เมนู Star / เมนูต้องปรับปรุง (Dog)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 border border-purple-500/35 text-purple-300">
                <Star className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-black text-white">
              <span className="text-[#00F5A0]">
                {matrix ? <CountUp to={matrix.quadrantCounts.stars} /> : 0}
              </span>{" "}
              <span className="text-slate-600 text-lg">/</span>{" "}
              <span className="text-rose-400">
                {matrix ? <CountUp to={matrix.quadrantCounts.dogs} /> : 0}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Plowhorse {matrix?.quadrantCounts.plowhorses ?? 0} • Puzzle{" "}
              {matrix?.quadrantCounts.puzzles ?? 0}
            </p>
          </SpotlightCard>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Scatter Plot: Kasavana & Smith Matrix */}
          <SpotlightCard
            className="xl:col-span-7 p-5"
            spotlightColor="rgba(82, 39, 255, 0.14)"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-white">
                  Kasavana & Smith Menu Matrix (Scatter Plot)
                </h2>
                <p className="text-xs text-slate-400">
                  แกนนอน: ยอดขาย/เดือน (เกณฑ์ 70% Rule: {matrix?.averageUnitsSold ?? 0} จาน) • แกนตั้ง: กำไร/จาน (Weighted Avg CM: {matrix ? formatCurrency(matrix.averageContributionMargin) : "—"})
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Star
                </span>
                <span className="flex items-center gap-1.5 text-amber-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Plowhorse
                </span>
                <span className="flex items-center gap-1.5 text-purple-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> Puzzle
                </span>
                <span className="flex items-center gap-1.5 text-rose-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Dog
                </span>
              </div>
            </div>

            <div className="h-[340px] w-full">
              {matrix && (
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 15, right: 20, bottom: 15, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      type="number"
                      dataKey="unitsSold"
                      name="ยอดขาย/เดือน"
                      stroke="#94A3B8"
                      tick={{ fill: "#94A3B8", fontSize: 11 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="contributionMargin"
                      name="กำไรต่อจาน"
                      stroke="#94A3B8"
                      tick={{ fill: "#94A3B8", fontSize: 11 }}
                      tickFormatter={(v) => `฿${v}`}
                    />
                    <ZAxis type="number" dataKey="totalRevenue" range={[80, 320]} />
                    <ReferenceLine
                      x={matrix.averageUnitsSold}
                      stroke="#64748B"
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine
                      y={matrix.averageContributionMargin}
                      stroke="#64748B"
                      strokeDasharray="4 4"
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload as MenuMatrixItem;
                        return (
                          <div className="rounded-xl bg-[#0F172A] border border-white/15 p-3 shadow-2xl text-xs space-y-1">
                            <p className="font-bold text-white">{item.name}</p>
                            <p
                              className="font-bold"
                              style={{ color: QUADRANT_COLORS[item.quadrant] }}
                            >
                              {item.quadrantName}
                            </p>
                            <p className="text-slate-300">
                              ยอดขาย: <strong>{formatNumber(item.unitsSold)}</strong> จาน/เดือน
                            </p>
                            <p className="text-slate-300">
                              กำไรต่อจาน:{" "}
                              <strong className="text-emerald-400">
                                {formatCurrency(item.contributionMargin)}
                              </strong>{" "}
                              (FC {item.foodCostPercentage}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Scatter data={matrix.items}>
                      {matrix.items.map((entry) => (
                        <Cell
                          key={entry.recipeId}
                          fill={QUADRANT_COLORS[entry.quadrant]}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              )}
            </div>
          </SpotlightCard>

          {/* Bar Chart: Revenue vs Profit by Category */}
          <SpotlightCard
            className="xl:col-span-5 p-5"
            spotlightColor="rgba(0, 245, 160, 0.14)"
          >
            <h2 className="text-base font-bold text-white mb-1">
              รายได้ & กำไรแยกตามหมวดหมู่
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              เปรียบเทียบยอดขายรวมกับกำไรขั้นต้นรายเดือนในแต่ละหมวดอาหาร
            </p>
            <div className="h-[340px] w-full">
              {matrix && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={matrix.categoryBreakdown}
                    margin={{ top: 10, right: 10, left: 0, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      dataKey="category"
                      stroke="#94A3B8"
                      tick={{ fill: "#94A3B8", fontSize: 10 }}
                      angle={-20}
                      textAnchor="end"
                    />
                    <YAxis
                      stroke="#94A3B8"
                      tick={{ fill: "#94A3B8", fontSize: 11 }}
                      tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0D071D",
                        border: "1px solid rgba(177,158,239,0.28)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                      formatter={(val: number) => formatCurrency(val)}
                    />
                    <Bar
                      dataKey="revenue"
                      name="รายได้รวม"
                      fill="#8B5CF6"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="profit"
                      name="กำไรขั้นต้น"
                      fill="#00F5A0"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </SpotlightCard>
        </div>

        {/* 4-Quadrant Strategy Cards */}
        {matrix && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                key: "STAR" as const,
                title: "Star (ดาวเด่น)",
                count: matrix.quadrantCounts.stars,
                desc: matrix.recommendations.starStrategy,
                icon: Star,
                color: "text-emerald-400",
                border: "border-emerald-500/30",
                bg: "bg-emerald-500/10",
              },
              {
                key: "PLOWHORSE" as const,
                title: "Plowhorse (ม้างาน)",
                count: matrix.quadrantCounts.plowhorses,
                desc: matrix.recommendations.plowhorseStrategy,
                icon: Flame,
                color: "text-amber-400",
                border: "border-amber-500/30",
                bg: "bg-amber-500/10",
              },
              {
                key: "PUZZLE" as const,
                title: "Puzzle (ปริศนา)",
                count: matrix.quadrantCounts.puzzles,
                desc: matrix.recommendations.puzzleStrategy,
                icon: Puzzle,
                color: "text-purple-400",
                border: "border-purple-500/30",
                bg: "bg-purple-500/10",
              },
              {
                key: "DOG" as const,
                title: "Dog (ปรับปรุง/ตัดออก)",
                count: matrix.quadrantCounts.dogs,
                desc: matrix.recommendations.dogStrategy,
                icon: TrendingDown,
                color: "text-rose-400",
                border: "border-rose-500/30",
                bg: "bg-rose-500/10",
              },
            ].map((q) => {
              const Icon = q.icon;
              const active = selectedQuadrant === q.key;
              return (
                <button
                  key={q.key}
                  onClick={() =>
                    setSelectedQuadrant(active ? "ALL" : q.key)
                  }
                  className={`text-left glass-card p-4 transition-all ${
                    active ? `${q.border} ${q.bg}` : "hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`inline-flex items-center gap-2 text-sm font-bold ${q.color}`}>
                      <Icon className="h-4 w-4" />
                      {q.title}
                    </span>
                    <span className={`text-lg font-extrabold ${q.color}`}>
                      {q.count}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {q.desc}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Matrix Ranking Table */}
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">
                ตารางจัดอันดับประสิทธิภาพเมนู ({filteredItems.length} รายการ)
              </h2>
              <p className="text-xs text-slate-400">
                คลิกการ์ด Quadrant ด้านบน หรือค้นหาและเรียงลำดับเมนูเพื่อวิเคราะห์จุดทำกำไร
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="ค้นหาชื่อเมนู / หมวด..."
                  className="input-dark pl-8 py-1.5 text-xs"
                />
              </div>
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B19EEF]" />
                <select
                  value={tableSort}
                  onChange={(e) =>
                    setTableSort(
                      e.target.value as
                        | "PROFIT_DESC"
                        | "FC_DESC"
                        | "UNITS_DESC"
                        | "MARGIN_DESC"
                    )
                  }
                  aria-label="เรียงลำดับตาราง Matrix"
                  className="rounded-xl bg-[#130B28] border border-[#B19EEF]/25 pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-200 focus:outline-none focus:border-violet-400"
                >
                  <option value="PROFIT_DESC">กำไรรวม/เดือน สูงสุด</option>
                  <option value="FC_DESC">Food Cost % สูงสุด</option>
                  <option value="UNITS_DESC">ยอดขาย/เดือน สูงสุด</option>
                  <option value="MARGIN_DESC">กำไร/จาน สูงสุด</option>
                </select>
              </div>
              {selectedQuadrant !== "ALL" && (
                <button
                  onClick={() => setSelectedQuadrant("ALL")}
                  className="btn-ghost text-xs py-1.5"
                >
                  แสดงทุกกลุ่ม
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#120A24] text-slate-300 uppercase text-[11px] border-b border-[#B19EEF]/15">
                <tr>
                  <th className="px-5 py-3">ชื่อเมนู</th>
                  <th className="px-4 py-3">กลุ่ม Matrix</th>
                  <th className="px-4 py-3 text-right">ราคาขาย</th>
                  <th className="px-4 py-3 text-right">ต้นทุน</th>
                  <th className="px-4 py-3 text-right">Food Cost %</th>
                  <th className="px-4 py-3 text-right">กำไร/จาน</th>
                  <th className="px-4 py-3 text-right">ยอดขาย/เดือน</th>
                  <th className="px-5 py-3 text-right">กำไรรวม/เดือน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredItems.map((item) => (
                  <tr key={item.recipeId} className="hover:bg-white/[0.03] transition">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-100">{item.name}</p>
                      <p className="text-[11px] text-slate-500">{item.category}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold border"
                        style={{
                          color: QUADRANT_COLORS[item.quadrant],
                          backgroundColor: `${QUADRANT_COLORS[item.quadrant]}18`,
                          borderColor: `${QUADRANT_COLORS[item.quadrant]}40`,
                        }}
                      >
                        {item.quadrantName}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-200">
                      {formatCurrency(item.sellingPrice)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-400">
                      {formatCurrency(item.totalCost, 2)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-bold ${
                        item.foodCostPercentage <= 30
                          ? "text-emerald-400"
                          : item.foodCostPercentage <= 35
                          ? "text-amber-400"
                          : "text-rose-400"
                      }`}
                    >
                      {formatPercent(item.foodCostPercentage)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#00F5A0]">
                      {formatCurrency(item.contributionMargin)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-200">
                      {formatNumber(item.unitsSold)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-extrabold text-white">
                      {formatCurrency(item.totalProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
