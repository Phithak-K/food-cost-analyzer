"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  RotateCcw,
  Scale,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PortionGuideModal } from "@/components/PortionGuideModal";
import { useApp } from "@/context/AppContext";
import { formatThaiTime, minutesAgo, playKitchenChime } from "@/lib/formatters";
import type { KdsTicket, Recipe } from "@/types";

type TabType = "ALL" | "COOKING" | "READY" | "SERVED";

export default function KdsPage() {
  const { tickets, recipes, updateTicketStatus, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<TabType>("ALL");
  const [portionRecipe, setPortionRecipe] = useState<Recipe | null>(null);
  const [, setTick] = useState(0);

  // Update elapsed minutes every 15s for timely kitchen urgency alerts
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const cookingTickets = tickets.filter((t) => t.status === "COOKING");
  const readyTickets = tickets.filter((t) => t.status === "READY");
  const servedTickets = tickets.filter((t) => t.status === "SERVED");
  const activeTickets = tickets.filter((t) => t.status !== "SERVED");

  const displayTickets: KdsTicket[] =
    activeTab === "COOKING"
      ? cookingTickets
      : activeTab === "READY"
      ? readyTickets
      : activeTab === "SERVED"
      ? servedTickets
      : activeTickets;

  const openPortionGuide = (recipeId: string, recipeName: string) => {
    const found =
      recipes.find((r) => r.id === recipeId) ||
      recipes.find((r) => r.name.toLowerCase() === recipeName.toLowerCase());
    if (found) {
      setPortionRecipe(found);
    } else {
      showToast("ไม่พบข้อมูลสเปกสูตรอาหารสำหรับเมนูนี้", "warning");
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Kitchen Header Bar */}
        <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400">
              <ChefHat className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                จอคิวอาหารในครัว (KDS)
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                ฟอนต์ใหญ่ชัดอ่านง่ายจากระยะไกล • ปุ่มกดขนาดใหญ่ซิงค์เข้าจอ TV ทันที
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playKitchenChime();
                showToast("ทดสอบเสียงกระดิ่งครัว (Ding!)", "info");
              }}
              className="btn-ghost text-xs sm:text-sm py-2.5 text-amber-300 border-amber-500/35"
              title="ทดสอบเสียงกระดิ่งครัว"
            >
              <BellRing className="h-4 w-4 text-amber-400" />
              กระดิ่งครัว
            </button>

            <div className="flex items-center rounded-xl bg-white/[0.04] p-1 border border-white/15">
              {[
                {
                  key: "ALL" as const,
                  label: `ค้างทำ (${activeTickets.length})`,
                  dot: null,
                },
                {
                  key: "COOKING" as const,
                  label: `กำลังปรุง (${cookingTickets.length})`,
                  dot: "bg-amber-400",
                },
                {
                  key: "READY" as const,
                  label: `พร้อมเสิร์ฟ (${readyTickets.length})`,
                  dot: "bg-emerald-400",
                },
                {
                  key: "SERVED" as const,
                  label: `เสิร์ฟแล้ว (${servedTickets.length})`,
                  dot: "bg-sky-400",
                },
              ].map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    data-on-accent={active ? "true" : undefined}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-extrabold transition ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {tab.dot && (
                      <span className={`h-2.5 w-2.5 rounded-full ${tab.dot}`} />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* High-Legibility Tickets Grid */}
        {displayTickets.length === 0 ? (
          <div className="glass-card py-24 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 mb-4">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="text-xl font-black text-white">
              {activeTab === "SERVED"
                ? "ยังไม่มีประวัติออเดอร์ที่เสิร์ฟแล้ว"
                : "เคลียร์ออเดอร์ในครัวครบแล้ว!"}
            </h2>
            <p className="text-sm text-slate-400 mt-1.5">
              เมื่อแคชเชียร์ยืนยันออเดอร์จาก Quick POS บิลใหม่จะเด้งเข้าจอนี้ทันทีพร้อมเสียงกระดิ่ง
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {displayTickets.map((ticket) => {
              const isCooking = ticket.status === "COOKING";
              const isReady = ticket.status === "READY";
              const isServed = ticket.status === "SERVED";
              const mins = minutesAgo(ticket.createdAt);
              const isOverdue = isCooking && mins >= 15;
              const isUrgent = isCooking && mins >= 10 && mins < 15;
              const isTakeaway =
                ticket.orderType.includes("กลับบ้าน") ||
                ticket.tableNumber.toLowerCase().includes("takeaway");

              const cardBorderClass = isOverdue
                ? "border-2 border-rose-500 shadow-glow-rose"
                : isUrgent
                ? "border-2 border-orange-500"
                : isCooking
                ? "border-2 border-amber-500/60"
                : isReady
                ? "border-2 border-emerald-500/70"
                : "border border-sky-500/40";

              const headerBgClass = isOverdue
                ? "bg-rose-500/20"
                : isUrgent
                ? "bg-orange-500/20"
                : isCooking
                ? "bg-amber-500/15"
                : isReady
                ? "bg-emerald-500/15"
                : "bg-sky-500/15";

              return (
                <div
                  key={ticket.id}
                  className={`glass-card flex flex-col overflow-hidden ${cardBorderClass}`}
                >
                  {/* Large High-Contrast Ticket Header */}
                  <div
                    className={`px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 ${headerBgClass}`}
                  >
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xl font-black tracking-tight text-white">
                        #{ticket.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-extrabold border ${
                          isTakeaway
                            ? "bg-sky-500/20 border-sky-500/45 text-sky-300"
                            : "bg-emerald-500/20 border-emerald-500/45 text-emerald-300"
                        }`}
                      >
                        {isTakeaway ? (
                          <ShoppingBag className="h-4 w-4" />
                        ) : (
                          <Utensils className="h-4 w-4" />
                        )}
                        {isTakeaway ? "กลับบ้าน" : ticket.tableNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">
                        {formatThaiTime(ticket.createdAt)}
                      </span>
                    </div>

                    <span
                      data-on-accent={isOverdue ? "true" : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                        isOverdue
                          ? "bg-rose-600 text-white animate-pulse"
                          : isUrgent
                          ? "bg-orange-500/25 border border-orange-500/50 text-amber-300"
                          : isCooking
                          ? "bg-amber-500/20 text-amber-300"
                          : isReady
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {isOverdue
                        ? `เร่งด่วน! ${mins} นาที`
                        : isCooking
                        ? `${mins} นาที`
                        : isReady
                        ? "พร้อมเสิร์ฟ"
                        : "เสิร์ฟแล้ว"}
                    </span>
                  </div>

                  {/* Large Scannable Dishes List */}
                  <div className="flex-1 p-4 space-y-3.5">
                    {ticket.items.map((item, idx) => (
                      <div
                        key={`${ticket.id}_${item.recipeId}_${idx}`}
                        className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/[0.08] last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/45 text-base font-black text-[#00F5A0] tabular-nums">
                            {item.quantity}x
                          </span>
                          <div className="min-w-0">
                            <p className="text-base sm:text-lg font-extrabold text-white leading-snug">
                              {item.recipeName}
                            </p>
                            {item.note && (
                              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 px-2.5 py-1 text-xs sm:text-sm font-extrabold text-amber-300">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>{item.note}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openPortionGuide(item.recipeId, item.recipeName)
                          }
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] border border-emerald-500/40 px-3 py-2 text-xs font-extrabold text-[#00F5A0] hover:bg-emerald-500/20 transition"
                        >
                          <Scale className="h-4 w-4" />
                          สเปก
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Oversized Touch-Friendly Kitchen Action Buttons */}
                  <div className="p-3.5 border-t border-white/10 bg-white/[0.02] flex items-center gap-2.5">
                    {isServed ? (
                      <>
                        <div className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-sky-500/15 border border-sky-500/40 py-3 text-sm font-extrabold text-sky-300">
                          <CheckCircle2 className="h-5 w-5" />
                          เสิร์ฟถึงโต๊ะแล้ว
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await updateTicketStatus(
                              ticket.id,
                              "COOKING",
                              ticket.orderNumber
                            );
                            if (ok) {
                              showToast(
                                `ย้าย #${ticket.orderNumber} กลับไปปรุงใหม่`,
                                "info"
                              );
                            }
                          }}
                          className="rounded-xl border border-amber-500/50 p-3 text-amber-400 hover:bg-amber-500/15 transition"
                          title="ย้ายกลับไปปรุงในครัว"
                          aria-label="ย้ายกลับไปปรุงในครัว"
                        >
                          <RotateCcw className="h-5 w-5" />
                        </button>
                      </>
                    ) : isCooking ? (
                      <button
                        type="button"
                        data-on-accent="true"
                        onClick={async () => {
                          const ok = await updateTicketStatus(
                            ticket.id,
                            "READY",
                            ticket.orderNumber
                          );
                          if (ok) {
                            showToast(
                              `ออเดอร์ #${ticket.orderNumber} ปรุงเสร็จพร้อมเสิร์ฟแล้ว!`,
                              "success"
                            );
                          }
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] py-3.5 text-base font-black text-white shadow-sm transition"
                      >
                        <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                        ปรุงเสร็จพร้อมเสิร์ฟ (DONE)
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await updateTicketStatus(
                              ticket.id,
                              "COOKING",
                              ticket.orderNumber
                            );
                            if (ok) {
                              showToast(
                                `ย้าย #${ticket.orderNumber} กลับไปสถานะกำลังปรุง`,
                                "info"
                              );
                            }
                          }}
                          className="rounded-xl border border-amber-500/50 px-3.5 py-3.5 text-xs font-extrabold text-amber-400 hover:bg-amber-500/15 transition"
                          title="ย้ายกลับไปกำลังปรุง"
                        >
                          <RotateCcw className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          data-on-accent="true"
                          onClick={async () => {
                            const ok = await updateTicketStatus(
                              ticket.id,
                              "SERVED",
                              ticket.orderNumber
                            );
                            if (ok) {
                              showToast(
                                `ออเดอร์ #${ticket.orderNumber} เสิร์ฟเรียบร้อยแล้ว!`,
                                "success"
                              );
                            }
                          }}
                          className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-[0.99] py-3.5 text-base font-black text-white shadow-sm transition"
                        >
                          <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                          ยืนยันเสิร์ฟถึงโต๊ะแล้ว (SERVED)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PortionGuideModal
        recipe={portionRecipe}
        onClose={() => setPortionRecipe(null)}
      />
    </AppShell>
  );
}
