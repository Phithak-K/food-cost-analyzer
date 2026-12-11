"use client";

import { useEffect, useState } from "react";
import {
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
import { BlurText } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { formatThaiTime, minutesAgo, playKitchenChime } from "@/lib/formatters";
import type { KdsTicket, Recipe } from "@/types";

type TabType = "ALL" | "COOKING" | "READY" | "SERVED";

export default function KdsPage() {
  const { tickets, recipes, updateTicketStatus, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<TabType>("ALL");
  const [portionRecipe, setPortionRecipe] = useState<Recipe | null>(null);
  const [, setTick] = useState(0);

  // Update elapsed minutes smoothly every 30s
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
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
        {/* Header Bar */}
        <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
              <ChefHat className="h-6 w-6" />
            </div>
            <div>
              <BlurText
                text="จอคิวอาหารในครัว (Kitchen Display System - KDS)"
                className="text-lg font-black text-white tracking-tight"
              />
              <p className="text-xs text-[#B19EEF]/75">
                คุมเวลาเสิร์ฟ อัปเดตสถานะซิงค์เข้าจอ TV ทันที และเปิดดูสเปกตักปรุง (Portion Guide)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => {
                playKitchenChime();
                showToast("ทดสอบเสียงกระดิ่งครัว (Ding!)", "info");
              }}
              className="btn-ghost text-xs py-2 text-amber-300 border-amber-500/30"
              title="ทดสอบเสียงกระดิ่งครัว"
            >
              <BellRing className="h-4 w-4 text-amber-400" />
              กระดิ่งครัว
            </button>

            <div className="flex items-center rounded-xl bg-slate-900/80 p-1 border border-white/10">
              {[
                { key: "ALL" as const, label: `ทั้งหมด (${activeTickets.length})`, dot: null },
                { key: "COOKING" as const, label: `กำลังทำ (${cookingTickets.length})`, dot: "bg-amber-400" },
                { key: "READY" as const, label: `เสร็จแล้ว (${readyTickets.length})`, dot: "bg-emerald-400" },
                { key: "SERVED" as const, label: `เสิร์ฟแล้ว (${servedTickets.length})`, dot: "bg-sky-400" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    activeTab === tab.key
                      ? "bg-emerald-500/20 text-white border border-emerald-500/40"
                      : "text-slate-400 hover:text-slate-200 border border-transparent"
                  }`}
                >
                  {tab.dot && <span className={`h-2 w-2 rounded-full ${tab.dot}`} />}
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tickets Grid */}
        {displayTickets.length === 0 ? (
          <div className="glass-card py-20 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 mb-4">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-bold text-white">
              {activeTab === "SERVED"
                ? "ยังไม่มีประวัติออเดอร์ที่เสิร์ฟแล้ว"
                : "เคลียร์ออเดอร์ในครัวครบแล้ว!"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              เมื่อแคชเชียร์รับออเดอร์จากหน้า Quick POS บิลจะเด้งเข้าจอนี้แบบ Real-Time พร้อมเสียงกระดิ่ง
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayTickets.map((ticket) => {
              const isCooking = ticket.status === "COOKING";
              const isReady = ticket.status === "READY";
              const isServed = ticket.status === "SERVED";
              const mins = minutesAgo(ticket.createdAt);
              const isTakeaway =
                ticket.orderType.includes("กลับบ้าน") ||
                ticket.tableNumber.toLowerCase().includes("takeaway");

              const borderClass = isCooking
                ? "border-amber-500/45 shadow-glow-amber"
                : isReady
                ? "border-emerald-500/40 shadow-glow"
                : "border-sky-500/35";

              return (
                <div
                  key={ticket.id}
                  className={`rounded-2xl bg-gradient-to-b from-[#130C27]/94 to-[#0B0619]/97 [contain:layout_paint] border flex flex-col overflow-hidden ${borderClass}`}
                >
                  {/* Ticket Header */}
                  <div
                    className={`px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 ${
                      isCooking
                        ? "bg-amber-500/10"
                        : isReady
                        ? "bg-emerald-500/10"
                        : "bg-sky-500/10"
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="rounded-lg bg-slate-800 border border-white/10 px-2.5 py-1 text-xs font-extrabold text-white">
                        #{ticket.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                          isTakeaway
                            ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                            : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                        }`}
                      >
                        {isTakeaway ? (
                          <ShoppingBag className="h-3 w-3" />
                        ) : (
                          <Utensils className="h-3 w-3" />
                        )}
                        {isTakeaway ? "กลับบ้าน" : ticket.tableNumber}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatThaiTime(ticket.createdAt)}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isCooking
                          ? mins > 15
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-amber-500/20 text-amber-300"
                          : isReady
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {isCooking
                        ? `${mins} นาทีที่แล้ว`
                        : isReady
                        ? "ปรุงเสร็จแล้ว"
                        : "เสิร์ฟแล้ว"}
                    </span>
                  </div>

                  {/* Dishes List */}
                  <div className="flex-1 p-4 space-y-2.5">
                    {ticket.items.map((item, idx) => (
                      <div
                        key={`${ticket.id}_${item.recipeId}_${idx}`}
                        className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-white/[0.06] last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-extrabold text-[#00F5A0]">
                            {item.quantity}x
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-100 leading-snug">
                              {item.recipeName}
                            </p>
                            {item.note && (
                              <p className="text-[11px] text-amber-300 mt-0.5">
                                หมายเหตุ: {item.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            openPortionGuide(item.recipeId, item.recipeName)
                          }
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/5 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-bold text-[#00F5A0] hover:bg-emerald-500/15 transition"
                        >
                          <Scale className="h-3 w-3" />
                          สเปก
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Action Buttons */}
                  <div className="p-3 border-t border-white/10 bg-slate-950/40 flex items-center gap-2">
                    {isServed ? (
                      <>
                        <div className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 py-2 text-xs font-bold text-sky-300">
                          <CheckCircle2 className="h-4 w-4" />
                          เสิร์ฟถึงโต๊ะแล้ว (Completed)
                        </div>
                        <button
                          onClick={async () => {
                            const ok = await updateTicketStatus(
                              ticket.id,
                              "COOKING",
                              ticket.orderNumber
                            );
                            if (ok) {
                              showToast(
                                `ย้าย #${ticket.orderNumber} กลับไปทำครัวใหม่`,
                                "info"
                              );
                            }
                          }}
                          className="rounded-xl border border-amber-500/50 p-2 text-amber-400 hover:bg-amber-500/15 transition"
                          title="ย้ายกลับไปทำครัว"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          disabled={isCooking}
                          onClick={async () => {
                            const ok = await updateTicketStatus(
                              ticket.id,
                              "COOKING",
                              ticket.orderNumber
                            );
                            if (ok) {
                              showToast(
                                `ออเดอร์ #${ticket.orderNumber} กำลังปรุงอาหาร`,
                                "info"
                              );
                            }
                          }}
                          className={`flex-1 rounded-xl py-2 text-xs font-bold border transition ${
                            isCooking
                              ? "bg-amber-500/20 border-amber-500 text-amber-300"
                              : "bg-transparent border-white/15 text-amber-300 hover:bg-amber-500/10"
                          }`}
                        >
                          กำลังทำ
                        </button>

                        <button
                          disabled={!isCooking}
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
                          className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                            isCooking
                              ? "bg-emerald-500 text-[#0B0F19] hover:brightness-110"
                              : "bg-emerald-500/15 text-emerald-400 cursor-default"
                          }`}
                        >
                          เสร็จแล้ว (Done)
                        </button>

                        {isReady && (
                          <button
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
                            className="flex-1 rounded-xl bg-sky-400 py-2 text-xs font-extrabold text-[#0B0F19] hover:brightness-110 transition"
                          >
                            เสิร์ฟแล้ว
                          </button>
                        )}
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
