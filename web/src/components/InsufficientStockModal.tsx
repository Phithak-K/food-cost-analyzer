"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, PackagePlus, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import type { InsufficientIngredientDetail } from "@/types";

interface Props {
  items: InsufficientIngredientDetail[];
  onClose: () => void;
}

export function InsufficientStockModal({ items, onClose }: Props) {
  const { role } = useApp();
  const router = useRouter();

  if (items.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#0F172A]/95 p-6 shadow-glow-rose backdrop-blur-xl animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-rose-400">
                วัตถุดิบไม่เพียงพอ (Out of Stock)
              </h3>
              <p className="text-xs text-slate-400">
                ระบบ Atomic Stock Protection บล็อกออเดอร์นี้เพื่อป้องกันยอดขายเกินคลังจริง
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          {items.map((item) => (
            <div
              key={item.ingredientId || item.name}
              className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-slate-100">{item.name}</p>
                <p className="text-xs text-rose-300 mt-0.5">
                  คงเหลือ{" "}
                  <span className="font-extrabold">
                    {item.availableStock} {item.unit}
                  </span>{" "}
                  • ต้องการใช้{" "}
                  <span className="font-extrabold">
                    {item.requiredStock} {item.unit}
                  </span>
                </p>
              </div>
              <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-extrabold text-rose-300 shrink-0">
                ขาด {(Math.max(0, item.requiredStock - item.availableStock)).toFixed(2)}{" "}
                {item.unit}
              </span>
            </div>
          ))}
        </div>

        {role !== "manager" && (
          <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200">
            กรุณาแจ้ง <span className="font-bold">ผู้จัดการเติมของ</span> หรือแนะนำลูกค้าเปลี่ยนเป็นเมนูอื่นแทน
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button onClick={onClose} className="btn-ghost">
            รับทราบ (ปิดหน้าต่าง)
          </button>
          {role === "manager" && (
            <button
              onClick={() => {
                onClose();
                router.push("/ingredients");
              }}
              className="btn-primary"
            >
              <PackagePlus className="h-4 w-4" />
              ไปที่คลังเพื่อเติมสต็อก
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
