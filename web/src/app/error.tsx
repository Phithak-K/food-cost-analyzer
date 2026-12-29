"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertOctagon, Home, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalRouteError({ error, reset }: ErrorBoundaryProps) {
  useEffect(() => {
    // Keep silent in production console hygiene; error details shown cleanly in diagnostic box
  }, [error]);

  return (
    <div className="app-workspace min-h-screen bg-[#090910] flex items-center justify-center p-6">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400">
          <AlertOctagon className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-black text-white">
            เกิดข้อผิดพลาดในการแสดงผลหน้าเว็บ
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            ระบบตรวจพบข้อผิดพลาดชั่วคราว คุณสามารถลองโหลดหน้านี้ใหม่หรือกลับไปยังหน้าเริ่มต้นได้อย่างปลอดภัย
          </p>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-left text-[11px] font-mono text-slate-300 break-words">
          <p className="font-bold text-rose-300 mb-0.5">Diagnostic Info</p>
          <p>{error.message || "Unexpected client runtime error"}</p>
          {error.digest && (
            <p className="text-slate-500 mt-1">Digest: {error.digest}</p>
          )}
        </div>

        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="btn-primary text-xs px-4 py-2.5"
          >
            <RotateCcw className="h-4 w-4" />
            ลองโหลดใหม่
          </button>
          <Link href="/role-select" className="btn-ghost text-xs px-4 py-2.5">
            <Home className="h-4 w-4" />
            กลับหน้าหลัก
          </Link>
        </div>
      </div>
    </div>
  );
}
