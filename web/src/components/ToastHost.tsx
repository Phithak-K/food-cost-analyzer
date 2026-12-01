"use client";

import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

export function ToastHost() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-md pointer-events-none">
      {toasts.map((t) => {
        const toneClasses = {
          success: "border-emerald-500/40 bg-emerald-950/90 text-emerald-100",
          info: "border-sky-500/40 bg-sky-950/90 text-sky-100",
          warning: "border-amber-500/40 bg-amber-950/90 text-amber-100",
          danger: "border-rose-500/40 bg-rose-950/90 text-rose-100",
        }[t.tone];

        const Icon = {
          success: CheckCircle2,
          info: Info,
          warning: AlertTriangle,
          danger: XCircle,
        }[t.tone];

        const iconColor = {
          success: "text-emerald-400",
          info: "text-sky-400",
          warning: "text-amber-400",
          danger: "text-rose-400",
        }[t.tone];

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 rounded-full border px-4 py-2.5 shadow-2xl backdrop-blur-xl animate-fade-in-up ${toneClasses}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
            <span className="text-xs font-semibold leading-snug">{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="ml-1 rounded-full p-0.5 opacity-70 hover:opacity-100 transition"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
