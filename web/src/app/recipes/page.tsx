"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Pencil,
  PlusCircle,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BlurText } from "@/components/reactbits";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/formatters";

export default function RecipesPage() {
  const { recipes, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const categories = useMemo(() => {
    const s = new Set<string>(["All"]);
    recipes.forEach((r) => s.add(r.category));
    return Array.from(s);
  }, [recipes]);

  const filtered = useMemo(() => {
    return recipes.filter((r) => {
      const matchCat = category === "All" || r.category === category;
      const q = search.trim().toLowerCase();
      return matchCat && (!q || r.name.toLowerCase().includes(q));
    });
  }, [recipes, category, search]);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`ยืนยันลบสูตรอาหาร "${name}" ใช่หรือไม่?`)) return;
    try {
      await api.deleteRecipe(id);
      await refreshCatalog();
      showToast(`ลบสูตรอาหาร "${name}" เรียบร้อยแล้ว`, "info");
    } catch {
      showToast("ไม่สามารถลบสูตรอาหารนี้ได้ (อาจมีประวัติการขายผูกอยู่)", "danger");
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="สูตรอาหารและต้นทุนมาตรฐาน (Recipes & BOM)"
              className="text-2xl font-black text-white tracking-tight"
            />
            <p className="text-xs text-[#B19EEF]/75 mt-0.5">
              จัดการสูตรอาหารทั้ง {recipes.length} เมนู ตรวจสอบ Food Cost % และกำไรต่อจานแบบเรียลไทม์
            </p>
          </div>
          <Link href="/recipes/builder" className="btn-primary text-xs">
            <PlusCircle className="h-4 w-4" />
            สร้างสูตรอาหารใหม่ (Recipe Builder)
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold border transition ${
                  category === cat
                    ? "bg-emerald-500/20 border-emerald-500/50 text-[#00F5A0]"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาสูตรอาหาร..."
              className="input-dark pl-10 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((recipe) => {
            const fcColor =
              !recipe.isOverTarget
                ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/35"
                : recipe.foodCostPercentage <= recipe.targetCostPercent + 5
                ? "text-amber-400 bg-amber-500/15 border-amber-500/35"
                : "text-rose-400 bg-rose-500/15 border-rose-500/35";

            return (
              <div
                key={recipe.id}
                className="glass-card glass-card-hover p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="rounded-md bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                      {recipe.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {!recipe.canCook ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-400">
                          <AlertTriangle className="h-3 w-3" /> Out of Stock
                        </span>
                      ) : recipe.maxPortionsAvailable <= 3 ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                          <Zap className="h-3 w-3" /> เหลือ {recipe.maxPortionsAvailable} ที่
                        </span>
                      ) : null}
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${fcColor}`}
                      >
                        FC {formatPercent(recipe.foodCostPercentage)}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-white leading-snug">
                    {recipe.name}
                  </h3>

                  {/* Ingredient preview tags */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {recipe.items.map((it) => (
                      <span
                        key={it.ingredientId}
                        className="rounded-lg bg-slate-900/80 border border-white/[0.06] px-2 py-1 text-[10.5px] text-slate-300"
                      >
                        {it.name.split("(")[0].trim()} • {it.quantityUsed}
                        {it.unit}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 text-center">
                    <div>
                      <p className="text-[10px] text-slate-400">ราคาขาย</p>
                      <p className="text-sm font-extrabold text-white mt-0.5">
                        {formatCurrency(recipe.sellingPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">ต้นทุน BOM</p>
                      <p className="text-sm font-bold text-amber-300 mt-0.5">
                        {formatCurrency(recipe.totalCost, 1)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">กำไร/จาน</p>
                      <p className="text-sm font-extrabold text-[#00F5A0] mt-0.5">
                        {formatCurrency(recipe.contributionMargin)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      ยอดขาย {recipe.unitsSoldMonthly} จาน/เดือน
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/recipes/builder?id=${recipe.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-[#00F5A0] transition"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        แก้ไข
                      </Link>
                      <button
                        onClick={() => handleDelete(recipe.id, recipe.name)}
                        className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/40 transition"
                        title="ลบสูตร"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
