"use client";

import { Scale, ShieldAlert, X } from "lucide-react";
import { formatCurrency } from "@/lib/formatters";
import type { Recipe } from "@/types";

interface Props {
  recipe: Recipe | null;
  onClose: () => void;
}

export function PortionGuideModal({ recipe, onClose }: Props) {
  if (!recipe) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-lg rounded-2xl border-emerald-500/30 p-6 shadow-glow animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-[#00F5A0]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-white">
                  สเปกการปรุง (Portion Guide)
                </h3>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-[#00F5A0]">
                  คุมต้นทุนเชฟ
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">{recipe.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            กรุณาชั่งตวงตามสเปก เพื่อรักษามาตรฐานรสชาติและควบคุม Food Cost % ของร้าน
          </span>
        </div>

        <div className="mt-4 space-y-2 max-h-[45vh] overflow-y-auto pr-1">
          {recipe.items.map((item) => (
            <div
              key={item.ingredientId}
              className="flex items-center justify-between rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3"
            >
              <div>
                <p className="text-sm font-bold text-slate-100">{item.name}</p>
                <p className="text-[11px] text-slate-400">
                  Yield {item.yieldPercent}% • ต้นทุนส่วนนี้ {formatCurrency(item.itemCost, 2)} ({item.percentageOfTotalCost}%)
                </p>
              </div>
              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-3 py-1.5 text-sm font-extrabold text-[#00F5A0]">
                {item.quantityUsed} {item.unit}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
          <span>
            ต้นทุนรวมมาตรฐาน:{" "}
            <strong className="text-slate-100">
              {formatCurrency(recipe.totalCost, 2)}
            </strong>{" "}
            (Food Cost {recipe.foodCostPercentage.toFixed(1)}%)
          </span>
          <button onClick={onClose} className="btn-primary text-xs py-2">
            รับทราบสเปกการปรุง (เข้าใจแล้ว)
          </button>
        </div>
      </div>
    </div>
  );
}
