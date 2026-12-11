"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Columns2,
  Lock,
  Monitor,
  ShoppingBag,
  Sparkles,
  Utensils,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ManagerPinModal } from "@/components/ManagerPinModal";
import {
  AuroraBackground,
  ParticlesCanvas,
  ShinyText,
} from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { playKitchenChime } from "@/lib/formatters";
import type { KdsTicket } from "@/types";

type DisplayMode = "CUSTOMER" | "RUNNER" | "HYBRID";

export default function BigScreenDisplayPage() {
  const {
    role,
    authVerified,
    tickets,
    wsStatus,
    updateTicketStatus,
    showToast,
    soundEnabled,
    setSoundEnabled,
  } = useApp();
  const [mode, setMode] = useState<DisplayMode>("HYBRID");
  const [clock, setClock] = useState("");
  const [pendingServeTicket, setPendingServeTicket] = useState<KdsTicket | null>(null);
  const canMarkServed =
    authVerified && (role === "manager" || role === "kitchen");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        `${String(now.getHours()).padStart(2, "0")}:${String(
          now.getMinutes()
        ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const cookingTickets = tickets.filter((t) => t.status === "COOKING");
  const readyTickets = tickets.filter((t) => t.status === "READY");
  const servedTickets = tickets.filter((t) => t.status === "SERVED");

  const renderQueueTicket = (ticket: KdsTicket, variant: "preparing" | "ready") => {
    const isTakeaway =
      ticket.orderType.includes("กลับบ้าน") ||
      ticket.tableNumber.toLowerCase().includes("takeaway");

    return (
      <div
        key={ticket.id}
        className={`rounded-2xl border p-5 text-center transition-all ${
          variant === "ready"
            ? "bg-emerald-500/15 border-emerald-400/60 shadow-glow"
            : "bg-slate-900/90 border-amber-500/35"
        }`}
      >
        <p
          className={`text-3xl font-black tracking-tight ${
            variant === "ready" ? "text-[#00F5A0]" : "text-white"
          }`}
        >
          #{ticket.orderNumber}
        </p>
        <div className="mt-2.5 flex justify-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold border ${
              isTakeaway
                ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
            }`}
          >
            {isTakeaway ? (
              <ShoppingBag className="h-3.5 w-3.5" />
            ) : (
              <Utensils className="h-3.5 w-3.5" />
            )}
            {isTakeaway ? "กลับบ้าน (Takeaway)" : ticket.tableNumber}
          </span>
        </div>
      </div>
    );
  };

  const renderRunnerPanel = () => (
    <div className="flex flex-col h-full bg-[#080316]/92">
      <div className="px-6 py-4 bg-sky-500/10 border-b border-sky-500/25 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-sky-300 font-extrabold text-base">
          <Utensils className="h-5 w-5" />
          จุดรับส่งอาหารพนักงาน (Food Runner Dispatch)
        </div>
        <span className="rounded-full bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-sky-300">
          รอเสิร์ฟ: {readyTickets.length} ออเดอร์
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {readyTickets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-[#00F5A0] mb-4">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-extrabold text-white">เสิร์ฟครบทุกโต๊ะแล้ว!</h3>
            <p className="text-sm text-slate-400 mt-1">
              ไม่มีอาหารที่ค้างเสิร์ฟในช่องวางอาหารหน้าร้าน
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {readyTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="rounded-2xl bg-[#0F172A] border border-emerald-500/40 p-5 flex flex-col justify-between shadow-glow"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-2xl font-black text-[#00F5A0]">
                      #{ticket.orderNumber}
                    </span>
                    <span className="rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-extrabold text-emerald-300">
                      {ticket.tableNumber}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-200 mb-4">
                    {ticket.items.map((it, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <span className="font-extrabold text-[#00F5A0]">
                          {it.quantity}x
                        </span>
                        <span className="truncate">{it.recipeName}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  onClick={async () => {
                    if (!canMarkServed) {
                      setPendingServeTicket(ticket);
                      return;
                    }
                    const ok = await updateTicketStatus(
                      ticket.id,
                      "SERVED",
                      ticket.orderNumber
                    );
                    if (ok) {
                      showToast(`เสิร์ฟ #${ticket.orderNumber} เรียบร้อย`, "success");
                    }
                  }}
                  className="w-full btn-primary py-2.5 text-sm"
                >
                  {canMarkServed ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  {canMarkServed
                    ? "ยืนยันเสิร์ฟถึงโต๊ะแล้ว (Mark Served)"
                    : "ยืนยัน PIN พนักงานครัวเพื่อเสิร์ฟ"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Served Footer */}
      {servedTickets.length > 0 && (
        <div className="px-6 py-3 border-t border-white/10 bg-slate-950/60 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-slate-400 shrink-0 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> เสิร์ฟแล้วล่าสุด:
          </span>
          {servedTickets.slice(0, 6).map((t) => (
            <span
              key={t.id}
              className="shrink-0 rounded-lg bg-sky-500/15 border border-sky-500/30 px-2.5 py-1 text-[11px] font-bold text-sky-300"
            >
              {t.tableNumber} (#{t.orderNumber})
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#060010] text-white flex flex-col overflow-hidden">
      <AuroraBackground variant="hero" />
      <ParticlesCanvas count={20} />

      {/* Top TV Header */}
      <header className="relative z-10 h-16 px-5 bg-[#090415]/90 backdrop-blur-md border-b border-[#B19EEF]/[0.14] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#5227FF]/35 to-sky-500/25 border border-[#B19EEF]/40 text-[#B19EEF] shadow-glow-purple">
            <Monitor className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black leading-tight">
              <ShinyText text="MenuEng TV Live Display" speed={4.5} />
            </h1>
            <p className="text-xs font-mono text-[#00F5A0]">{clock || "--:--:--"}</p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center rounded-xl bg-slate-900 p-1 border border-white/10">
          {[
            { key: "CUSTOMER" as const, label: `เรียกคิวลูกค้า (${readyTickets.length})` },
            { key: "RUNNER" as const, label: `จุดเสิร์ฟพนักงาน (${readyTickets.length})` },
            { key: "HYBRID" as const, label: "จอคู่ไฮบริด", icon: Columns2 },
          ].map((m) => (
            <button
              key={m.key}
              onClick={() => setMode(m.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                mode === m.key
                  ? "bg-emerald-500/20 text-[#00F5A0] border border-emerald-500/50"
                  : "text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold border ${
              wsStatus === "connected"
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
            LIVE
          </span>

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="rounded-lg p-2 bg-white/5 hover:bg-white/10 text-slate-300"
            title="เปิด/ปิดเสียงแจ้งเตือน"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" />
            )}
          </button>

          <button
            onClick={() => {
              playKitchenChime();
              showToast("ทดสอบเสียงเรียกคิว TV", "info");
            }}
            className="rounded-lg p-2 bg-white/5 hover:bg-white/10 text-amber-400"
            title="ทดสอบเสียงกระดิ่ง"
          >
            <Bell className="h-4 w-4" />
          </button>

          <Link
            href="/kds"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ปิดจอใหญ่
          </Link>
        </div>
      </header>

      {/* Main Split Board */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12">
        {mode !== "RUNNER" && (
          <>
            {/* Preparing Column */}
            <div
              className={`${
                mode === "HYBRID" ? "lg:col-span-3" : "lg:col-span-5"
              } border-r border-white/10 flex flex-col`}
            >
              <div className="px-5 py-4 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between">
                <span className="font-extrabold text-amber-400 text-sm">
                  ⏳ กำลังปรุงอาหาร (PREPARING)
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-xs font-black text-[#0B0F19]">
                  {cookingTickets.length}
                </span>
              </div>
              <div className="flex-1 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 content-start">
                {cookingTickets.length === 0 ? (
                  <p className="text-center text-sm text-slate-500 py-16">
                    ไม่มีคิวที่กำลังปรุง
                  </p>
                ) : (
                  cookingTickets.map((t) => renderQueueTicket(t, "preparing"))
                )}
              </div>
            </div>

            {/* Ready for Pickup Column */}
            <div
              className={`${
                mode === "HYBRID"
                  ? "lg:col-span-3 border-r border-white/10"
                  : "lg:col-span-7"
              } flex flex-col`}
            >
              <div className="px-5 py-4 bg-emerald-500/10 border-b border-emerald-500/25 flex items-center justify-between">
                <span className="font-extrabold text-[#00F5A0] text-sm">
                  🔔 เชิญรับอาหาร (READY FOR PICKUP)
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-xs font-black text-[#0B0F19]">
                  {readyTickets.length}
                </span>
              </div>
              <div className="flex-1 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 content-start">
                {readyTickets.length === 0 ? (
                  <div className="py-20 text-center text-slate-500">
                    <CheckCircle2 className="h-10 w-10 mx-auto mb-2 opacity-40" />
                    <p className="text-sm">ยังไม่มีอาหารที่พร้อมรับ</p>
                  </div>
                ) : (
                  readyTickets.map((t) => renderQueueTicket(t, "ready"))
                )}
              </div>
            </div>
          </>
        )}

        {/* Runner Dispatch Panel */}
        {mode !== "CUSTOMER" && (
          <div className={mode === "HYBRID" ? "lg:col-span-6" : "lg:col-span-12"}>
            {renderRunnerPanel()}
          </div>
        )}
      </div>

      <ManagerPinModal
        open={pendingServeTicket !== null}
        targetRole="kitchen"
        onClose={() => setPendingServeTicket(null)}
        onSuccess={async () => {
          const target = pendingServeTicket;
          setPendingServeTicket(null);
          if (!target) return;
          const ok = await updateTicketStatus(
            target.id,
            "SERVED",
            target.orderNumber
          );
          if (ok) {
            showToast(`ยืนยันสิทธิ์ครัวและเสิร์ฟ #${target.orderNumber} เรียบร้อย`, "success");
          }
        }}
      />
    </div>
  );
}
