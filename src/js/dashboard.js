import { formatCurrency, formatDate, escapeHtml, sum } from "./utils.js";
const inRange = (d, start, end) => {
  const t = new Date(d).getTime();
  return t >= start.getTime() && t <= end.getTime();
};
export function periodStats(invoices, now = new Date()) {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    dayEnd = new Date(dayStart);
  dayEnd.setHours(23, 59, 59, 999);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1),
    quarterStart = new Date(
      now.getFullYear(),
      Math.floor(now.getMonth() / 3) * 3,
      1,
    ),
    yearStart = new Date(now.getFullYear(), 0, 1);
  const val = (start) =>
    sum(
      invoices.filter((x) => inRange(x.createdAt, start, dayEnd)),
      (x) => x.total,
    );
  return {
    today: val(dayStart),
    month: val(monthStart),
    quarter: val(quarterStart),
    year: val(yearStart),
  };
}
export function monthlyData(invoices, year) {
  return Array.from({ length: 12 }, (_, month) =>
    sum(
      invoices.filter((x) => {
        const d = new Date(x.createdAt);
        return d.getFullYear() === year && d.getMonth() === month;
      }),
      (x) => x.total,
    ),
  );
}
export function chart(values, labels = values.map((_, i) => `T${i + 1}`)) {
  const max = Math.max(...values, 0);
  if (!max) return '<div class="chart empty">Chưa có dữ liệu doanh thu</div>';
  return `<div class="chart">${values.map((v, i) => `<div class="bar-wrap"><span class="tip">${formatCurrency(v)}</span><div class="bar" style="height:${Math.max(2, (v / max) * 88)}%"></div><small>${labels[i]}</small></div>`).join("")}</div>`;
}
function recentTable(invoices) {
  const rows = [...invoices]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 7);
  if (!rows.length)
    return '<div class="empty-state">Chưa có hóa đơn nào.</div>';
  return `<div class="table-scroll"><table><thead><tr><th>STT</th><th>Mã hóa đơn</th><th>Ngày</th><th>Số sản phẩm</th><th>Tổng tiền</th><th>Thao tác</th></tr></thead><tbody>${rows.map((x, i) => `<tr><td>${i + 1}</td><td class="highlight">${escapeHtml(x.id)}</td><td>${formatDate(x.createdAt)}</td><td>${x.items.length}</td><td class="money">${formatCurrency(x.total)}</td><td><button class="btn btn-sm" data-view="${escapeHtml(x.id)}">Xem</button></td></tr>`).join("")}</tbody></table></div>`;
}
export function renderDashboard(container, invoices) {
  const stats = periodStats(invoices),
    months = monthlyData(invoices, new Date().getFullYear());
  container.innerHTML = `<div class="grid stat-grid">${[
    ["Hôm nay", stats.today, "◷"],
    ["Tháng này", stats.month, "▣"],
    ["Quý này", stats.quarter, "◫"],
    ["Năm nay", stats.year, "↗"],
  ]
    .map(
      (x) =>
        `<div class="card stat-card"><div class="stat-label">Doanh thu ${x[0].toLowerCase()}</div><div class="stat-value">${formatCurrency(x[1])}</div><span class="stat-icon">${x[2]}</span></div>`,
    )
    .join(
      "",
    )}</div><div class="grid split"><div class="card"><div class="section-title"><h2>BIỂU ĐỒ DOANH THU ${new Date().getFullYear()}</h2></div>${chart(months)}</div><div class="card"><div class="section-title"><h2>Tóm tắt</h2></div><div class="setting-row"><span>Tổng hóa đơn</span><b>${invoices.length}</b></div><div class="setting-row"><span>Tổng doanh thu</span><b>${formatCurrency(sum(invoices, (x) => x.total))}</b></div><div class="setting-row"><span>Trung bình</span><b>${formatCurrency(invoices.length ? sum(invoices, (x) => x.total) / invoices.length : 0)}</b></div></div></div><div class="card" style="margin-top:18px"><div class="section-title"><h2>Hóa đơn gần đây</h2><button class="btn btn-sm" data-go="history">Xem tất cả</button></div>${recentTable(invoices)}</div>`;
}
