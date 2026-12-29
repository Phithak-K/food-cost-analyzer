import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateLineCostClient,
  calculateRawStockRequiredClient,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatStockQty,
  getCompatibleUnitsClient,
  toBaseUnitClient,
} from "../formatters.ts";

describe("formatters & client-side BOM/Yield unit math", () => {
  it("formats currency, percentages, numbers, and 3-decimal stock quantities", () => {
    assert.equal(formatCurrency(1250), "฿1,250");
    assert.equal(formatCurrency(1250.5, 2), "฿1,250.50");
    assert.equal(formatNumber(4200), "4,200");
    assert.equal(formatPercent(28.456, 1), "28.5%");
    assert.equal(formatStockQty(0.089), "0.089");
    assert.equal(formatStockQty(3), "3");
  });

  it("converts mass, volume, and dozen units accurately to base units", () => {
    assert.equal(toBaseUnitClient(1.5, "kg"), 1500);
    assert.equal(toBaseUnitClient(250, "g"), 250);
    assert.equal(toBaseUnitClient(2, "L"), 2000);
    assert.equal(toBaseUnitClient(3, "tbsp"), 45);
    assert.equal(toBaseUnitClient(2, "tsp"), 10);
    assert.equal(toBaseUnitClient(1, "cup"), 240);
    assert.equal(toBaseUnitClient(2, "doz"), 24);
  });

  it("returns strictly compatible recipe units per purchase unit dimension", () => {
    assert.deepEqual(getCompatibleUnitsClient("kg"), ["g", "kg"]);
    assert.deepEqual(getCompatibleUnitsClient("L"), [
      "ml",
      "L",
      "tbsp",
      "tsp",
      "cup",
    ]);
    assert.deepEqual(getCompatibleUnitsClient("pcs"), ["pcs"]);
    assert.deepEqual(getCompatibleUnitsClient("pack"), ["pack"]);
  });

  it("calculates recipe line cost accounting for Yield %", () => {
    // 180g salmon @ 0.65/g with 92% yield -> 117 / 0.92 = 127.1739...
    const cost = calculateLineCostClient(0.65, 180, "g", 92);
    assert.ok(Math.abs(cost - 127.1739) < 0.001);

    // Zero/invalid yield falls back safely to 100%
    assert.equal(calculateLineCostClient(0.5, 100, "g", 0), 50);
  });

  it("calculates raw purchase stock required (AP = EP / yield) across units", () => {
    // 80g Foie Gras at 90% yield -> 0.08 / 0.90 = 0.08888... kg
    const rawKg = calculateRawStockRequiredClient(80, "g", "kg", 90);
    assert.ok(Math.abs(rawKg - 0.088888) < 0.0001);

    // Same unit with 75% yield -> 1.5 / 0.75 = 2.0
    assert.equal(calculateRawStockRequiredClient(1.5, "kg", "kg", 75), 2);
  });
});
