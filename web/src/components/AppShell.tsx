"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BookOpen,
  ChefHat,
  ExternalLink,
  Flame,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Monitor,
  Package,
  PlusCircle,
  Receipt,
  Repeat,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { API_BASE_URL } from "@/lib/api";
import { canRoleAccessRoute, ROLE_META, type UserRole } from "@/types";
import { ManagerPinModal } from "./ManagerPinModal";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  external?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "ภาพรวม & Matrix", icon: LayoutDashboard, roles: ["manager"] },
  { href: "/pos", label: "รับออเดอร์ (Quick POS)", icon: ShoppingCart, roles: ["manager", "cashier"] },
  { href: "/kds", label: "จอคิวอาหาร (KDS)", icon: ChefHat, roles: ["manager", "kitchen"] },
  { href: "/display", label: "จอใหญ่ & จุดเสิร์ฟ (TV)", icon: Monitor, roles: ["manager", "cashier", "kitchen"] },
  { href: "/orders", label: "ประวัติการขาย", icon: Receipt, roles: ["manager", "cashier"] },
  { href: "/recipes", label: "สูตรอาหาร (Recipes)", icon: UtensilsCrossed, roles: ["manager"] },
  { href: "/recipes/builder", label: "สร้างสูตร (Builder)", icon: PlusCircle, roles: ["manager"] },
  { href: "/ingredients", label: "วัตถุดิบ & คลัง", icon: Package, roles: ["manager"] },
  { href: "/stock-movements", label: "ประวัติเข้า-ออกคลัง", icon: History, roles: ["manager"] },
  { href: "/forecast", label: "พยากรณ์ AI & ของเสีย", icon: Sparkles, roles: ["manager"] },
  { href: "/simulation", label: "จำลองต้นทุน (What-If)", icon: SlidersHorizontal, roles: ["manager"] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    role,
    authVerified,
    isAuthLoading,
    logout,
    health,
    wsStatus,
    tickets,
    setGlossaryOpen,
    showToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pinChallenge, setPinChallenge] = useState<{
    targetRole: UserRole;
    destination: string;
  } | null>(null);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);

  const roleMeta = ROLE_META[role];
  const activeKitchenCount = tickets.filter((t) => t.status !== "SERVED").length;

  // Strict Auth Guard: block all protected routes until valid JWT is verified
  useEffect(() => {
    if (isAuthLoading) return;
    if (!authVerified) {
      router.replace("/role-select");
      return;
    }
    if (!canRoleAccessRoute(role, pathname)) {
      router.replace(ROLE_META[role].defaultRoute);
    }
  }, [isAuthLoading, authVerified, role, pathname, router]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex flex-col items-center justify-center gap-3 text-slate-300">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-[#00F5A0] animate-pulse">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <p className="text-sm font-bold text-white">กำลังตรวจสอบสิทธิ์ JWT...</p>
      </div>
    );
  }

  if (!authVerified || !canRoleAccessRoute(role, pathname)) {
    return null;
  }

  const handleNavClick = (item: NavItem, e: React.MouseEvent) => {
    setMobileMenuOpen(false);
    if (!item.roles.includes(role)) {
      e.preventDefault();
      const neededRole: UserRole = item.roles.includes("manager")
        ? "manager"
        : item.roles[0];
      setPinChallenge({ targetRole: neededRole, destination: item.href });
    }
  };

  const handleLogout = () => {
    setRoleDropdownOpen(false);
    setMobileMenuOpen(false);
    logout();
    showToast("ออกจากระบบเรียบร้อยแล้ว", "info");
    router.replace("/role-select");
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex items-center gap-3.5 px-5 py-6 border-b border-white/[0.08]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-[#00F5A0] text-[#0B0F19] shadow-glow">
          <UtensilsCrossed className="h-6 w-6 stroke-[2.4]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-base font-extrabold tracking-tight text-white truncate">
              MenuEng Pro
            </h1>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-[#00F5A0]">
              v2
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            Next.js + Python FastAPI
          </p>
        </div>
      </div>

      {/* Main Nav */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex items-center justify-between px-3 mb-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Main Menu
          </span>
          <span
            className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase"
            style={{
              backgroundColor: `${roleMeta.accentHex}20`,
              color: roleMeta.accentHex,
            }}
          >
            {roleMeta.shortLabel}
          </span>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== "/recipes" &&
                item.href !== "/" &&
                pathname.startsWith(item.href + "/"));
            const isLocked = !item.roles.includes(role);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(item, e)}
                className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? "bg-emerald-500/15 text-[#00F5A0] border border-emerald-500/30 shadow-glow"
                    : isLocked
                    ? "text-slate-500 hover:bg-white/[0.03] border border-transparent"
                    : "text-slate-300 hover:bg-white/[0.05] hover:text-white border border-transparent"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? "text-[#00F5A0]"
                        : isLocked
                        ? "text-slate-600"
                        : "text-slate-400 group-hover:text-slate-200"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.href === "/kds" && activeKitchenCount > 0 && !isLocked && (
                  <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {activeKitchenCount}
                  </span>
                )}
                {isLocked && <Lock className="h-3.5 w-3.5 text-slate-600 shrink-0" />}
              </Link>
            );
          })}

          <div className="my-3 border-t border-white/[0.06]" />

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setGlossaryOpen(true);
            }}
            className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.05] hover:text-white transition"
          >
            <BookOpen className="h-4 w-4 text-slate-400" />
            <span>คู่มือคำศัพท์ธุรกิจ</span>
          </button>

          <a
            href={`${API_BASE_URL}/docs`}
            target="_blank"
            rel="noreferrer"
            className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold text-sky-300/90 hover:bg-sky-500/10 transition"
          >
            <span className="flex items-center gap-2.5">
              <Flame className="h-4 w-4 text-sky-400" />
              <span>FastAPI Swagger /docs</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </a>
        </nav>
      </div>

      {/* Role Footer */}
      <div className="p-3 border-t border-white/[0.08]">
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
          <div className="flex items-center gap-2.5 mb-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold text-[#0B0F19]"
              style={{ backgroundColor: roleMeta.accentHex }}
            >
              {roleMeta.shortLabel[0]}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-100 truncate">
                {roleMeta.label}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {role === "manager" ? "Full Access • JWT" : "Restricted Role • JWT"}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href="/role-select"
              className="flex items-center justify-center gap-1 rounded-lg bg-white/5 border border-white/10 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-[#00F5A0] transition"
            >
              <Repeat className="h-3 w-3" />
              สลับบทบาท
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1 rounded-lg bg-rose-500/10 border border-rose-500/30 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 transition"
            >
              <LogOut className="h-3 w-3" />
              ออกระบบ
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#0B0F19]">
      {/* Desktop Sidebar — locked full height */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0F172A] border-r border-white/[0.08] h-full overflow-hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 h-full bg-[#0F172A] border-r border-white/10 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper — header locked at top, body scrolls cleanly */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar */}
        <header className="shrink-0 z-30 flex h-16 items-center justify-between gap-3 bg-[#0F172A]/90 backdrop-blur-xl border-b border-white/[0.08] px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-white/10"
              aria-label="เปิดเมนู"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-3 py-1 font-medium text-slate-300">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Python FastAPI + Next.js 16
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {/* WebSocket Live Pill */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                wsStatus === "connected"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : wsStatus === "connecting"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wsStatus === "connected"
                    ? "bg-emerald-400 animate-pulse"
                    : wsStatus === "connecting"
                    ? "bg-amber-400"
                    : "bg-rose-400"
                }`}
              />
              {wsStatus === "connected"
                ? "WS Live Sync"
                : wsStatus === "connecting"
                ? "WS Connecting..."
                : "WS Offline"}
            </span>

            {/* Database Status Pill */}
            <span
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                health?.database === "CONNECTED"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.database === "CONNECTED" ? "bg-emerald-400" : "bg-rose-400"
                }`}
              />
              {health?.database === "CONNECTED"
                ? `${health.driver} Online`
                : "FastAPI Offline"}
            </span>

            {/* Role Switcher Pill */}
            <div className="relative">
              <button
                onClick={() => setRoleDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold border transition"
                style={{
                  backgroundColor: `${roleMeta.accentHex}18`,
                  borderColor: `${roleMeta.accentHex}45`,
                  color: roleMeta.accentHex,
                }}
              >
                <span>{roleMeta.label}</span>
                {authVerified && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider">
                    JWT
                  </span>
                )}
              </button>

              {roleDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl glass-panel p-1.5 shadow-2xl z-40">
                  {(["manager", "cashier", "kitchen"] as UserRole[]).map((r) => {
                    const meta = ROLE_META[r];
                    const isCurrent = role === r;
                    return (
                      <button
                        key={r}
                        onClick={() => {
                          setRoleDropdownOpen(false);
                          if (isCurrent) return;
                          // Always require PIN authentication when switching roles
                          setPinChallenge({
                            targetRole: r,
                            destination: meta.defaultRoute,
                          });
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition ${
                          isCurrent
                            ? "bg-white/10 text-white"
                            : "text-slate-300 hover:bg-white/5"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {!isCurrent && <Lock className="h-3 w-3 text-slate-500" />}
                          {meta.label}
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.accentHex }}
                        />
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-white/10" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 transition"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออกจากระบบ (Logout)
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>

      {/* Strict Role PIN Unlock Modal */}
      <ManagerPinModal
        open={pinChallenge !== null}
        targetRole={pinChallenge?.targetRole || "manager"}
        onClose={() => setPinChallenge(null)}
        onSuccess={(authenticatedRole) => {
          const dest =
            pinChallenge?.destination || ROLE_META[authenticatedRole].defaultRoute;
          setPinChallenge(null);
          showToast(
            `ยืนยันสิทธิ์ ${ROLE_META[authenticatedRole].label} (JWT) เรียบร้อย`,
            "success"
          );
          router.push(dest);
        }}
      />
    </div>
  );
}
