export function formatCurrency(value: number, decimals = 0): string {
  return `฿${value.toLocaleString("th-TH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString("th-TH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatStockQty(value: number): string {
  return value.toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatThaiTime(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")} น.`;
  } catch {
    return "--:--";
  }
}

export function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
    });
    const timePart = `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
    return `${datePart} • ${timePart} น.`;
  } catch {
    return iso;
  }
}

export function minutesAgo(iso: string): number {
  try {
    const diff = Date.now() - new Date(iso).getTime();
    return Math.max(0, Math.floor(diff / 60000));
  } catch {
    return 0;
  }
}

const MASS_MAP: Record<string, number> = {
  g: 1,
  kg: 1000,
  mg: 0.001,
  oz: 28.3495,
  lb: 453.592,
};

const VOL_MAP: Record<string, number> = {
  ml: 1,
  l: 1000,
  tsp: 5,
  tbsp: 15,
  cup: 240,
};

const COUNT_UNITS = new Set(["pcs", "pc", "piece", "pieces", "unit", "units", "egg", "ฟอง", "ชิ้น", "slice", "doz", "dozen"]);

export function getCompatibleUnitsClient(purchaseUnit: string): string[] {
  const u = purchaseUnit.trim().toLowerCase();
  if (u in MASS_MAP) return ["g", "kg"];
  if (u in VOL_MAP) return ["ml", "L", "tbsp", "tsp", "cup"];
  if (COUNT_UNITS.has(u)) return ["pcs"];
  return [purchaseUnit.trim() || "pcs"];
}

export function toBaseUnitClient(quantity: number, unit: string): number {
  const u = unit.trim().toLowerCase();
  if (u in MASS_MAP) return quantity * MASS_MAP[u];
  if (u in VOL_MAP) return quantity * VOL_MAP[u];
  if (u === "doz" || u === "dozen") return quantity * 12;
  return quantity;
}

export function calculateLineCostClient(
  costPerBaseUnit: number,
  quantityUsed: number,
  unitUsed: string,
  yieldPercent = 100
): number {
  const baseQty = toBaseUnitClient(quantityUsed, unitUsed);
  const effectiveYield = yieldPercent > 0 ? yieldPercent / 100 : 1;
  return (baseQty * costPerBaseUnit) / effectiveYield;
}

export function calculateRawStockRequiredClient(
  quantityUsed: number,
  unitUsed: string,
  stockUnit: string,
  yieldPercent = 100
): number {
  const effectiveYield = yieldPercent > 0 ? yieldPercent / 100 : 1;
  if (unitUsed.trim().toLowerCase() === stockUnit.trim().toLowerCase()) {
    return quantityUsed / effectiveYield;
  }
  const totalBase = toBaseUnitClient(quantityUsed, unitUsed);
  const basePerStock = toBaseUnitClient(1, stockUnit);
  const netInStockUnit = basePerStock > 0 ? totalBase / basePerStock : quantityUsed;
  return netInStockUnit / effectiveYield;
}

/**
 * Pure Web Audio API Kitchen Bell Chime (no external audio file required!)
 */
export function playKitchenChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66]; // A5 -> D6 pleasant restaurant bell
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.5);
    });
  } catch {
    // Browser autoplay policy may block until user interaction
  }
}
