"use client";

import { useState } from "react";
import { BookOpen, Search, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

const GLOSSARY_TERMS = [
  {
    term: "Food Cost % (เปอร์เซ็นต์ต้นทุนอาหาร)",
    category: "Costing",
    color: "text-emerald-400",
    formula: "(ต้นทุนวัตถุดิบต่อจาน ÷ ราคาขาย) × 100",
    desc: "สัดส่วนต้นทุนวัตถุดิบเทียบกับราคาขาย เกณฑ์มาตรฐานร้านอาหารที่ดีควรคุมให้อยู่ที่ 25%–32% หากเกิน 35% แสดงว่าต้นทุนบวมหรือตั้งราคาต่ำเกินไป",
  },
  {
    term: "Contribution Margin (กำไรขั้นต้นต่อจาน)",
    category: "Costing",
    color: "text-emerald-400",
    formula: "ราคาขาย − ต้นทุนวัตถุดิบต่อจาน",
    desc: "จำนวนเงินกำไรสุทธิที่เหลือจริงจากการขายเมนูนั้น 1 จาน ก่อนหักค่าเช่าและค่าแรง เป็นแกนตั้งของ Kasavana & Smith Matrix",
  },
  {
    term: "Yield % (อัตราส่วนเนื้อสุทธิหลังตัดแต่ง)",
    category: "Inventory",
    color: "text-sky-400",
    formula: "(น้ำหนักพร้อมปรุง ÷ น้ำหนักที่ซื้อมา) × 100",
    desc: "เปอร์เซ็นต์วัตถุดิบที่ใช้ได้จริงหลังปอกเปลือก แกะหัวกุ้ง หรือเลาะไขมัน เช่น กุ้งลายเสือ Yield 75% ทำให้ต้นทุนจริงต่อกรัมสูงขึ้น 1.33 เท่า",
  },
  {
    term: "Star (เมนูทำเงินยอดนิยม)",
    category: "Matrix",
    color: "text-emerald-400",
    formula: "ยอดขายสูง + กำไรต่อจานสูง",
    desc: "เมนูพระเอกของร้าน ควรรักษาคุณภาพ รสชาติ สเปกการตัก (Portion Guide) และโปรโมตในจุดที่ลูกค้ามองเห็นชัดที่สุด",
  },
  {
    term: "Plowhorse (เมนูม้างาน)",
    category: "Matrix",
    color: "text-amber-400",
    formula: "ยอดขายสูง + กำไรต่อจานต่ำ",
    desc: "เมนูที่ลูกค้าชอบสั่งเยอะแต่กำไรบาง แนะนำปรับขึ้นราคาเล็กน้อย ลดต้นทุนเครื่องเคียง หรือขายคู่เครื่องดื่มกำไรสูง",
  },
  {
    term: "Puzzle (เมนูปริศนา)",
    category: "Matrix",
    color: "text-purple-400",
    formula: "ยอดขายต่ำ + กำไรต่อจานสูง",
    desc: "เมนูที่กำไรดีมากแต่คนไม่ค่อยสั่ง แนะนำให้พนักงานเชียร์ขาย ปรับชื่อ/รูปภาพ หรือทำโปรโมชันจัดเซ็ตคอมโบ",
  },
  {
    term: "Dog (เมนูควรปรับปรุง/ตัดออก)",
    category: "Matrix",
    color: "text-rose-400",
    formula: "ยอดขายต่ำ + กำไรต่อจานต่ำ",
    desc: "เมนูที่ขายไม่ดีแถมกำไรน้อยและเสี่ยงทำให้วัตถุดิบเน่าเสียค้างคลัง ควรปรับสูตรใหม่หรือถอดออกจากเล่มเมนู",
  },
  {
    term: "BOM Auto-Deduction (ตัดสต็อกตามสูตรอัตโนมัติ)",
    category: "Operations",
    color: "text-sky-400",
    formula: "Bill of Materials × จำนวนจานที่สั่ง",
    desc: "เมื่อแคชเชียร์ยืนยันออเดอร์ ระบบจะแตกสูตรอาหารแล้วตัดสต็อกวัตถุดิบทุกรายการแบบ Atomic Transaction และบล็อกทันทีหากของไม่พอ",
  },
  {
    term: "KDS & Portion Guide (จอคิวครัว & สเปกตักปรุง)",
    category: "Operations",
    color: "text-amber-400",
    formula: "Real-Time WebSocket Sync",
    desc: "จอรับออเดอร์ในครัวแบบเรียลไทม์ที่ซิงค์กับ POS และจอทีวีหน้าร้าน พร้อมปุ่มเปิดดูน้ำหนักชั่งตวงตามสูตรเพื่อป้องกันเชฟตักเกิน",
  },
];

export function BusinessGlossaryModal() {
  const { isGlossaryOpen, setGlossaryOpen } = useApp();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");

  if (!isGlossaryOpen) return null;

  const categories = ["All", "Costing", "Matrix", "Inventory", "Operations"];
  const filtered = GLOSSARY_TERMS.filter((item) => {
    const matchCat = cat === "All" || item.category === cat;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.term.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setGlossaryOpen(false)}
    >
      <div
        className="glass-panel w-full max-w-3xl max-h-[85vh] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-50">
                คู่มือคำศัพท์ธุรกิจอาหาร (Business Glossary)
              </h2>
              <p className="text-xs text-slate-400">
                หลักการ Menu Engineering & Food Cost Control ที่ใช้คำนวณในระบบนี้
              </p>
            </div>
          </div>
          <button
            onClick={() => setGlossaryOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-white/10 px-6 py-3 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาคำศัพท์ เช่น Food Cost, Yield, Star..."
              className="input-dark pl-9 py-2"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  cat === c
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-white/5 text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.term}
              className="rounded-xl bg-white/[0.03] border border-white/10 p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm font-bold ${item.color}`}>{item.term}</h3>
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                  {item.category}
                </span>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-2.5 py-1.5 text-[11px] font-mono text-emerald-300">
                {item.formula}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
