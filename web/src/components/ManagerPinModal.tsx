"use client";

import { useCallback, useEffect, useState } from "react";
import { Delete, ShieldCheck, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ROLE_META, type UserRole } from "@/types";

interface Props {
  open: boolean;
  targetRole?: UserRole;
  onClose: () => void;
  onSuccess: (authenticatedRole: UserRole) => void;
}

export function ManagerPinModal({
  open,
  targetRole = "manager",
  onClose,
  onSuccess,
}: Props) {
  const { authenticateRole } = useApp();
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const meta = ROLE_META[targetRole];

  useEffect(() => {
    if (open) {
      setPin("");
      setErrorMsg(null);
      setVerifying(false);
    }
  }, [open, targetRole]);

  const verifyPinWithBackend = useCallback(
    async (code: string) => {
      setVerifying(true);
      const res = await authenticateRole(targetRole, code);
      setVerifying(false);
      if (res.ok) {
        setPin("");
        setErrorMsg(null);
        onSuccess(targetRole);
      } else {
        setErrorMsg(res.error || "รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่");
        setTimeout(() => setPin(""), 420);
      }
    },
    [authenticateRole, onSuccess, targetRole]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (verifying) return;
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + d;
        setErrorMsg(null);
        if (next.length === 4) {
          void verifyPinWithBackend(next);
        }
        return next;
      });
    },
    [verifying, verifyPinWithBackend]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        setPin((p) => p.slice(0, -1));
        setErrorMsg(null);
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleDigit, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className={`glass-panel w-full max-w-sm rounded-2xl p-6 shadow-2xl ${
          errorMsg ? "animate-shake border-rose-500/60" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: `${meta.accentHex}18`,
                borderColor: `${meta.accentHex}45`,
                color: meta.accentHex,
              }}
            >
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
              className={`h-4 w-4 rounded-full border transition-all duration-200 ${
                idx < pin.length
                  ? errorMsg
                    ? "bg-rose-500 border-rose-400 scale-125"
                    : "scale-125"
                  : "bg-[#160D30] border-[#B19EEF]/25"
              }`}
              style={
                idx < pin.length && !errorMsg
                  ? {
                      backgroundColor: meta.accentHex,
                      borderColor: meta.accentHex,
                      boxShadow: `0 0 16px ${meta.accentHex}`,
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
            กำลังตรวจสอบรหัส PIN กับ FastAPI...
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
              className="h-12 rounded-xl bg-[#140B2B]/80 border border-[#B19EEF]/18 text-lg font-extrabold text-white hover:bg-[#5227FF]/25 hover:border-[#B19EEF]/55 active:scale-95 transition disabled:opacity-50"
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
            className="h-12 rounded-xl bg-[#140B2B]/60 border border-[#B19EEF]/15 text-xs font-bold text-[#B19EEF]/75 hover:bg-[#B19EEF]/15 hover:text-white transition"
          >
            ล้าง
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => handleDigit("0")}
            className="h-12 rounded-xl bg-[#140B2B]/80 border border-[#B19EEF]/18 text-lg font-extrabold text-white hover:bg-[#5227FF]/25 hover:border-[#B19EEF]/55 active:scale-95 transition disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="h-12 rounded-xl bg-[#140B2B]/60 border border-[#B19EEF]/15 flex items-center justify-center text-[#B19EEF] hover:bg-[#B19EEF]/15 hover:text-white transition"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          กรอกรหัสผ่าน 4 หลักเพื่อออก Token สิทธิ์ {meta.shortLabel}
        </p>
      </div>
    </div>
  );
}
