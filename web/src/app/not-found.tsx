import Link from "next/link";
import { Compass, Home, LayoutDashboard } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="app-workspace min-h-screen bg-[#090910] flex items-center justify-center p-6">
      <div className="glass-panel w-full max-w-md rounded-2xl p-7 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-400/35 text-indigo-300">
          <Compass className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-400">
            404 • Page Not Found
          </p>
          <h1 className="text-2xl font-black text-white">
            ไม่พบหน้าที่คุณต้องการ
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            ลิงก์นี้อาจถูกย้ายหรือพิมพ์ URL ไม่ถูกต้อง เลือกกลับไปยังหน้าเริ่มต้นหรือแดชบอร์ดด้านล่างได้ทันที
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/dashboard" className="btn-primary text-xs px-4 py-2.5">
            <LayoutDashboard className="h-4 w-4" />
            ไปหน้าแดชบอร์ด
          </Link>
          <Link href="/role-select" className="btn-ghost text-xs px-4 py-2.5">
            <Home className="h-4 w-4" />
            หน้าเลือกบทบาท
          </Link>
        </div>
      </div>
    </div>
  );
}
