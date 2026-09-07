import { escapeHtml, formatCurrency } from './utils.js';
import {
  buildRevenueReport,
  buildRevenueTimeline,
  defaultRevenueRange,
  displayDate,
  filterInvoicesByRange,
  validateRevenueRange,
} from '../shared/revenue-report.mjs';

export {
  buildRevenueReport,
  defaultRevenueRange,
  filterInvoicesByRange,
  validateRevenueRange,
};

export function readRevenueRange(container) {
  container.querySelectorAll('.invalid').forEach((field) => field.classList.remove('invalid'));
  const fromField = container.querySelector('#revenue-from'), toField = container.querySelector('#revenue-to');
  const options = { from: fromField.value, to: toField.value }, result = validateRevenueRange(options);
  if (!result.ok) {
    result.fields.forEach((field) => (field === 'from' ? fromField : toField).classList.add('invalid'));
    return result;
  }
  return { ...result, options };
}

export function buildRevenueSeries(invoices, options) {
  const timeline = buildRevenueTimeline(invoices, options);
  return {
    group: timeline.group,
    labels: timeline.rows.map((row) => row.label),
    titleLabels: timeline.rows.map((row) => row.title),
    values: timeline.rows.map((row) => row.revenue),
  };
}

function revenueChart(timeline) {
  const values = timeline.rows.map((row) => row.revenue);
  const max = Math.max(...values, 0);
  const minWidth = Math.max(620, values.length * 44);
  return `<div class="revenue-chart-scroll"><div class="chart revenue-chart" style="min-width:${minWidth}px">${timeline.rows.map((row) => `<div class="bar-wrap"><span class="bar-value">${formatCurrency(row.revenue)}</span><span class="tip"><b>${escapeHtml(row.title)}</b><em>${row.invoiceCount} hóa đơn</em><strong>${formatCurrency(row.revenue)}</strong></span><div class="bar" style="height:${max ? Math.max(3, row.revenue / max * 68) : 3}%"></div><small>${escapeHtml(row.label)}</small></div>`).join('')}</div></div>`;
}

export function renderRevenue(container, invoices, options) {
  const report = buildRevenueReport(invoices, options);
  const groupLabel = { day: 'NGÀY', month: 'THÁNG', year: 'NĂM' }[report.timeline.group];
  container.innerHTML = `<div class="card"><div class="filters revenue-range-filters"><div class="field"><label>TỪ NGÀY</label><input class="input" type="date" id="revenue-from" value="${escapeHtml(options.from)}"></div><div class="field"><label>ĐẾN NGÀY</label><input class="input" type="date" id="revenue-to" value="${escapeHtml(options.to)}"></div><div class="actions"><button class="btn btn-primary" id="apply-revenue">Xem doanh thu</button><button class="btn" id="reset-revenue">Đặt lại</button><button class="btn" id="export-revenue-pdf">Xuất PDF</button><button class="btn" id="export-revenue-excel">Xuất Excel</button></div></div></div><div class="revenue-period">Doanh thu từ <b>${displayDate(options.from)}</b> đến <b>${displayDate(options.to)}</b></div><div class="grid stat-grid dynamic"><div class="card stat-card"><div class="stat-label">Tổng doanh thu</div><div class="stat-value">${formatCurrency(report.totalRevenue)}</div></div><div class="card stat-card"><div class="stat-label">Số hóa đơn</div><div class="stat-value">${report.invoiceCount}</div></div><div class="card stat-card"><div class="stat-label">Giá trị hóa đơn trung bình</div><div class="stat-value">${formatCurrency(report.averageInvoice)}</div></div><div class="card stat-card"><div class="stat-label">Hóa đơn lớn nhất</div><div class="stat-value">${formatCurrency(report.largestInvoice)}</div></div></div><div class="card chart-card"><div class="section-title"><h2>DOANH THU THEO ${groupLabel}</h2></div>${revenueChart(report.timeline)}</div>`;
}
