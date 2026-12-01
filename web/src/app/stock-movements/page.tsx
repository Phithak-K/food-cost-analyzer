"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  Download,
  Flame,
  History,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingBag,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/formatters";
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
    badgeClass:
      "bg-emerald-500/15 border-emerald-500/40 text-[#00F5A0]",
    icon: ArrowDownLeft,
  },
  ORDER_DEDUCT: {
    label: "ตัดสต็อกตามบิล POS",
    shortLabel: "ขาย POS",
    badgeClass: "bg-sky-500/15 border-sky-500/40 text-sky-300",
    icon: ShoppingBag,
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

const QUICK_WASTE_REASONS = [
  "วัตถุดิบหมดอายุ (Expired)",
  "ตกหล่น / ชำรุดในครัว",
  "ตัดแต่งเสีย (Trim Waste)",
  "คุณภาพไม่ผ่านเกณฑ์รับเข้า",
];

function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
    });
    const timePart = `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
    return `${datePart} • ${timePart} น.`;
  } catch {
    return iso;
  }
}

export default function StockMovementsPage() {
  const { ingredients, refreshCatalog, showToast } = useApp();

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [summary, setSummary] = useState<StockMovementSummary>({
    totalMovements: 0,
    restockCount: 0,
    orderDeductCount: 0,
    wasteCount: 0,
    adjustmentCount: 0,
  });
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState<FilterType>("ALL");
  const [ingredientFilter, setIngredientFilter] = useState<string>("");
  const [search, setSearch] = useState("");

  // Log Waste Modal state
  const [wasteOpen, setWasteOpen] = useState(false);
  const [wasteIngId, setWasteIngId] = useState("");
  const [wasteAmount, setWasteAmount] = useState("0.5");
  const [wasteRef, setWasteRef] = useState("WASTE-LOG");
  const [wasteNote, setWasteNote] = useState(QUICK_WASTE_REASONS[0]);
  const [submittingWaste, setSubmittingWaste] = useState(false);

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
    void loadMovements();
  }, [loadMovements]);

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

  const selectedWasteIng = useMemo(
    () => ingredients.find((i) => i.id === wasteIngId) || null,
    [ingredients, wasteIngId]
  );

  const parsedWasteAmt = parseFloat(wasteAmount) || 0;
  const wasteExceedsStock =
    selectedWasteIng !== null && parsedWasteAmt > selectedWasteIng.currentStock;

  const openWasteModal = () => {
    const defaultIng =
      ingredients.find((i) => i.currentStock > 0) || ingredients[0];
    setWasteIngId(defaultIng?.id || "");
    setWasteAmount(defaultIng?.purchaseUnit === "g" ? "100" : "0.5");
    setWasteRef("WASTE-LOG");
    setWasteNote(QUICK_WASTE_REASONS[0]);
    setWasteOpen(true);
  };

  const handleLogWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWasteIng || parsedWasteAmt <= 0 || wasteExceedsStock) return;
    setSubmittingWaste(true);
    try {
      await api.recordWaste(selectedWasteIng.id, parsedWasteAmt, {
        referenceCode: wasteRef || "WASTE-LOG",
        note: wasteNote || "ตัดของเสีย/วัตถุดิบชำรุด",
      });
      showToast(
        `บันทึกของเสีย ${selectedWasteIng.name} -${parsedWasteAmt} ${selectedWasteIng.purchaseUnit} เรียบร้อย`,
        "success"
      );
      setWasteOpen(false);
      await Promise.all([refreshCatalog(), loadMovements()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "บันทึกของเสียไม่สำเร็จ",
        "danger"
      );
    } finally {
      setSubmittingWaste(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredMovements.length === 0) {
      showToast("ไม่มีข้อมูลรายการสำหรับส่งออก CSV", "info");
      return;
    }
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
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const rows = filteredMovements.map((m) =>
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
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stock-movements-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`ส่งออกไฟล์ CSV (${filteredMovements.length} รายการ) สำเร็จ`, "success");
  };

  const filterChips: Array<{ id: FilterType; label: string; count?: number }> = [
    { id: "ALL", label: "ทั้งหมด", count: summary.totalMovements },
    { id: "RESTOCK", label: "เติมสต็อก", count: summary.restockCount },
    { id: "ORDER_DEDUCT", label: "ตัดจาก POS", count: summary.orderDeductCount },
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
              <h1 className="text-2xl font-extrabold text-white">
                ประวัติเข้า-ออกคลังสินค้า (Stock Audit Ledger)
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              บันทึกความเคลื่อนไหวทุก Transaction แบบอัตโนมัติใน PostgreSQL
              ทั้งการรับเข้า (RESTOCK), ตัดสต็อก BOM จาก POS, ปรับยอด และบันทึกของเสีย (WASTE)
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
              onClick={openWasteModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 border border-rose-500/45 px-4 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30 transition"
            >
              <Trash2 className="h-4 w-4 text-rose-400" />
              บันทึกของเสีย (Log Waste)
            </button>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>รายการเคลื่อนไหวทั้งหมด</span>
              <History className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-white tabular-nums">
              {formatNumber(summary.totalMovements)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Audit Trail ล่าสุดในระบบคลัง
            </p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>รับเข้า / เติมสต็อก (RESTOCK)</span>
              <ArrowDownLeft className="h-4 w-4 text-[#00F5A0]" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-[#00F5A0] tabular-nums">
              +{formatNumber(summary.restockCount)}
            </p>
            <p className="text-[11px] text-emerald-400/80 mt-1">
              ครั้งที่มีการเติมวัตถุดิบเข้าคลัง
            </p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ตัดสต็อกอัตโนมัติ (POS BOM)</span>
              <ShoppingBag className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2.5 text-2xl font-extrabold text-sky-300 tabular-nums">
              {formatNumber(summary.orderDeductCount)}
            </p>
            <p className="text-[11px] text-sky-400/80 mt-1">
              หักยอดตามสูตรจริงแบบ Atomic
            </p>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>ตัดของเสีย & ปรับยอดคลัง</span>
              <Flame className="h-4 w-4 text-rose-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-extrabold text-rose-300 tabular-nums">
                {formatNumber(summary.wasteCount)}
              </span>
              <span className="text-xs font-semibold text-amber-300">
                • ปรับยอด/ตั้งต้น {formatNumber(summary.adjustmentCount)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              ช่วยตรวจสอบการสูญเสีย (Shrinkage)
            </p>
          </div>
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
                    const meta = MOVEMENT_META[m.movementType] || MOVEMENT_META.ADJUSTMENT;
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
                          {formatNumber(m.quantityChange, 2)} {m.unit}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <span className="text-slate-400">
                            {formatNumber(m.balanceBefore, 2)}
                          </span>
                          <ArrowRight className="inline h-3 w-3 mx-1.5 text-slate-500" />
                          <span className="font-bold text-white">
                            {formatNumber(m.balanceAfter, 2)} {m.unit}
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
                        <td className="px-5 py-3.5 text-slate-400 max-w-xs truncate" title={m.note}>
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

      {/* Log Waste Modal */}
      {wasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setWasteOpen(false)}
        >
          <form
            onSubmit={handleLogWaste}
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
                onClick={() => setWasteOpen(false)}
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
                    ปริมาณของเสีย ({selectedWasteIng?.purchaseUnit || "หน่วย"}) *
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

              {/* Live Balance Preview */}
              {selectedWasteIng && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between ${
                    wasteExceedsStock
                      ? "bg-rose-500/15 border-rose-500/45 text-rose-200"
                      : "bg-white/[0.03] border-white/10 text-slate-300"
                  }`}
                >
                  {wasteExceedsStock ? (
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                      ปริมาณของเสียมากกว่าสต็อกคงเหลือ ({selectedWasteIng.currentStock}{" "}
                      {selectedWasteIng.purchaseUnit})
                    </span>
                  ) : (
                    <>
                      <span>ยอดสต็อกหลังบันทึก:</span>
                      <span className="font-bold tabular-nums">
                        {formatNumber(selectedWasteIng.currentStock, 2)} →{" "}
                        <span className="text-rose-300">
                          {formatNumber(
                            Math.max(0, selectedWasteIng.currentStock - parsedWasteAmt),
                            2
                          )}{" "}
                          {selectedWasteIng.purchaseUnit}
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
                onClick={() => setWasteOpen(false)}
                className="btn-ghost text-xs"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={
                  submittingWaste ||
                  !selectedWasteIng ||
                  parsedWasteAmt <= 0 ||
                  wasteExceedsStock
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-40 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {submittingWaste ? "กำลังบันทึก..." : "ยืนยันตัดของเสีย"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
