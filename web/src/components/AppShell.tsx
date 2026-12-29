"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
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
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Receipt,
  RefreshCw,
  Repeat,
  Search,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { API_BASE_URL } from "@/lib/api";
import { canRoleAccessRoute, ROLE_META, type UserRole } from "@/types";
import { ManagerPinModal } from "./ManagerPinModal";
import {
  QuickCommandPalette,
  type PaletteNavRoute,
} from "./QuickCommandPalette";
import { AuroraBackground } from "./reactbits";

interface NavGroup {
  id: string;
  title: string;
  shortTitle: string;
  items: PaletteNavRoute[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "operations",
    title: "หน้าร้าน & ครัว",
    shortTitle: "POS",
    items: [
      {
        href: "/pos",
        label: "รับออเดอร์ (Quick POS)",
        group: "หน้าร้าน & ครัว",
        keywords: "pos order cart ขาย สั่งอาหาร",
        icon: ShoppingCart,
        roles: ["manager", "cashier"],
      },
      {
        href: "/kds",
        label: "จอคิวอาหาร (KDS)",
        group: "หน้าร้าน & ครัว",
        keywords: "kds kitchen ครัว คิว",
        icon: ChefHat,
        roles: ["manager", "kitchen"],
      },
      {
        href: "/display",
        label: "จอใหญ่ & จุดเสิร์ฟ (TV)",
        group: "หน้าร้าน & ครัว",
        keywords: "tv display เรียกคิว หน้าร้าน",
        icon: Monitor,
        roles: ["manager", "cashier", "kitchen"],
      },
      {
        href: "/orders",
        label: "ประวัติการขาย",
        group: "หน้าร้าน & ครัว",
        keywords: "orders history sales void บิล ยอดขาย",
        icon: Receipt,
        roles: ["manager", "cashier"],
      },
    ],
  },
  {
    id: "catalog",
    title: "คลัง & สูตรอาหาร",
    shortTitle: "คลัง",
    items: [
      {
        href: "/ingredients",
        label: "วัตถุดิบ & คลัง",
        group: "คลัง & สูตรอาหาร",
        keywords: "ingredients stock inventory restock สต็อก คลัง",
        icon: Package,
        roles: ["manager"],
      },
      {
        href: "/recipes",
        label: "สูตรอาหาร (Recipes)",
        group: "คลัง & สูตรอาหาร",
        keywords: "recipes menu bom food cost เมนู สูตร",
        icon: UtensilsCrossed,
        roles: ["manager"],
      },
      {
        href: "/recipes/builder",
        label: "สร้างสูตร (Builder)",
        group: "คลัง & สูตรอาหาร",
        keywords: "builder create recipe สร้างสูตรใหม่",
        icon: PlusCircle,
        roles: ["manager"],
      },
      {
        href: "/stock-movements",
        label: "ประวัติเข้า-ออกคลัง",
        group: "คลัง & สูตรอาหาร",
        keywords: "stock movements waste log ของเสีย รับเข้า ตัดสต็อก",
        icon: History,
        roles: ["manager"],
      },
    ],
  },
  {
    id: "analytics",
    title: "วิเคราะห์ & AI",
    shortTitle: "AI",
    items: [
      {
        href: "/dashboard",
        label: "ภาพรวม & Matrix",
        group: "วิเคราะห์ & AI",
        keywords: "dashboard matrix star dog plowhorse puzzle ภาพรวม กำไร",
        icon: LayoutDashboard,
        roles: ["manager"],
      },
      {
        href: "/forecast",
        label: "พยากรณ์ AI & ของเสีย",
        group: "วิเคราะห์ & AI",
        keywords: "forecast ai numpy auto po พยากรณ์ สั่งซื้อ",
        icon: Sparkles,
        roles: ["manager"],
      },
      {
        href: "/simulation",
        label: "จำลองต้นทุน (What-If)",
        group: "วิเคราะห์ & AI",
        keywords: "simulation what-if price shock จำลองราคา ต้นทุน",
        icon: SlidersHorizontal,
        roles: ["manager"],
      },
    ],
  },
];

const ALL_NAV_ROUTES: PaletteNavRoute[] = NAV_GROUPS.flatMap((g) => g.items);
const SIDEBAR_STORAGE_KEY = "menueng_sidebar_collapsed";
const THEME_STORAGE_KEY = "menueng_theme";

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
    ingredients,
    isLoadingData,
    refreshCatalog,
    setGlossaryOpen,
    showToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [commandOpen, setCommandOpen] = useState(false);
  const [retryingApi, setRetryingApi] = useState(false);
  const [pinChallenge, setPinChallenge] = useState<{
    targetRole: UserRole;
    destination: string;
  } | null>(null);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);

  const handleCloseCommand = useCallback(() => setCommandOpen(false), []);
  const handleLockedRoute = useCallback(
    (targetRole: UserRole, destination: string) =>
      setPinChallenge({ targetRole, destination }),
    []
  );

  // Close role dropdown when clicking outside
  useEffect(() => {
    if (!roleDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        roleMenuRef.current &&
        !roleMenuRef.current.contains(e.target as Node)
      ) {
        setRoleDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [roleDropdownOpen]);

  const roleMeta = ROLE_META[role];
  const activeKitchenCount = tickets.filter((t) => t.status !== "SERVED").length;
  const lowStockCount = useMemo(
    () => ingredients.filter((i) => i.isCriticalStock || i.isLowStock).length,
    [ingredients]
  );

  // Restore sidebar rail & theme preference on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setSidebarCollapsed(true);
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light") {
        setTheme("light");
        document.documentElement.classList.add("light");
        document.documentElement.classList.remove("dark");
      } else {
        setTheme("dark");
        document.documentElement.classList.add("dark");
        document.documentElement.classList.remove("light");
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      if (next === "light") {
        document.documentElement.classList.add("light");
        document.documentElement.classList.remove("dark");
      } else {
        document.documentElement.classList.add("dark");
        document.documentElement.classList.remove("light");
      }
      return next;
    });
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  // Global Ctrl+K / Cmd+K Quick Search Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const currentNavRoute = useMemo(() => {
    return (
      ALL_NAV_ROUTES.find((item) => item.href === pathname) ||
      ALL_NAV_ROUTES.find(
        (item) =>
          item.href !== "/recipes" &&
          item.href !== "/" &&
          pathname.startsWith(item.href + "/")
      )
    );
  }, [pathname]);

  if (isAuthLoading) {
    return (
      <div className="relative min-h-screen bg-[#060010] flex flex-col items-center justify-center gap-3 text-slate-300 overflow-hidden">
        <AuroraBackground variant="hero" />
        <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5227FF]/30 to-[#00F5A0]/20 border border-[#B19EEF]/40 text-[#B19EEF] shadow-glow-purple animate-pulse">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <p className="relative z-10 text-sm font-bold text-slate-200">
          กำลังตรวจสอบสิทธิ์ JWT...
        </p>
      </div>
    );
  }

  if (!authVerified || !canRoleAccessRoute(role, pathname)) {
    return null;
  }

  const handleNavClick = (item: PaletteNavRoute, e: React.MouseEvent) => {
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

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand Header + Collapse Rail Toggle */}
      <div
        className={`flex items-center border-b border-[#B19EEF]/[0.12] ${
          collapsed ? "justify-center px-2 py-4" : "justify-between gap-2 px-4 py-4"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            data-on-accent="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm"
          >
            <UtensilsCrossed className="h-5 w-5 stroke-[2.4]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold tracking-tight text-white truncate">
                  MenuEng Pro
                </h1>
                <span className="rounded-md bg-emerald-500/20 border border-emerald-500/35 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                  PRO
                </span>
              </div>
              <p className="text-[10.5px] text-[#B19EEF]/70 truncate">
                {roleMeta.shortLabel} Workspace
              </p>
            </div>
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-[#B19EEF]/70 hover:bg-[#B19EEF]/10 hover:text-white transition"
            title="พับแถบเมนูด้านข้างเพื่อขยายพื้นที่หน้าจอ"
            aria-label="พับแถบเมนูด้านข้าง"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Expand Button when Collapsed */}
      {collapsed && (
        <div className="hidden lg:flex justify-center pt-2.5 pb-1">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="rounded-lg p-2 text-[#B19EEF]/75 hover:bg-[#5227FF]/20 hover:text-white transition"
            title="ขยายแถบเมนูด้านข้าง"
            aria-label="ขยายแถบเมนูด้านข้าง"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Grouped Main Nav */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            {!collapsed ? (
              <div className="px-2.5 mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B19EEF]/55">
                  {group.title}
                </span>
              </div>
            ) : (
              <div
                className="mx-2 my-1.5 border-t border-[#B19EEF]/[0.12] first:hidden"
                aria-hidden="true"
              />
            )}

            <nav className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/recipes" &&
                    item.href !== "/" &&
                    pathname.startsWith(item.href + "/"));
                const isLocked = !item.roles.includes(role);
                const badgeCount =
                  item.href === "/kds" && !isLocked
                    ? activeKitchenCount
                    : item.href === "/ingredients" && !isLocked
                    ? lowStockCount
                    : 0;
                const badgeTone =
                  item.href === "/ingredients"
                    ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                    : "bg-amber-500/20 border-amber-500/40 text-amber-300";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? `${item.label}${isLocked ? " (ต้องใช้ PIN)" : ""}` : undefined}
                    onClick={(e) => handleNavClick(item, e)}
                    className={`group relative flex items-center rounded-xl transition-all duration-200 ${
                      collapsed
                        ? "justify-center p-2.5"
                        : "justify-between px-3 py-2 text-[13px] font-semibold"
                    } ${
                      isActive
                        ? "app-nav-active bg-emerald-500/15 text-white border border-emerald-500/40"
                        : isLocked
                        ? "text-slate-500 hover:bg-white/[0.04] border border-transparent"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-emerald-500"
                      />
                    )}

                    <span
                      className={`flex items-center min-w-0 ${
                        collapsed ? "justify-center" : "gap-2.5"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive
                            ? "text-[#00F5A0]"
                            : isLocked
                            ? "text-slate-600"
                            : "text-[#B19EEF]/70 group-hover:text-[#B19EEF]"
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>

                    {!collapsed && badgeCount > 0 && (
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${badgeTone}`}
                      >
                        {badgeCount}
                      </span>
                    )}

                    {collapsed && badgeCount > 0 && (
                      <span
                        className={`absolute top-1 right-1 h-2 w-2 rounded-full ${
                          item.href === "/ingredients" ? "bg-rose-400" : "bg-amber-400"
                        }`}
                      />
                    )}

                    {!collapsed && isLocked && (
                      <Lock className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}

        {/* Tools & Docs */}
        <div className="pt-2 border-t border-[#B19EEF]/[0.1] space-y-1">
          <button
            type="button"
            title={collapsed ? "คู่มือคำศัพท์ธุรกิจ" : undefined}
            onClick={() => {
              setMobileMenuOpen(false);
              setGlossaryOpen(true);
            }}
            className={`w-full flex items-center rounded-xl text-[13px] font-semibold text-slate-300 hover:bg-[#B19EEF]/[0.08] hover:text-white transition ${
              collapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2"
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0 text-[#B19EEF]/70" />
            {!collapsed && <span className="truncate">คู่มือคำศัพท์ธุรกิจ</span>}
          </button>

          <a
            href={`${API_BASE_URL}/docs`}
            target="_blank"
            rel="noreferrer"
            title={collapsed ? "FastAPI Swagger /docs" : undefined}
            className={`w-full flex items-center rounded-xl text-xs font-semibold text-[#B19EEF] hover:bg-[#5227FF]/15 transition ${
              collapsed ? "justify-center p-2.5" : "justify-between px-3 py-2"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Flame className="h-4 w-4 shrink-0 text-violet-400" />
              {!collapsed && <span className="truncate">FastAPI Swagger</span>}
            </span>
            {!collapsed && <ExternalLink className="h-3.5 w-3.5 opacity-70" />}
          </a>
        </div>
      </div>

      {/* Role Footer */}
      <div className="p-2.5 border-t border-[#B19EEF]/[0.12]">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/role-select"
              title={`${roleMeta.label} • คลิกสลับบทบาท`}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold text-[#060010] hover:brightness-110 transition"
              style={{ backgroundColor: roleMeta.accentHex }}
            >
              {roleMeta.shortLabel[0]}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              className="flex h-8 w-9 items-center justify-center rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-[#110A24]/85 border border-[#B19EEF]/[0.15] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="flex items-center gap-2.5 mb-2">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-[#060010]"
                style={{ backgroundColor: roleMeta.accentHex }}
              >
                {roleMeta.shortLabel[0]}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-100 truncate">
                  {roleMeta.label}
                </p>
                <p className="text-[10px] text-[#B19EEF]/65 truncate">
                  {role === "manager" ? "Full Access • JWT" : "Restricted Role • JWT"}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Link
                href="/role-select"
                className="flex items-center justify-center gap-1 rounded-lg bg-[#B19EEF]/[0.08] border border-[#B19EEF]/20 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-[#5227FF]/25 hover:border-[#B19EEF]/45 hover:text-white transition"
              >
                <Repeat className="h-3 w-3" />
                สลับบทบาท
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-1 rounded-lg bg-rose-500/12 border border-rose-500/30 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25 transition"
              >
                <LogOut className="h-3 w-3" />
                ออกระบบ
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const CurrentIcon = currentNavRoute?.icon;

  return (
    <div className="app-workspace relative flex h-screen overflow-hidden bg-[#090910]">
      <AuroraBackground variant="subtle" />

      {/* Desktop Collapsible Sidebar — locked full height */}
      <aside
        className={`app-sidebar relative z-20 hidden lg:flex lg:flex-col shrink-0 bg-[#0D0D16]/95 backdrop-blur-md border-r border-slate-800 h-full overflow-hidden transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/75 backdrop-blur-md"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="app-sidebar w-72 h-full bg-[#0D0D16] border-r border-slate-800 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="ปิดเมนู"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper — header locked at top, body scrolls cleanly */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Context-Aware Top Bar */}
        <header className="app-topbar shrink-0 z-30 flex h-14 items-center justify-between gap-3 bg-[#0D0D16]/90 backdrop-blur-md border-b border-slate-800 px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-[#B19EEF]/10"
              aria-label="เปิดเมนู"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Current Page Breadcrumb */}
            {currentNavRoute && (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-semibold text-[#B19EEF]/65 shrink-0">
                  {currentNavRoute.group}
                </span>
                <span className="text-slate-600">/</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white truncate">
                  {CurrentIcon && (
                    <CurrentIcon className="h-3.5 w-3.5 text-[#00F5A0] shrink-0" />
                  )}
                  <span className="truncate">{currentNavRoute.label}</span>
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 justify-end">
            {/* High-Contrast Light / Dark Mode Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/15 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/[0.12] hover:text-white transition"
              title={
                theme === "dark"
                  ? "สลับเป็นโหมดสว่างคอนทราสต์สูง (เหมาะสำหรับหน้าร้าน/ครัวไฟสว่าง)"
                  : "สลับกลับเป็นโหมดมืด"
              }
              aria-label="สลับโหมดสีหน้าจอ"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden md:inline">โหมดสว่าง</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" />
                  <span className="hidden md:inline">โหมดมืด</span>
                </>
              )}
            </button>

            {/* Quick Search Command Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#130B28]/90 border border-[#B19EEF]/20 px-3 py-1.5 text-xs text-slate-300 hover:border-[#B19EEF]/45 hover:text-white transition"
              title="ค้นหาด่วน (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-[#B19EEF]" />
              <span className="hidden md:inline">ค้นหาหน้า / เมนู...</span>
              <kbd className="hidden sm:inline-flex items-center rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                Ctrl K
              </kbd>
            </button>

            {/* Compact System Sync Status Pill */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                wsStatus === "connected" && health?.database === "CONNECTED"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : wsStatus === "connecting"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
              title={`WebSocket: ${wsStatus} | DB: ${health?.driver || "Offline"}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wsStatus === "connected" && health?.database === "CONNECTED"
                    ? "bg-emerald-400 animate-pulse"
                    : wsStatus === "connecting"
                    ? "bg-amber-400"
                    : "bg-rose-400"
                }`}
              />
              <span className="hidden xl:inline">
                {wsStatus === "connected" && health?.database === "CONNECTED"
                  ? `Live • ${health.driver}`
                  : wsStatus === "connecting"
                  ? "Connecting..."
                  : "Offline"}
              </span>
            </span>

            {/* Role Switcher Pill */}
            <div ref={roleMenuRef} className="relative">
              <button
                onClick={() => setRoleDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border transition"
                style={{
                  backgroundColor: `${roleMeta.accentHex}18`,
                  borderColor: `${roleMeta.accentHex}45`,
                  color: roleMeta.accentHex,
                }}
              >
                <span className="max-w-[110px] truncate">{roleMeta.label}</span>
                {authVerified && (
                  <span className="hidden sm:inline rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider">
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

        {/* API Offline Recovery Banner (IT Support Diagnostic + 1-Click Retry) */}
        {!isLoadingData && health === null && (
          <div className="shrink-0 bg-rose-500/15 border-b border-rose-500/35 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-rose-300 font-semibold">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>
                ไม่สามารถเชื่อมต่อ FastAPI Backend ({API_BASE_URL}) ได้ชั่วคราว — ข้อมูลบางส่วนอาจไม่อัปเดต
              </span>
            </div>
            <button
              type="button"
              disabled={retryingApi}
              onClick={async () => {
                setRetryingApi(true);
                await refreshCatalog();
                setRetryingApi(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 border border-rose-500/45 px-3 py-1 text-[11px] font-extrabold text-rose-200 hover:bg-rose-500/30 transition disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${retryingApi ? "animate-spin" : ""}`}
              />
              {retryingApi ? "กำลังเชื่อมต่อ..." : "ลองเชื่อมต่อใหม่"}
            </button>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <div className="mx-auto w-full max-w-[1640px]">{children}</div>
        </main>
      </div>

      {/* Global Ctrl+K Command Palette */}
      <QuickCommandPalette
        open={commandOpen}
        onClose={handleCloseCommand}
        routes={ALL_NAV_ROUTES}
        onLockedRoute={handleLockedRoute}
      />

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
