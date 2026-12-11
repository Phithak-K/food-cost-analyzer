"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  Package,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatCurrency } from "@/lib/formatters";
import type { UserRole } from "@/types";

export interface PaletteNavRoute {
  href: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

interface QuickCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  routes: PaletteNavRoute[];
  onLockedRoute: (neededRole: UserRole, destination: string) => void;
}

interface PaletteEntry {
  id: string;
  kind: "page" | "recipe" | "ingredient";
  title: string;
  subtitle: string;
  badge?: string;
  locked?: boolean;
  onSelect: () => void;
}

export function QuickCommandPalette({
  open,
  onClose,
  routes,
  onLockedRoute,
}: QuickCommandPaletteProps) {
  const router = useRouter();
  const { role, recipes, ingredients } = useApp();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    // 1. Pages / Routes
    for (const r of routes) {
      const match =
        !q ||
        r.label.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.keywords.toLowerCase().includes(q) ||
        r.href.toLowerCase().includes(q);
      if (!match) continue;
      const locked = !r.roles.includes(role);
      const neededRole: UserRole = r.roles.includes("manager")
        ? "manager"
        : r.roles[0];
      list.push({
        id: `page_${r.href}`,
        kind: "page",
        title: r.label,
        subtitle: `${r.group} • ${r.href}`,
        badge: locked ? "ต้องใช้ PIN" : "หน้าเมนู",
        locked,
        onSelect: () => {
          onClose();
          if (locked) {
            onLockedRoute(neededRole, r.href);
          } else {
            router.push(r.href);
          }
        },
      });
    }

    // 2. Recipes (show when searching or top 4)
    if (q.length > 0) {
      const canEditRecipe = role === "manager";
      const matchedRecipes = recipes
        .filter(
          (rec) =>
            rec.name.toLowerCase().includes(q) ||
            rec.category.toLowerCase().includes(q)
        )
        .slice(0, 6);

      for (const rec of matchedRecipes) {
        const dest = canEditRecipe ? `/recipes/builder?id=${rec.id}` : "/pos";
        list.push({
          id: `recipe_${rec.id}`,
          kind: "recipe",
          title: rec.name,
          subtitle: `${rec.category} • ขาย ${formatCurrency(rec.sellingPrice)} • FC ${rec.foodCostPercentage.toFixed(1)}%`,
          badge: canEditRecipe ? "แก้สูตร" : "ดูใน POS",
          onSelect: () => {
            onClose();
            router.push(dest);
          },
        });
      }

      // 3. Ingredients (Manager only)
      if (role === "manager") {
        const matchedIngredients = ingredients
          .filter(
            (ing) =>
              ing.name.toLowerCase().includes(q) ||
              ing.category.toLowerCase().includes(q) ||
              ing.supplier.toLowerCase().includes(q)
          )
          .slice(0, 6);

        for (const ing of matchedIngredients) {
          list.push({
            id: `ing_${ing.id}`,
            kind: "ingredient",
            title: ing.name,
            subtitle: `${ing.category} • คงเหลือ ${ing.currentStock} ${ing.purchaseUnit} • ${ing.supplier}`,
            badge: ing.isCriticalStock
              ? "สต็อกวิกฤต"
              : ing.isLowStock
              ? "ใกล้หมด"
              : "วัตถุดิบ",
            onSelect: () => {
              onClose();
              router.push("/ingredients");
            },
          });
        }
      }
    }

    return list;
  }, [query, routes, role, recipes, ingredients, router, onClose, onLockedRoute]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          entries.length > 0 ? (prev + 1) % entries.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          entries.length > 0 ? (prev - 1 + entries.length) % entries.length : 0
        );
      } else if (e.key === "Enter" && entries[activeIndex]) {
        e.preventDefault();
        entries[activeIndex].onSelect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, entries, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-sm p-4 pt-[10vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl glass-panel overflow-hidden animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#B19EEF]/[0.14]">
          <Search className="h-4 w-4 text-[#B19EEF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="พิมพ์เพื่อข้ามหน้า, ค้นหาเมนูอาหาร หรือวัตถุดิบในคลัง..."
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="ปิดค้นหาด่วน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              ไม่พบรายการที่ตรงกับ &ldquo;{query}&rdquo;
            </div>
          ) : (
            entries.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? "bg-[#5227FF]/25 border border-[#B19EEF]/40 text-white"
                      : "border border-transparent text-slate-300 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        item.kind === "page"
                          ? "bg-[#5227FF]/20 border-[#B19EEF]/30 text-[#B19EEF]"
                          : item.kind === "recipe"
                          ? "bg-emerald-500/15 border-emerald-500/30 text-[#00F5A0]"
                          : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                      }`}
                    >
                      {item.locked ? (
                        <Lock className="h-3.5 w-3.5 text-slate-400" />
                      ) : item.kind === "recipe" ? (
                        <UtensilsCrossed className="h-3.5 w-3.5" />
                      ) : item.kind === "ingredient" ? (
                        <Package className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {item.badge && (
                    <span className="shrink-0 rounded-md bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Keyboard Hints Footer */}
        <div className="px-4 py-2.5 border-t border-[#B19EEF]/[0.12] bg-[#060010]/60 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                ↑↓
              </kbd>{" "}
              เลือก
            </span>
            <span>
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                Enter
              </kbd>{" "}
              เปิดหน้า
            </span>
            <span>
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                Esc
              </kbd>{" "}
              ปิด
            </span>
          </div>
          <span className="text-[#B19EEF]/75">Quick Jump</span>
        </div>
      </div>
    </div>
  );
}
