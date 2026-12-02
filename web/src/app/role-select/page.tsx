"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChefHat,
  Delete,
  Lock,
  Monitor,
  ShieldCheck,
  ShoppingCart,
  UtensilsCrossed,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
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
  }> = [
    { id: "manager", icon: ShieldCheck },
    { id: "cashier", icon: ShoppingCart },
    { id: "kitchen", icon: ChefHat },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] relative overflow-hidden flex items-center justify-center p-4 lg:p-8">
      {/* Subtle Ambient Background Orbs */}
      <div className="pointer-events-none fixed -top-32 -left-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
      <div className="pointer-events-none fixed -bottom-32 -right-32 h-96 w-96 rounded-full bg-purple-500/10 blur-[120px]" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Panel: Branding & Role Selection */}
        <div className="lg:col-span-7 glass-panel rounded-3xl p-6 lg:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-[#00F5A0] text-[#0B0F19] shadow-glow">
                  <UtensilsCrossed className="h-6 w-6 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-extrabold text-white tracking-tight">
                      MenuEng Pro
                    </h1>
                    <span className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-extrabold text-[#00F5A0]">
                      Next.js 16 + FastAPI
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Food Cost Analytics, Menu Engineering Matrix & Real-Time POS/KDS
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border ${
                  health?.database === "CONNECTED"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    health?.database === "CONNECTED"
                      ? "bg-emerald-400 animate-pulse"
                      : "bg-amber-400"
                  }`}
                />
                {health?.database === "CONNECTED"
                  ? `FastAPI • ${health.driver}`
                  : "Connecting API..."}
              </span>
            </div>

            <div className="mt-7">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                เลือกบทบาทผู้ใช้งาน (Select Role)
              </p>

              <div className="space-y-3">
                {roleCards.map(({ id, icon: Icon }) => {
                  const r = ROLE_META[id];
                  const active = selectedRole === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedRole(id);
                        setPin("");
                        setErrorMsg(null);
                      }}
                      className={`w-full text-left rounded-2xl p-4 border transition-all flex items-start gap-4 ${
                        active
                          ? "bg-white/[0.06] shadow-lg"
                          : "bg-white/[0.02] border-white/[0.07] hover:bg-white/[0.04]"
                      }`}
                      style={
                        active
                          ? {
                              borderColor: `${r.accentHex}80`,
                              boxShadow: `0 0 24px -6px ${r.accentHex}40`,
                            }
                          : undefined
                      }
                    >
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: `${r.accentHex}18`,
                          borderColor: `${r.accentHex}45`,
                          color: r.accentHex,
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-bold text-white">{r.label}</h2>
                          <span className="inline-flex items-center gap-1 rounded-md bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                            <Lock className="h-2.5 w-2.5" />
                            PIN Protected
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {r.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              ต้องการเปิดจอทีวีหน้าร้าน (Public Display)?
            </span>
            <Link
              href="/display"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500/15 border border-sky-500/40 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 transition"
            >
              <Monitor className="h-4 w-4" />
              เปิดจอใหญ่หน้าร้าน (TV Display)
            </Link>
          </div>
        </div>

        {/* Right Panel: Strict 4-Digit JWT PIN Pad */}
        <div
          className={`lg:col-span-5 glass-panel rounded-3xl p-6 lg:p-8 flex flex-col justify-between ${
            errorMsg ? "animate-shake border-rose-500/60" : ""
          }`}
        >
          <div>
            <div className="text-center">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border"
                style={{
                  backgroundColor: `${meta.accentHex}18`,
                  borderColor: `${meta.accentHex}45`,
                  color: meta.accentHex,
                }}
              >
                {meta.label}
              </span>
              <h2 className="mt-3 text-lg font-extrabold text-white">
                กรอกรหัสผ่าน 4 หลัก
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                ยืนยันตัวตนด้วย HS256 JWT (รองรับการพิมพ์ตัวเลขบนคีย์บอร์ด)
              </p>
            </div>

            {/* PIN Dots */}
            <div className="my-6 flex justify-center gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`h-4 w-4 rounded-full border transition-all duration-150 ${
                    i < pin.length
                      ? errorMsg
                        ? "bg-rose-500 border-rose-400 scale-110"
                        : "scale-110"
                      : "bg-slate-800/80 border-white/15"
                  }`}
                  style={
                    i < pin.length && !errorMsg
                      ? {
                          backgroundColor: meta.accentHex,
                          borderColor: meta.accentHex,
                          boxShadow: `0 0 14px ${meta.accentHex}`,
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
              <p className="text-center text-xs font-semibold text-emerald-300 mb-3">
                กำลังตรวจสอบรหัส PIN และออก JWT Token...
              </p>
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-3">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={verifying}
                  onClick={() => pressDigit(d)}
                  className="h-14 rounded-2xl bg-white/[0.04] border border-white/10 text-xl font-bold text-white hover:bg-white/10 hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50"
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
                className="h-14 rounded-2xl bg-white/[0.04] border border-white/10 text-xs font-bold text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                ล้าง
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => pressDigit("0")}
                className="h-14 rounded-2xl bg-white/[0.04] border border-white/10 text-xl font-bold text-white hover:bg-white/10 hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50"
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
                className="h-14 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:bg-white/10 transition"
                aria-label="ลบตัวเลข"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 text-center text-[11px] text-slate-400">
            ระบบป้องกันการเดารหัส (Rate Limit 5 ครั้ง/นาที) • ล็อกสิทธิ์ทุกหน้าด้วย JWT
          </div>
        </div>
      </div>
    </div>
  );
}
