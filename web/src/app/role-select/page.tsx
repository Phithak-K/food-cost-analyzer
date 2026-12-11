"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChefHat,
  Delete,
  Lock,
  Monitor,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  AuroraBackground,
  BlurText,
  ParticlesCanvas,
  ShinyText,
  SpotlightCard,
} from "@/components/reactbits";
import { ROLE_META, type UserRole } from "@/types";

export default function RoleSelectPage() {
  const router = useRouter();
  const { authenticateRole, health, showToast } = useApp();
  const [selectedRole, setSelectedRole] = useState<UserRole>("manager");
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const meta = ROLE_META[selectedRole];

  const completeLogin = useCallback(
    async (roleToLogin: UserRole, pinCode: string) => {
      setVerifying(true);
      const res = await authenticateRole(roleToLogin, pinCode);
      setVerifying(false);
      if (res.ok) {
        showToast(
          `ยินดีต้อนรับ ${ROLE_META[roleToLogin].label} (JWT Verified)`,
          "success"
        );
        router.push(ROLE_META[roleToLogin].defaultRoute);
      } else {
        setErrorMsg(res.error || "รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่");
        setTimeout(() => setPin(""), 420);
      }
    },
    [authenticateRole, router, showToast]
  );

  const pressDigit = useCallback(
    (digit: string) => {
      if (verifying) return;
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        setErrorMsg(null);
        if (next.length === 4) {
          void completeLogin(selectedRole, next);
        }
        return next;
      });
    },
    [completeLogin, selectedRole, verifying]
  );

  // Desktop keyboard numpad support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        pressDigit(e.key);
      } else if (e.key === "Backspace") {
        setPin((p) => p.slice(0, -1));
        setErrorMsg(null);
      } else if (e.key === "Escape") {
        setPin("");
        setErrorMsg(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pressDigit]);

  const roleCards: Array<{
    id: UserRole;
    icon: React.ComponentType<{ className?: string }>;
    spotRgba: string;
    borderRgba: string;
  }> = [
    {
      id: "manager",
      icon: ShieldCheck,
      spotRgba: "rgba(139, 92, 246, 0.28)",
      borderRgba: "rgba(177, 158, 239, 0.65)",
    },
    {
      id: "cashier",
      icon: ShoppingCart,
      spotRgba: "rgba(56, 189, 248, 0.24)",
      borderRgba: "rgba(56, 189, 248, 0.6)",
    },
    {
      id: "kitchen",
      icon: ChefHat,
      spotRgba: "rgba(245, 158, 11, 0.24)",
      borderRgba: "rgba(245, 158, 11, 0.6)",
    },
  ];

  return (
    <div
      data-showcase-dark="true"
      className="min-h-screen bg-[#060010] relative overflow-hidden flex items-center justify-center p-4 lg:p-8"
    >
      {/* React Bits Atmospheric Hero Backdrop */}
      <AuroraBackground variant="hero" />
      <ParticlesCanvas count={28} />

      <div className="relative z-10 w-full max-w-5xl space-y-6">
        {/* Top Floating React Bits Hero Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="rb-pill">
            <Sparkles className="h-3.5 w-3.5 text-[#00F5A0]" />
            <ShinyText
              text="MenuEng Pro v2 • Next.js 16 + FastAPI Analytics OS"
              speed={4}
            />
          </div>

          <span
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-bold border backdrop-blur-md ${
              health?.database === "CONNECTED"
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/35 text-amber-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.database === "CONNECTED"
                  ? "bg-[#00F5A0] animate-pulse shadow-[0_0_8px_#00F5A0]"
                  : "bg-amber-400"
              }`}
            />
            {health?.database === "CONNECTED"
              ? `FastAPI Online • ${health.driver}`
              : "Connecting FastAPI..."}
          </span>
        </div>

        {/* Magic Bento Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Panel: Branding & Cursor-Tracking Role Spotlight Cards */}
          <SpotlightCard
            className="lg:col-span-7 rounded-3xl p-6 lg:p-8"
            spotlightColor="rgba(82, 39, 255, 0.18)"
            borderGlowColor="rgba(177, 158, 239, 0.45)"
          >
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center gap-4">
                  <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5227FF] via-violet-500 to-[#00F5A0] p-3 text-white shadow-[0_0_32px_-2px_rgba(82,39,255,0.75)]">
                    <UtensilsCrossed className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <div>
                    <BlurText
                      text="MenuEng Pro"
                      as="h1"
                      className="text-2xl lg:text-3xl font-black tracking-tight text-white leading-none"
                    />
                    <p className="text-xs text-[#B19EEF]/80 mt-1.5">
                      Kasavana & Smith Menu Matrix • NumPy AI Forecast • Real-Time POS & KDS
                    </p>
                  </div>
                </div>

                <div className="mt-7">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B19EEF]/60 mb-3">
                    เลือกบทบาทผู้ใช้งาน (Select Workspace Role)
                  </p>

                  <div className="space-y-3">
                    {roleCards.map(({ id, icon: Icon, spotRgba, borderRgba }) => {
                      const r = ROLE_META[id];
                      const active = selectedRole === id;
                      return (
                        <SpotlightCard
                          key={id}
                          spotlightColor={spotRgba}
                          borderGlowColor={borderRgba}
                          className={`rounded-2xl transition-all ${
                            active
                              ? "bg-[#160D30]/95 -translate-y-0.5"
                              : "bg-[#0C071B]/65 hover:bg-[#120A26]/85"
                          }`}
                          style={
                            active
                              ? {
                                  borderColor: `${r.accentHex}90`,
                                  boxShadow: `0 0 30px -8px ${r.accentHex}55`,
                                }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRole(id);
                              setPin("");
                              setErrorMsg(null);
                            }}
                            className="w-full text-left p-4 flex items-start gap-4"
                          >
                            <div
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform"
                              style={{
                                backgroundColor: `${r.accentHex}1A`,
                                borderColor: `${r.accentHex}50`,
                                color: r.accentHex,
                              }}
                            >
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-extrabold text-white">
                                  {r.label}
                                </h2>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                                    active
                                      ? "bg-white/10 border-white/25 text-white"
                                      : "bg-white/[0.04] border-white/10 text-slate-400"
                                  }`}
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  {active ? "เลือกอยู่" : "JWT PIN"}
                                </span>
                              </div>
                              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                {r.description}
                              </p>
                            </div>
                          </button>
                        </SpotlightCard>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-[#B19EEF]/[0.14] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  เปิดจอเรียกคิวและจุดเสิร์ฟหน้าร้าน (Public TV)?
                </span>
                <Link
                  href="/display"
                  className="group relative inline-flex overflow-hidden [contain:paint] rounded-xl p-[1.5px]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[-85%] animate-star-spin will-change-transform opacity-90"
                    style={{
                      background:
                        "conic-gradient(from 0deg, transparent 220deg, #38BDF8 285deg, #00F5A0 330deg, transparent 360deg)",
                    }}
                  />
                  <span className="relative z-10 inline-flex items-center gap-2 rounded-[10.5px] bg-[#0B061C] px-4 py-2 text-xs font-extrabold text-sky-300 group-hover:bg-[#120A2D] group-hover:text-white transition">
                    <Monitor className="h-4 w-4 text-sky-400" />
                    เปิดจอใหญ่หน้าร้าน (TV Display)
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </div>
            </div>
          </SpotlightCard>

          {/* Right Panel: Strict 4-Digit JWT PIN Pad */}
          <SpotlightCard
            className={`lg:col-span-5 rounded-3xl p-6 lg:p-8 ${
              errorMsg ? "animate-shake border-rose-500/70" : ""
            }`}
            spotlightColor="rgba(177, 158, 239, 0.20)"
            borderGlowColor={`${meta.accentHex}99`}
          >
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="text-center">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold border"
                    style={{
                      backgroundColor: `${meta.accentHex}1C`,
                      borderColor: `${meta.accentHex}55`,
                      color: meta.accentHex,
                    }}
                  >
                    {meta.label}
                  </span>
                  <h2 className="mt-3.5 text-lg font-black text-white tracking-tight">
                    กรอกรหัสผ่าน 4 หลัก
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    ยืนยันตัวตนด้วย HS256 JWT (พิมพ์ตัวเลขจากคีย์บอร์ดได้ทันที)
                  </p>
                </div>

                {/* Luminous PIN Dots */}
                <div className="my-6 flex justify-center gap-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className={`h-4 w-4 rounded-full border transition-all duration-200 ${
                        i < pin.length
                          ? errorMsg
                            ? "bg-rose-500 border-rose-400 scale-125"
                            : "scale-125"
                          : "bg-[#160D30] border-[#B19EEF]/25"
                      }`}
                      style={
                        i < pin.length && !errorMsg
                          ? {
                              backgroundColor: meta.accentHex,
                              borderColor: meta.accentHex,
                              boxShadow: `0 0 18px ${meta.accentHex}`,
                            }
                          : undefined
                      }
                    />
                  ))}
                </div>

                {errorMsg && (
                  <p className="text-center text-xs font-semibold text-rose-400 mb-3">
                    {errorMsg}
                  </p>
                )}

                {verifying && (
                  <p className="text-center text-xs font-semibold text-[#00F5A0] mb-3">
                    กำลังตรวจสอบรหัส PIN และออก JWT Token...
                  </p>
                )}

                {/* Tactile Bento Keypad */}
                <div className="grid grid-cols-3 gap-3">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={verifying}
                      onClick={() => pressDigit(d)}
                      className="h-14 rounded-2xl bg-[#140B2B]/80 border border-[#B19EEF]/18 text-xl font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#5227FF]/25 hover:border-[#B19EEF]/55 hover:shadow-[0_0_20px_-4px_rgba(82,39,255,0.55)] active:scale-95 transition-all disabled:opacity-50"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => {
                      setPin("");
                      setErrorMsg(null);
                    }}
                    className="h-14 rounded-2xl bg-[#140B2B]/60 border border-[#B19EEF]/15 text-xs font-bold text-[#B19EEF]/75 hover:bg-[#B19EEF]/15 hover:text-white transition"
                  >
                    ล้าง
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => pressDigit("0")}
                    className="h-14 rounded-2xl bg-[#140B2B]/80 border border-[#B19EEF]/18 text-xl font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#5227FF]/25 hover:border-[#B19EEF]/55 hover:shadow-[0_0_20px_-4px_rgba(82,39,255,0.55)] active:scale-95 transition-all disabled:opacity-50"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => {
                      setPin((p) => p.slice(0, -1));
                      setErrorMsg(null);
                    }}
                    className="h-14 rounded-2xl bg-[#140B2B]/60 border border-[#B19EEF]/15 flex items-center justify-center text-[#B19EEF] hover:bg-[#B19EEF]/15 hover:text-white transition"
                    aria-label="ลบตัวเลข"
                  >
                    <Delete className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="mt-6 rounded-2xl bg-[#140B2B]/70 border border-[#B19EEF]/[0.14] px-4 py-3 text-center text-[11px] text-[#B19EEF]/70">
                Rate Limit 5 ครั้ง/นาที • เข้ารหัสสิทธิ์ทุกหน้าด้วย HS256 JWT
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}
