"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Columns2,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  ShoppingBag,
  Sparkles,
  Sun,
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
import { minutesAgo, playKitchenChime } from "@/lib/formatters";
import type { KdsTicket } from "@/types";

type DisplayMode = "CUSTOMER" | "RUNNER" | "HYBRID";
type TvTheme = "dark" | "daylight";

const TV_THEME_KEY = "menueng_tv_theme";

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
  const [tvTheme, setTvTheme] = useState<TvTheme>("dark");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clock, setClock] = useState("");
  const [todayLabel, setTodayLabel] = useState("");
  const [, setWaitTick] = useState(0);
  const [pendingServeTicket, setPendingServeTicket] =
    useState<KdsTicket | null>(null);

  const canMarkServed =
    authVerified && (role === "manager" || role === "kitchen");
  const isDaylight = tvTheme === "daylight";

  // Restore TV theme preference
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(TV_THEME_KEY);
      if (saved === "daylight" || saved === "dark") {
        setTvTheme(saved);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const toggleTvTheme = () => {
    setTvTheme((prev) => {
      const next: TvTheme = prev === "dark" ? "daylight" : "dark";
      try {
        window.localStorage.setItem(TV_THEME_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  // Fullscreen sync
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast("เบราว์เซอร์ไม่อนุญาตโหมดเต็มจออัตโนมัติ (กดปุ่ม F11 แทนได้)", "warning");
    }
  };

  // Live digital wall clock (1s) + Runner elapsed wait refresh (15s)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        `${String(now.getHours()).padStart(2, "0")}:${String(
          now.getMinutes()
        ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`
      );
      setTodayLabel(
        now.toLocaleDateString("th-TH", {
          weekday: "short",
          day: "numeric",
          month: "short",
        })
      );
    };
    updateClock();
    const clockTimer = setInterval(updateClock, 1000);
    const waitTimer = setInterval(() => setWaitTick((n) => n + 1), 15000);
    return () => {
      clearInterval(clockTimer);
      clearInterval(waitTimer);
    };
  }, []);

  const cookingTickets = useMemo(
    () => tickets.filter((t) => t.status === "COOKING"),
    [tickets]
  );
  const readyTickets = useMemo(
    () => tickets.filter((t) => t.status === "READY"),
    [tickets]
  );
  const servedTickets = useMemo(
    () => tickets.filter((t) => t.status === "SERVED"),
    [tickets]
  );

  // Latest ready ticket for hero "NOW CALLING" spotlight
  const latestReadyTicket = readyTickets[0] ?? null;
  const otherReadyTickets = readyTickets.slice(1);

  const isTicketTakeaway = (ticket: KdsTicket) =>
    ticket.orderType.includes("กลับบ้าน") ||
    ticket.tableNumber.toLowerCase().includes("takeaway");

  const renderPreparingCard = (ticket: KdsTicket) => {
    const takeaway = isTicketTakeaway(ticket);
    const mins = minutesAgo(ticket.createdAt);

    return (
      <div
        key={ticket.id}
        className={`rounded-2xl border-2 p-4 sm:p-5 text-center transition-all flex flex-col items-center justify-center ${
          isDaylight
            ? "bg-white border-amber-400/80 shadow-sm"
            : "bg-[#120C22]/92 border-amber-500/45"
        }`}
      >
        <p
          className={`font-black tracking-tight tabular-nums leading-none ${
            mode === "CUSTOMER" ? "text-4xl sm:text-5xl" : "text-3xl sm:text-4xl"
          } ${isDaylight ? "text-slate-900" : "text-white"}`}
        >
          #{ticket.orderNumber}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-extrabold border ${
              takeaway
                ? isDaylight
                  ? "bg-sky-50 border-sky-300 text-sky-800"
                  : "bg-sky-500/15 border-sky-500/40 text-sky-300"
                : isDaylight
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-amber-500/15 border-amber-500/40 text-amber-300"
            }`}
          >
            {takeaway ? (
              <ShoppingBag className="h-3.5 w-3.5" />
            ) : (
              <Utensils className="h-3.5 w-3.5" />
            )}
            {takeaway ? "กลับบ้าน" : ticket.tableNumber}
          </span>
          <span
            className={`text-xs font-bold ${
              isDaylight ? "text-slate-500" : "text-slate-400"
            }`}
          >
            {mins} น.
          </span>
        </div>
      </div>
    );
  };

  const renderReadySpotlight = (ticket: KdsTicket) => {
    const takeaway = isTicketTakeaway(ticket);

    return (
      <div
        key={ticket.id}
        className={`rounded-3xl border-2 p-6 sm:p-8 text-center relative overflow-hidden ${
          isDaylight
            ? "bg-emerald-600 border-emerald-700 text-white shadow-lg"
            : "bg-gradient-to-b from-emerald-500/25 via-emerald-500/15 to-[#0B1D19]/95 border-emerald-400 shadow-[0_0_40px_-8px_rgba(0,245,160,0.45)]"
        }`}
      >
        <div className="inline-flex items-center gap-2 rounded-full px-4 py-1 text-xs sm:text-sm font-black uppercase tracking-wider bg-black/20 text-white mb-3">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 animate-ping" />
          เชิญรับอาหาร (NOW CALLING)
        </div>

        <p
          className={`font-black tracking-tight tabular-nums leading-none ${
            mode === "CUSTOMER"
              ? "text-6xl sm:text-7xl xl:text-8xl"
              : "text-5xl sm:text-6xl"
          } ${isDaylight ? "text-white" : "text-[#00F5A0]"}`}
        >
          #{ticket.orderNumber}
        </p>

        <div className="mt-4 flex justify-center">
          <span
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-1.5 text-sm sm:text-base font-extrabold border ${
              isDaylight
                ? "bg-white text-emerald-800 border-white"
                : "bg-emerald-500/20 border-emerald-400/60 text-white"
            }`}
          >
            {takeaway ? (
              <ShoppingBag className="h-4 w-4" />
            ) : (
              <Utensils className="h-4 w-4" />
            )}
            {takeaway ? "รับกลับบ้าน (Takeaway)" : ticket.tableNumber}
          </span>
        </div>
      </div>
    );
  };

  const renderReadyGridCard = (ticket: KdsTicket) => {
    const takeaway = isTicketTakeaway(ticket);

    return (
      <div
        key={ticket.id}
        className={`rounded-2xl border-2 p-4 sm:p-5 text-center transition-all ${
          isDaylight
            ? "bg-white border-emerald-500 shadow-sm"
            : "bg-emerald-500/12 border-emerald-400/65 shadow-glow-mint"
        }`}
      >
        <p
          className={`font-black tracking-tight tabular-nums leading-none ${
            mode === "CUSTOMER" ? "text-4xl sm:text-5xl" : "text-3xl sm:text-4xl"
          } ${isDaylight ? "text-emerald-700" : "text-[#00F5A0]"}`}
        >
          #{ticket.orderNumber}
        </p>
        <div className="mt-2.5 flex justify-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-extrabold border ${
              takeaway
                ? isDaylight
                  ? "bg-sky-50 border-sky-300 text-sky-800"
                  : "bg-sky-500/15 border-sky-500/40 text-sky-300"
                : isDaylight
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
            }`}
          >
            {takeaway ? (
              <ShoppingBag className="h-3.5 w-3.5" />
            ) : (
              <Utensils className="h-3.5 w-3.5" />
            )}
            {takeaway ? "กลับบ้าน" : ticket.tableNumber}
          </span>
        </div>
      </div>
    );
  };

  const renderRunnerPanel = () => (
    <div
      className={`flex flex-col h-full min-h-0 ${
        isDaylight ? "bg-slate-100" : "bg-[#080416]/94"
      }`}
    >
      <div
        className={`shrink-0 px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
          isDaylight
            ? "bg-sky-50 border-sky-200"
            : "bg-sky-500/10 border-sky-500/25"
        }`}
      >
        <div
          className={`flex items-center gap-2.5 font-black text-base sm:text-lg ${
            isDaylight ? "text-sky-900" : "text-sky-300"
          }`}
        >
          <Utensils className="h-5 w-5" />
          จุดเสิร์ฟพนักงาน (Food Runner Dispatch)
        </div>
        <span
          className={`rounded-full px-3.5 py-1 text-xs sm:text-sm font-black ${
            isDaylight
              ? "bg-sky-600 text-white"
              : "bg-sky-500/25 text-sky-200 border border-sky-400/40"
          }`}
        >
          รอเสิร์ฟ {readyTickets.length} ออเดอร์
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {readyTickets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full mb-4 ${
                isDaylight
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-emerald-500/15 text-[#00F5A0]"
              }`}
            >
              <Sparkles className="h-8 w-8" />
            </div>
            <h3
              className={`text-xl font-black ${
                isDaylight ? "text-slate-900" : "text-white"
              }`}
            >
              เสิร์ฟครบทุกโต๊ะแล้ว!
            </h3>
            <p
              className={`text-sm mt-1 ${
                isDaylight ? "text-slate-600" : "text-slate-400"
              }`}
            >
              ไม่มีอาหารค้างรอเสิร์ฟที่ช่องรับอาหาร
            </p>
          </div>
        ) : (
          <div
            className={`grid gap-4 ${
              mode === "RUNNER"
                ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
                : "grid-cols-1 xl:grid-cols-2"
            }`}
          >
            {readyTickets.map((ticket) => {
              const waitMins = minutesAgo(ticket.createdAt);
              const isColdRisk = waitMins >= 10;

              return (
                <div
                  key={ticket.id}
                  className={`rounded-2xl border-2 p-5 flex flex-col justify-between gap-4 ${
                    isColdRisk
                      ? isDaylight
                        ? "bg-white border-rose-500 shadow-md"
                        : "bg-[#170C1E] border-rose-500 shadow-glow-rose"
                      : isDaylight
                      ? "bg-white border-emerald-500 shadow-sm"
                      : "bg-[#111526] border-emerald-500/50"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3.5 pb-3 border-b border-current/10">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-2xl sm:text-3xl font-black tabular-nums ${
                            isDaylight ? "text-emerald-700" : "text-[#00F5A0]"
                          }`}
                        >
                          #{ticket.orderNumber}
                        </span>
                        <span
                          className={`rounded-lg border px-3 py-1 text-xs sm:text-sm font-extrabold ${
                            isDaylight
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                              : "bg-emerald-500/20 border-emerald-500/45 text-emerald-200"
                          }`}
                        >
                          {ticket.tableNumber}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          isColdRisk
                            ? "bg-rose-600 text-white animate-pulse"
                            : isDaylight
                            ? "bg-slate-100 text-slate-700"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {isColdRisk ? `รีบเสิร์ฟ! ${waitMins} น.` : `${waitMins} น.`}
                      </span>
                    </div>

                    <ul className="space-y-2.5">
                      {ticket.items.map((it, idx) => (
                        <li key={idx} className="space-y-1">
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-black tabular-nums ${
                                isDaylight
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-emerald-500/20 text-[#00F5A0]"
                              }`}
                            >
                              {it.quantity}x
                            </span>
                            <span
                              className={`text-base font-extrabold leading-snug ${
                                isDaylight ? "text-slate-900" : "text-white"
                              }`}
                            >
                              {it.recipeName}
                            </span>
                          </div>
                          {it.note && (
                            <div
                              className={`ml-9 inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-extrabold border ${
                                isDaylight
                                  ? "bg-amber-50 border-amber-300 text-amber-900"
                                  : "bg-amber-500/20 border-amber-500/45 text-amber-300"
                              }`}
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              {it.note}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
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
                        showToast(
                          `เสิร์ฟ #${ticket.orderNumber} เรียบร้อย`,
                          "success"
                        );
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] py-3.5 text-sm sm:text-base font-black text-white shadow-sm transition"
                  >
                    {canMarkServed ? (
                      <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    {canMarkServed
                      ? "ยืนยันเสิร์ฟถึงโต๊ะแล้ว (Mark Served)"
                      : "ยืนยัน PIN ครัวเพื่อกดเสิร์ฟ"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recently Served Footer */}
      {servedTickets.length > 0 && (
        <div
          className={`shrink-0 px-5 py-3 border-t flex items-center gap-2 overflow-x-auto ${
            isDaylight
              ? "bg-white border-slate-200"
              : "bg-slate-950/75 border-white/10"
          }`}
        >
          <span
            className={`text-xs font-bold shrink-0 flex items-center gap-1 ${
              isDaylight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> เสิร์ฟล่าสุด:
          </span>
          {servedTickets.slice(0, 8).map((t) => (
            <span
              key={t.id}
              className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                isDaylight
                  ? "bg-sky-50 border-sky-200 text-sky-800"
                  : "bg-sky-500/15 border-sky-500/30 text-sky-300"
              }`}
            >
              {t.tableNumber} (#{t.orderNumber})
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div
      data-showcase-dark={!isDaylight ? "true" : undefined}
      className={`relative h-screen overflow-hidden flex flex-col ${
        isDaylight
          ? "bg-slate-100 text-slate-900"
          : "bg-[#060010] text-white"
      }`}
    >
      {/* Atmospheric Showcase Effects (Active in Dark TV Mode only; pure glare-free clarity in Daylight Mode) */}
      {!isDaylight && (
        <>
          <AuroraBackground variant="hero" />
          <ParticlesCanvas count={20} />
        </>
      )}

      {/* Top TV Header */}
      <header
        className={`relative z-10 shrink-0 h-16 px-4 lg:px-6 border-b flex items-center justify-between gap-3 ${
          isDaylight
            ? "bg-white border-slate-300 shadow-sm"
            : "bg-[#090415]/92 backdrop-blur-md border-[#B19EEF]/[0.16]"
        }`}
      >
        {/* Brand + Large Digital Wall Clock */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              isDaylight
                ? "bg-emerald-600 border-emerald-700 text-white"
                : "bg-gradient-to-br from-[#5227FF]/35 to-sky-500/25 border-[#B19EEF]/40 text-[#B19EEF] shadow-glow-purple"
            }`}
          >
            <Monitor className="h-5 w-5" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-sm font-black leading-tight">
              {isDaylight ? (
                <span className="text-slate-900">MenuEng TV Live Display</span>
              ) : (
                <ShinyText text="MenuEng TV Live Display" speed={4.5} />
              )}
            </h1>
            <p
              className={`text-[11px] font-semibold ${
                isDaylight ? "text-slate-500" : "text-slate-400"
              }`}
            >
              {todayLabel || "กำลังซิงค์เวลา..."}
            </p>
          </div>
          <div
            className={`rounded-xl border px-3 py-1 font-mono text-lg sm:text-2xl font-black tabular-nums tracking-tight ${
              isDaylight
                ? "bg-slate-900 border-slate-900 text-emerald-400"
                : "bg-black/40 border-emerald-500/35 text-[#00F5A0]"
            }`}
          >
            {clock || "--:--:--"}
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          className={`flex items-center rounded-xl p-1 border ${
            isDaylight
              ? "bg-slate-100 border-slate-300"
              : "bg-slate-900/90 border-white/15"
          }`}
        >
          {[
            {
              key: "CUSTOMER" as const,
              label: `เรียกคิวลูกค้า (${readyTickets.length})`,
            },
            {
              key: "RUNNER" as const,
              label: `จุดเสิร์ฟ (${readyTickets.length})`,
            },
            { key: "HYBRID" as const, label: "จอคู่ไฮบริด", icon: Columns2 },
          ].map((m) => {
            const active = mode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMode(m.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? isDaylight
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-500/25 text-[#00F5A0] border border-emerald-500/50"
                    : isDaylight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Right Controls: Live, Theme, Fullscreen, Sound, Bell, Back */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold border ${
              wsStatus === "connected"
                ? isDaylight
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : isDaylight
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
            LIVE
          </span>

          {/* TV Dark / Daylight Switch */}
          <button
            type="button"
            onClick={toggleTvTheme}
            className={`rounded-lg p-2 border transition ${
              isDaylight
                ? "bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200"
                : "bg-white/5 border-white/10 text-amber-300 hover:bg-white/10"
            }`}
            title={
              isDaylight
                ? "สลับกลับโหมดทีวีมืด (Showcase)"
                : "สลับเป็นโหมดทีวีสว่าง (กันแสงสะท้อนหน้าร้าน)"
            }
            aria-label="สลับโหมดสีจอทีวี"
          >
            {isDaylight ? (
              <Moon className="h-4 w-4 text-indigo-700" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className={`rounded-lg p-2 border transition ${
              isDaylight
                ? "bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200"
                : "bg-white/5 border-white/10 text-slate-200 hover:bg-white/10"
            }`}
            title={isFullscreen ? "ออกจากเต็มจอ" : "ขยายเต็มจอทีวี (Fullscreen)"}
            aria-label="สลับโหมดเต็มจอ"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`rounded-lg p-2 border transition ${
              isDaylight
                ? "bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200"
                : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
            }`}
            title="เปิด/ปิดเสียงแจ้งเตือน"
            aria-label="เปิดปิดเสียงแจ้งเตือน"
          >
            {soundEnabled ? (
              <Volume2
                className={`h-4 w-4 ${
                  isDaylight ? "text-emerald-700" : "text-emerald-400"
                }`}
              />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playKitchenChime();
              showToast("ทดสอบเสียงเรียกคิว TV", "info");
            }}
            className={`rounded-lg p-2 border transition ${
              isDaylight
                ? "bg-slate-100 border-slate-300 text-amber-700 hover:bg-slate-200"
                : "bg-white/5 border-white/10 text-amber-400 hover:bg-white/10"
            }`}
            title="ทดสอบเสียงกระดิ่ง"
            aria-label="ทดสอบเสียงกระดิ่ง"
          >
            <Bell className="h-4 w-4" />
          </button>

          <Link
            href="/kds"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition ${
              isDaylight
                ? "bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200"
                : "bg-white/5 border-white/15 text-slate-200 hover:bg-white/10"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">ปิดจอใหญ่</span>
          </Link>
        </div>
      </header>

      {/* Main Split Board — locked height, independent column scroll */}
      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {mode !== "RUNNER" && (
          <>
            {/* Preparing Column */}
            <div
              className={`${
                mode === "HYBRID" ? "lg:col-span-3" : "lg:col-span-5"
              } min-h-0 flex flex-col border-r ${
                isDaylight ? "border-slate-300" : "border-white/10"
              }`}
            >
              <div
                className={`shrink-0 px-5 py-3.5 border-b flex items-center justify-between ${
                  isDaylight
                    ? "bg-amber-100 border-amber-300"
                    : "bg-amber-500/12 border-amber-500/30"
                }`}
              >
                <span
                  className={`font-black text-sm sm:text-base ${
                    isDaylight ? "text-amber-900" : "text-amber-300"
                  }`}
                >
                  ⏳ กำลังปรุงอาหาร (PREPARING)
                </span>
                <span
                  className={`flex h-8 min-w-[32px] px-2 items-center justify-center rounded-full text-sm font-black ${
                    isDaylight
                      ? "bg-amber-600 text-white"
                      : "bg-amber-500 text-[#0B0F19]"
                  }`}
                >
                  {cookingTickets.length}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                {cookingTickets.length === 0 ? (
                  <p
                    className={`text-center text-base font-semibold py-20 ${
                      isDaylight ? "text-slate-500" : "text-slate-500"
                    }`}
                  >
                    ไม่มีคิวที่กำลังปรุง
                  </p>
                ) : (
                  <div
                    className={`grid gap-3.5 ${
                      mode === "CUSTOMER"
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1"
                    }`}
                  >
                    {cookingTickets.map((t) => renderPreparingCard(t))}
                  </div>
                )}
              </div>
            </div>

            {/* Ready for Pickup Column */}
            <div
              className={`${
                mode === "HYBRID"
                  ? `lg:col-span-4 border-r ${
                      isDaylight ? "border-slate-300" : "border-white/10"
                    }`
                  : "lg:col-span-7"
              } min-h-0 flex flex-col`}
            >
              <div
                className={`shrink-0 px-5 py-3.5 border-b flex items-center justify-between ${
                  isDaylight
                    ? "bg-emerald-100 border-emerald-300"
                    : "bg-emerald-500/12 border-emerald-500/30"
                }`}
              >
                <span
                  className={`font-black text-sm sm:text-base ${
                    isDaylight ? "text-emerald-900" : "text-[#00F5A0]"
                  }`}
                >
                  🔔 เชิญรับอาหาร (READY FOR PICKUP)
                </span>
                <span
                  className={`flex h-8 min-w-[32px] px-2 items-center justify-center rounded-full text-sm font-black ${
                    isDaylight
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-500 text-[#0B0F19]"
                  }`}
                >
                  {readyTickets.length}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {!latestReadyTicket ? (
                  <div
                    className={`py-24 text-center ${
                      isDaylight ? "text-slate-500" : "text-slate-500"
                    }`}
                  >
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p className="text-base font-semibold">
                      ยังไม่มีอาหารที่พร้อมรับ
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Hero Latest Ready Spotlight */}
                    {renderReadySpotlight(latestReadyTicket)}

                    {/* Remaining Ready Queue Grid */}
                    {otherReadyTickets.length > 0 && (
                      <div
                        className={`grid gap-3.5 ${
                          mode === "CUSTOMER"
                            ? "grid-cols-2 xl:grid-cols-3"
                            : "grid-cols-1 sm:grid-cols-2"
                        }`}
                      >
                        {otherReadyTickets.map((t) => renderReadyGridCard(t))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {/* Runner Dispatch Panel */}
        {mode !== "CUSTOMER" && (
          <div
            className={`min-h-0 h-full ${
              mode === "HYBRID" ? "lg:col-span-5" : "lg:col-span-12"
            }`}
          >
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
            showToast(
              `ยืนยันสิทธิ์ครัวและเสิร์ฟ #${target.orderNumber} เรียบร้อย`,
              "success"
            );
          }
        }}
      />
    </div>
  );
}
