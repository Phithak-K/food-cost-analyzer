import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildThermalReceiptHtml,
  calculateCashChange,
  escapeHtml,
} from "../receipt.ts";

describe("POS cash change calculator & XSS-safe 80mm receipt builder", () => {
  it("escapes HTML special characters to prevent XSS in printed receipts", () => {
    const raw = `<script>alert("xss")</script> & 'quoted'`;
    const escaped = escapeHtml(raw);
    assert.equal(
      escaped,
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;quoted&#39;"
    );
    assert.ok(!escaped.includes("<script>"));
  });

  it("calculates exact, surplus, and shortfall cash payments accurately", () => {
    assert.deepEqual(calculateCashChange(450, 450), {
      isSufficient: true,
      changeDue: 0,
      shortfall: 0,
    });
    assert.deepEqual(calculateCashChange(450.5, 500), {
      isSufficient: true,
      changeDue: 49.5,
      shortfall: 0,
    });
    assert.deepEqual(calculateCashChange(450, 300), {
      isSufficient: false,
      changeDue: 0,
      shortfall: 150,
    });
  });

  it("guards against NaN and negative values in cash calculation", () => {
    assert.deepEqual(calculateCashChange(200, Number.NaN), {
      isSufficient: false,
      changeDue: 0,
      shortfall: 200,
    });
    assert.deepEqual(calculateCashChange(-10, -5), {
      isSufficient: true,
      changeDue: 0,
      shortfall: 0,
    });
  });

  it("renders escaped 80mm thermal receipt HTML without exposing cost or profit", () => {
    const html = buildThermalReceiptHtml({
      orderNumber: "ORD-261229-A1B2C",
      tableNumber: "โต๊ะ 01 <b>VIP</b>",
      orderType: "ทานที่ร้าน (Dine-In)",
      createdAt: "2026-12-29T04:00:00Z",
      items: [
        {
          name: `Wagyu <img src=x onerror=alert(1)>`,
          quantity: 2,
          pricePerUnit: 890,
          subtotal: 1780,
          note: `<script>bad()</script> ไม่เผ็ด`,
        },
      ],
      totalAmount: 1780,
      paymentMethod: "CASH",
      cashReceived: 2000,
      changeDue: 220,
    });

    assert.ok(html.includes("size: 80mm auto"));
    assert.ok(html.includes("#ORD-261229-A1B2C"));
    assert.ok(html.includes("เงินสด (Cash)"));
    assert.ok(html.includes("฿2,000.00"));
    assert.ok(html.includes("฿220.00"));
    // Strictly XSS-escaped
    assert.ok(!html.includes("<img src=x"));
    assert.ok(!html.includes("<script>bad()"));
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
    assert.ok(html.includes("&lt;script&gt;bad()&lt;/script&gt;"));
    // Customer-safe: never exposes internal restaurant food cost or profit
    assert.ok(!html.includes("ต้นทุน"));
    assert.ok(!html.includes("กำไร"));
  });
});
