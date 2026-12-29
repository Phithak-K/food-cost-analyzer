export type PaymentMethod = "CASH" | "QR_TRANSFER";

export interface PrintableReceiptItem {
  name: string;
  quantity: number;
  pricePerUnit: number;
  subtotal: number;
  note?: string;
}

export interface PrintableReceiptData {
  orderNumber: string;
  tableNumber: string;
  orderType: string;
  createdAt: string;
  items: PrintableReceiptItem[];
  totalAmount: number;
  paymentMethod?: PaymentMethod;
  cashReceived?: number;
  changeDue?: number;
}

export interface CashChangeResult {
  isSufficient: boolean;
  changeDue: number;
  shortfall: number;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function calculateCashChange(
  totalAmount: number,
  cashReceived: number
): CashChangeResult {
  const safeTotal = Number.isFinite(totalAmount) ? Math.max(0, totalAmount) : 0;
  const safeCash = Number.isFinite(cashReceived) ? Math.max(0, cashReceived) : 0;
  const diff = Number((safeCash - safeTotal).toFixed(2));
  if (diff >= 0) {
    return { isSufficient: true, changeDue: diff, shortfall: 0 };
  }
  return { isSufficient: false, changeDue: 0, shortfall: Math.abs(diff) };
}

function formatMoney(val: number): string {
  return `฿${val.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildThermalReceiptHtml(receipt: PrintableReceiptData): string {
  const created = new Date(receipt.createdAt);
  const formattedDate = Number.isNaN(created.getTime())
    ? escapeHtml(receipt.createdAt)
    : escapeHtml(
        created.toLocaleString("th-TH", {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      );

  const itemRows = receipt.items
    .map((it) => {
      const safeName = escapeHtml(it.name);
      const safeNote = it.note?.trim()
        ? `<div class="item-note">หมายเหตุ: ${escapeHtml(it.note.trim())}</div>`
        : "";
      return `
        <tr>
          <td class="col-qty">${it.quantity}x</td>
          <td class="col-name">${safeName}${safeNote}</td>
          <td class="col-price">${escapeHtml(formatMoney(it.subtotal))}</td>
        </tr>
      `;
    })
    .join("");

  const paymentLabel =
    receipt.paymentMethod === "CASH"
      ? "เงินสด (Cash)"
      : receipt.paymentMethod === "QR_TRANSFER"
      ? "โอน / QR PromptPay"
      : "ชำระแล้ว";

  const cashRows =
    receipt.paymentMethod === "CASH" && typeof receipt.cashReceived === "number"
      ? `
        <div class="sum-row"><span>รับเงินสด</span><span>${escapeHtml(
          formatMoney(receipt.cashReceived)
        )}</span></div>
        <div class="sum-row strong"><span>เงินทอน</span><span>${escapeHtml(
          formatMoney(receipt.changeDue ?? 0)
        )}</span></div>
      `
      : "";

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>Receipt #${escapeHtml(receipt.orderNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Prompt", "Segoe UI", Tahoma, sans-serif;
      width: 72mm;
      margin: 0 auto;
      padding: 6px 2px;
      color: #111;
      font-size: 12px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: 0.3px; }
    .muted { color: #555; font-size: 11px; }
    .divider { border-top: 1px dashed #333; margin: 8px 0; }
    .meta { font-size: 11px; }
    .meta-row { display: flex; justify-content: space-between; margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; margin: 4px 0; }
    td { vertical-align: top; padding: 3px 0; font-size: 11.5px; }
    .col-qty { width: 26px; font-weight: 700; }
    .col-name { padding-right: 6px; }
    .col-price { text-align: right; white-space: nowrap; font-weight: 600; }
    .item-note { font-size: 10px; color: #555; margin-top: 1px; }
    .sum-row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 12px; }
    .sum-row.total { font-size: 15px; font-weight: 800; margin-top: 6px; }
    .sum-row.strong { font-weight: 700; }
    .footer { margin-top: 12px; text-align: center; font-size: 11px; color: #444; }
  </style>
</head>
<body>
  <div class="center">
    <div class="brand">MenuEng Pro Restaurant</div>
    <div class="muted">ใบเสร็จรับเงินอย่างย่อ (Receipt)</div>
  </div>
  <div class="divider"></div>
  <div class="meta">
    <div class="meta-row"><span>เลขที่บิล:</span><strong>#${escapeHtml(
      receipt.orderNumber
    )}</strong></div>
    <div class="meta-row"><span>โต๊ะ / ประเภท:</span><span>${escapeHtml(
      receipt.tableNumber
    )}</span></div>
    <div class="meta-row"><span>วันที่ / เวลา:</span><span>${formattedDate}</span></div>
    <div class="meta-row"><span>ชำระโดย:</span><span>${escapeHtml(
      paymentLabel
    )}</span></div>
  </div>
  <div class="divider"></div>
  <table>
    <tbody>${itemRows}</tbody>
  </table>
  <div class="divider"></div>
  <div class="sum-row total">
    <span>ยอดชำระสุทธิ</span>
    <span>${escapeHtml(formatMoney(receipt.totalAmount))}</span>
  </div>
  ${cashRows}
  <div class="divider"></div>
  <div class="footer">
    ขอบคุณที่ใช้บริการครับ • Thank you!<br />
    Powered by MenuEng Pro v2
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`;
}

export function printThermalReceipt(receipt: PrintableReceiptData): boolean {
  if (typeof window === "undefined") return false;
  const popup = window.open("", "_blank", "width=360,height=640");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(buildThermalReceiptHtml(receipt));
  popup.document.close();
  return true;
}
