"use client";

import { useState } from "react";
import { Delete, ShieldCheck, Sparkles, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ROLE_META, type UserRole } from "@/types";

interface Props {
  open: boolean;
  targetRole?: UserRole;
  onClose: () => void;
  onSuccess: () => void;
}

export function ManagerPinModal({
  open,
  targetRole = "manager",
  onClose,
  onSuccess,
}: Props) {
  const { authenticateRole } = useApp();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [verifying, setVerifying] = useState(false);

  if (!open) return null;
  const meta = ROLE_META[targetRole];

  const verifyPinWithBackend = async (code: string) => {
    setVerifying(true);
    const ok = await authenticateRole(targetRole, code);
    setVerifying(false);
    if (ok) {
      setPin("");
      setError(false);
      onSuccess();
    } else {
      setError(true);
      setTimeout(() => setPin(""), 420);
    }
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 4 || verifying) return;
    const next = pin + d;
    setPin(next);
    setError(false);

    if (next.length === 4) {
      void verifyPinWithBackend(next);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className={`glass-panel w-full max-w-sm rounded-2xl p-6 shadow-2xl ${
          error ? "animate-shake border-rose-500/60" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                ยืนยันรหัส PIN (JWT Auth)
              </h3>
              <p className="text-xs text-slate-400">{meta.label}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* PIN Dots */}
        <div className="my-5 flex justify-center gap-3.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-4 w-4 rounded-full border transition-all ${
                idx < pin.length
                  ? error
                    ? "bg-rose-500 border-rose-400 scale-110"
                    : "bg-emerald-400 border-emerald-300 shadow-glow scale-110"
                  : "bg-slate-800 border-white/15"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-rose-400 mb-3">
            รหัส PIN ไม่ถูกต้อง (HTTP 401 จาก FastAPI — Demo PIN: {meta.pinCode})
          </p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={verifying}
              onClick={() => handleDigit(d)}
              className="h-12 rounded-xl bg-white/5 border border-white/10 text-lg font-bold text-slate-100 hover:bg-emerald-500/15 hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={verifying}
            onClick={() => {
              setPin("");
              setError(false);
            }}
            className="h-12 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            ล้าง
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => handleDigit("0")}
            className="h-12 rounded-xl bg-white/5 border border-white/10 text-lg font-bold text-slate-100 hover:bg-emerald-500/15 hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:bg-white/10 transition"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={verifying}
          onClick={() => void verifyPinWithBackend(meta.pinCode)}
          className="mt-4 w-full btn-primary text-xs py-2.5"
        >
          <Sparkles className="h-4 w-4" />
          {verifying
            ? "กำลังออก JWT Token..."
            : `Demo Login ด้วย JWT (รหัส ${meta.pinCode})`}
        </button>
      </div>
    </div>
  );
}
