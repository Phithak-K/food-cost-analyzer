"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  Download,
  Flame,
  History,
  Package,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Sliders,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LogWasteModal } from "@/components/LogWasteModal";
import { SpotlightCard } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatNumber, formatStockQty, formatThaiDateTime } from "@/lib/formatters";
import type {
  StockMovement,
  StockMovementSummary,
  StockMovementType,
} from "@/types";

type FilterType = "ALL" | StockMovementType;

const MOVEMENT_META: Record<
  StockMovementType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  RESTOCK: {
    label: "เติมสต็อกเข้าคลัง",
    shortLabel: "เติมสต็อก",
    badgeClass: "bg-emerald-500/15 border-emerald-500/40 text-[#00F5A0]",
    icon: ArrowDownLeft,
  },
  ORDER_DEDUCT: {
    label: "ตัดสต็อกตามบิล POS",
    shortLabel: "ขาย POS",
    badgeClass: "bg-sky-500/15 border-sky-500/40 text-sky-300",
    icon: ShoppingBag,
  },
  ORDER_VOID: {
    label: "คืนสต็อกจากยกเลิกบิล (Void)",
    shortLabel: "คืนสต็อก Void",
    badgeClass: "bg-cyan-500/15 border-cyan-500/40 text-cyan-300",
    icon: RotateCcw,
  },
  WASTE: {
    label: "ตัดของเสีย / ชำรุด",
    shortLabel: "ของเสีย",
    badgeClass: "bg-rose-500/15 border-rose-500/40 text-rose-300",
    icon: Flame,
  },
  ADJUSTMENT: {
    label: "ปรับปรุงยอดด้วยตนเอง",
    shortLabel: "ปรับยอด",
    badgeClass: "bg-amber-500/15 border-amber-500/40 text-amber-300",
    icon: Sliders,
  },
  INITIAL: {
    label: "ยอดตั้งต้นวัตถุดิบใหม่",
    shortLabel: "ยอดตั้งต้น",
    badgeClass: "bg-violet-500/15 border-violet-500/40 text-violet-300",
    icon: PackageCheck,
  },
};

function exportMovementsToCsv(rows: StockMovement[]): void {
  const headers = [
    "Created At",
    "Movement Type",
    "Ingredient",
    "Quantity Change",
    "Unit",
    "Balance Before",
    "Balance After",
    "Reference Code",
    "Actor Role",
    "Note",
  ];
  const escapeCell = (val: string | number) => {
    const s = String(val ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csvRows = rows.map((m) =>
    [
      m.createdAt,
      m.movementType,
      m.ingredientName,
      m.quantityChange,
      m.unit,
      m.balanceBefore,
      m.balanceAfter,
      m.referenceCode,
      m.actorRole,
      m.note,
    ]
      .map(escapeCell)
      .join(",")
  );
  const csvContent = "\uFEFF" + [headers.join(","), ...csvRows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `stock-movements-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function StockMovementsPage() {
  const { authVerified, role, ingredients, stockSyncVersion, refreshCatalog, showToast } = useApp();

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [summary, setSummary] = useState<StockMovementSummary>({
    totalMovements: 0,
    restockCount: 0,
    orderDeductCount: 0,
    orderVoidCount: 0,
    wasteCount: 0,
    adjustmentCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<FilterType>("ALL");
  const [ingredientFilter, setIngredientFilter] = useState("");
  const [search, setSearch] = useState("");
  const [wasteOpen, setWasteOpen] = useState(false);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getStockMovements({
        movementType: typeFilter,
        ingredientId: ingredientFilter || undefined,
        limit: 250,
      });
      setMovements(res.data);
      setSummary(res.summary);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "โหลดประวัติเข้า-ออกคลังไม่สำเร็จ",
        "danger"
      );
    } finally {
      setLoading(false);
    }
  }, [typeFilter, ingredientFilter, showToast]);

  useEffect(() => {
    if (!authVerified || role !== "manager") return;
    void loadMovements();
  }, [authVerified, role, loadMovements, stockSyncVersion]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return movements;
    return movements.filter(
      (m) =>
        m.ingredientName.toLowerCase().includes(q) ||
        m.referenceCode.toLowerCase().includes(q) ||
        m.note.toLowerCase().includes(q) ||
        m.actorRole.toLowerCase().includes(q)
    );
  }, [movements, search]);

  const handleExportCsv = () => {
    if (filteredMovements.length === 0) {
      showToast("ไม่มีข้อมูลรายการสำหรับส่งออก CSV", "info");
      return;
    }
    exportMovementsToCsv(filteredMovements);
    showToast(
      `ส่งออกไฟล์ CSV (${filteredMovements.length} รายการ) สำเร็จ`,
      "success"
    );
  };

  const filterChips: Array<{ id: FilterType; label: string; count?: number }> = [
    { id: "ALL", label: "ทั้งหมด", count: summary.totalMovements },
    { id: "RESTOCK", label: "เติมสต็อก", count: summary.restockCount },
    { id: "ORDER_DEDUCT", label: "ตัดจาก POS", count: summary.orderDeductCount },
    { id: "ORDER_VOID", label: "คืนสต็อก Void", count: summary.orderVoidCount },
    { id: "WASTE", label: "ของเสีย (Waste)", count: summary.wasteCount },
    { id: "ADJUSTMENT", label: "ปรับยอด (Adjust)" },
    { id: "INITIAL", label: "ตั้งต้น (Initial)" },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[#00F5A0]">
                <History className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight">
                ประวัติเข้า-ออกคลังสินค้า (Stock Audit Ledger)
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              บันทึกความเคลื่อนไหวทุก Transaction แบบอัตโนมัติในฐานข้อมูล
              ทั้งการรับเข้า (RESTOCK), ตัดสต็อก BOM + Yield จาก POS, ปรับยอด และบันทึกของเสีย (WASTE)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/ingredients" className="btn-ghost text-xs">
              <Package className="h-4 w-4 text-slate-300" />
              กลับหน้าคลังวัตถุดิบ
            </Link>
            <button
              onClick={() => void loadMovements()}
              className="btn-ghost text-xs"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช
            </button>
            <button onClick={handleExportCsv} className="btn-ghost text-xs">
              <Download className="h-4 w-4 text-sky-400" />
              Export CSV
            </button>
            <button
              onClick={() => setWasteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 border border-rose-500/45 px-4 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30 transition"
            >
              <Trash2 className="h-4 w-4 text-rose-400" />
              บันทึกของเสีย (Log Waste)
            </button>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(139, 92, 246, 0.22)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>รายการเคลื่อนไหวทั้งหมด</span>
              <History className="h-4 w-4 text-[#B19EEF]" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-white tabular-nums">
              {formatNumber(summary.totalMovements)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Audit Trail ล่าสุดในระบบคลัง
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(0, 245, 160, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>รับเข้า / เติมสต็อก (RESTOCK)</span>
              <ArrowDownLeft className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-[#00F5A0] tabular-nums">
              +{formatNumber(summary.restockCount)}
            </p>
            <p className="text-[11px] text-emerald-400/80 mt-1">
              ครั้งที่มีการเติมวัตถุดิบเข้าคลัง
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(56, 189, 248, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ตัดสต็อกอัตโนมัติ (POS BOM)</span>
              <ShoppingBag className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2.5 text-2xl font-black text-sky-300 tabular-nums">
              {formatNumber(summary.orderDeductCount)}
            </p>
            <p className="text-[11px] text-sky-400/80 mt-1">
              หักยอดตามสูตรจริงแบบ Atomic
            </p>
          </SpotlightCard>

          <SpotlightCard
            className="p-5"
            spotlightColor="rgba(244, 63, 94, 0.20)"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ตัดของเสีย & ปรับยอดคลัง</span>
              <Flame className="h-4 w-4 text-rose-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-rose-300 tabular-nums">
                {formatNumber(summary.wasteCount)}
              </span>
              <span className="text-xs font-semibold text-amber-300">
                • ปรับยอด/ตั้งต้น {formatNumber(summary.adjustmentCount)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              ช่วยตรวจสอบการสูญเสีย (Shrinkage)
            </p>
          </SpotlightCard>
        </div>

        {/* Filter & Search Bar */}
        <div className="glass-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              {filterChips.map((chip) => {
                const active = typeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    onClick={() => setTypeFilter(chip.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                      active
                        ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                        : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    <span>{chip.label}</span>
                    {chip.count !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                          active
                            ? "bg-emerald-400/20 text-[#00F5A0]"
                            : "bg-white/5 text-slate-400"
                        }`}
                      >
                        {chip.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <select
                value={ingredientFilter}
                onChange={(e) => setIngredientFilter(e.target.value)}
                className="input-dark py-2 text-xs w-full sm:w-56"
              >
                <option value="" className="bg-slate-900">
                  วัตถุดิบทั้งหมด ({ingredients.length})
                </option>
                {ingredients.map((ing) => (
                  <option key={ing.id} value={ing.id} className="bg-slate-900">
                    {ing.name}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาเลขบิล #ORD, วัตถุดิบ, หมายเหตุ..."
                  className="input-dark pl-10 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Audit Ledger Table */}
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
            <p className="text-xs font-bold text-slate-200">
              ตารางบันทึกความเคลื่อนไหวสต็อก ({filteredMovements.length} รายการ)
            </p>
            <p className="text-[11px] text-slate-400">
              Indexed by PostgreSQL Composite Index (ingredient_id, created_at DESC)
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3">วัน-เวลา</th>
                  <th className="px-4 py-3">ประเภท</th>
                  <th className="px-4 py-3">วัตถุดิบ</th>
                  <th className="px-4 py-3 text-right">เปลี่ยนแปลง</th>
                  <th className="px-4 py-3 text-right">คงเหลือ (ก่อน → หลัง)</th>
                  <th className="px-4 py-3">เลขอ้างอิง</th>
                  <th className="px-4 py-3">ผู้ดำเนินการ</th>
                  <th className="px-5 py-3">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading && movements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12 text-center text-slate-400"
                    >
                      กำลังโหลดประวัติเข้า-ออกคลังจาก PostgreSQL...
                    </td>
                  </tr>
                ) : filteredMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12 text-center text-slate-400"
                    >
                      ไม่พบรายการเคลื่อนไหวที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((m) => {
                    const meta =
                      MOVEMENT_META[m.movementType] || MOVEMENT_META.ADJUSTMENT;
                    const Icon = meta.icon;
                    const isPositive = m.quantityChange >= 0;
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-white/[0.03] transition"
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-300 font-medium tabular-nums">
                          {formatThaiDateTime(m.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            <Icon className="h-3 w-3" />
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-slate-100">
                            {m.ingredientName}
                          </p>
                          {m.ingredientId === null && (
                            <span className="text-[10px] text-slate-500">
                              (ลบออกจากรายการหลักแล้ว)
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right whitespace-nowrap font-extrabold tabular-nums ${
                            isPositive ? "text-[#00F5A0]" : "text-rose-400"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {formatStockQty(m.quantityChange)} {m.unit}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <span className="text-slate-400">
                            {formatStockQty(m.balanceBefore)}
                          </span>
                          <ArrowRight className="inline h-3 w-3 mx-1.5 text-slate-500" />
                          <span className="font-bold text-white">
                            {formatStockQty(m.balanceAfter)} {m.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="rounded-md bg-white/[0.06] border border-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                            {m.referenceCode || "-"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-300 font-medium">
                          {m.actorRole}
                        </td>
                        <td
                          className="px-5 py-3.5 text-slate-400 max-w-xs truncate"
                          title={m.note}
                        >
                          {m.note || "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <LogWasteModal
        open={wasteOpen}
        ingredients={ingredients}
        onClose={() => setWasteOpen(false)}
        onSuccess={async (msg) => {
          showToast(msg, "success");
          await Promise.all([refreshCatalog(), loadMovements()]);
        }}
        onError={(msg) => showToast(msg, "danger")}
      />
    </AppShell>
  );
}
