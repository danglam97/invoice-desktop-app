import { escapeHtml, formatCurrency, formatInvoiceDate } from "./utils.js";

const icons = {
  location: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12Zm0-9a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.1 3.5 4.4 4.8c-.8.4-1.2 1.3-.9 2.2 2 6.3 7.1 11.4 13.4 13.4.9.3 1.8-.1 2.2-.9l1.3-2.7c.4-.8.1-1.8-.7-2.3l-3-1.7c-.7-.4-1.6-.3-2.2.3l-1.2 1.2a14.2 14.2 0 0 1-3.7-3.7l1.2-1.2c.6-.6.7-1.5.3-2.2l-1.7-3c-.5-.8-1.5-1.1-2.3-.7Z"/></svg>',
  card: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3V5Zm2 3h14V7H5v1Zm0 4v5h14v-5H5Z"/></svg>',
  bank: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 10 5v2H2V8l10-5ZM4 12h3v6H4v-6Zm6 0h4v6h-4v-6Zm7 0h3v6h-3v-6ZM2 20h20v2H2v-2Z"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-9 9c.7-4.3 4.3-7 9-7s8.3 2.7 9 7H3Z"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2h14v20l-3-2-4 2-4-2-3 2V2Zm3 5v2h8V7H8Zm0 4v2h8v-2H8Zm0 4v2h5v-2H8Z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h2v2h8V2h2v2h3v18H3V4h3V2Zm13 8H5v10h14V10ZM5 8h14V6H5v2Z"/></svg>',
};

function icon(name) {
  return `<span class="invoice-icon">${icons[name]}</span>`;
}

function infoLine(iconName, label, value) {
  const text = String(value || "").trim();
  return text
    ? `<div class="invoice-store-line">${icon(iconName)}<span><b>${label}:</b> ${escapeHtml(text)}</span></div>`
    : "";
}

export function buildInvoiceTemplate(invoice, settings = {}) {
  const source = settings.invoiceInfo || {};
  const info = Object.fromEntries(
    [
      "businessName",
      "subtitle",
      "address",
      "phone1",
      "phone2",
      "bankAccount",
      "bankName",
      "accountHolder",
    ].map((key) => [key, String(source[key] || "").trim()]),
  );
  const phones = [info.phone1, info.phone2]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(" - ");
  const hasStoreInfo = [
    info.businessName,
    info.subtitle,
    info.address,
    phones,
    info.bankAccount,
    info.bankName,
    info.accountHolder,
  ].some((value) => String(value || "").trim());
  const customerName = String(invoice.customerName || invoice.note || "").trim() || "-";
  const customerPhone = String(invoice.customerPhone || invoice.phone || "").trim() || "-";

  return `<article class="invoice-document">
    ${hasStoreInfo ? `<header class="invoice-header${info.subtitle ? "" : " invoice-header-single"}">
      <div class="invoice-brand">
        <div class="invoice-brand-heading">
          <span class="invoice-brand-mark" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M16 20h32l-3 32H19l-3-32Z"/><path d="M23 22c0-9 18-9 18 0" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="27" cy="35" r="2.5"/><circle cx="39" cy="35" r="2.5"/><path d="M27 43c3 3 7 3 10 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></span>
          ${info.businessName ? `<div><h1>${escapeHtml(info.businessName)}</h1><span class="invoice-brand-rule"></span></div>` : ""}
        </div>
        <div class="invoice-store-info">
          ${infoLine("location", "ĐC", info.address)}
          ${infoLine("phone", "ĐT", phones)}
          ${infoLine("card", "STK", info.bankAccount)}
          ${infoLine("bank", "Ngân hàng", info.bankName)}
          ${infoLine("user", "CTK", info.accountHolder)}
        </div>
      </div>
      ${info.subtitle ? `<div class="invoice-slogan"><span class="invoice-spark">✦</span><div>“${escapeHtml(info.subtitle)}”</div><span class="invoice-slogan-rule"></span></div>` : ""}
    </header>` : ""}
    <section class="invoice-title-block">
      <div class="invoice-title-ornament"><span></span><i>◆</i><span></span></div>
      <h2 class="invoice-title">HÓA ĐƠN BÁN HÀNG</h2>
      <p>Cảm ơn quý khách đã tin tưởng và ủng hộ!</p>
    </section>
    <div class="invoice-meta">
      <div class="invoice-meta-column">
        <div class="invoice-meta-item">${icon("receipt")}<span><small>Mã hóa đơn</small><b>${escapeHtml(invoice.id)}</b></span></div>
        <div class="invoice-meta-item">${icon("calendar")}<span><small>Ngày</small><b>${formatInvoiceDate(invoice.createdAt)}</b></span></div>
      </div>
      <div class="invoice-meta-column">
        <div class="invoice-meta-item">${icon("user")}<span><small>Khách hàng</small><b>${escapeHtml(customerName)}</b></span></div>
        <div class="invoice-meta-item">${icon("phone")}<span><small>Số điện thoại</small><b>${escapeHtml(customerPhone)}</b></span></div>
      </div>
    </div>
    <table class="invoice-table">
      <thead><tr><th>STT</th><th>Tên sản phẩm</th><th class="right">SL</th><th class="right">Đơn giá</th><th class="right">Thành tiền</th></tr></thead>
      <tbody>${invoice.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(item.name)}</td><td class="right">${item.quantity}</td><td class="right">${formatCurrency(item.price)}</td><td class="right">${formatCurrency(item.total)}</td></tr>`).join("")}</tbody>
    </table>
    <section class="invoice-summary">
      <div class="invoice-note"><b>Ghi chú:</b><p>• Quý khách vui lòng kiểm tra kỹ hàng hóa trước khi thanh toán.</p>${info.phone1 ? `<p>• Mọi thắc mắc xin liên hệ: ${escapeHtml(info.phone1)}</p>` : ""}</div>
      <div class="invoice-total-section"><span class="invoice-total-label">TỔNG CỘNG</span><strong class="invoice-total-value">${formatCurrency(invoice.total)}</strong></div>
    </section>
    <footer class="invoice-footer">
      <div class="invoice-footer-heading"><span></span><strong>Cảm ơn quý khách!</strong><span></span></div>
      <p>RẤT HÂN HẠNH ĐƯỢC PHỤC VỤ QUÝ KHÁCH</p>
    </footer>
  </article>`;
}
