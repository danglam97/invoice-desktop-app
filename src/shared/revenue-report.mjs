const DAY_MS = 24 * 60 * 60 * 1000;

function inputDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(value, endOfDay = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
  const date = new Date(year, month, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

export function displayDate(value) {
  const date = parseLocalDate(value);
  return date ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}` : '';
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function monthKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function amount(value) {
  return Number(value) || 0;
}

function itemAmount(item) {
  const total = Number(item.total);
  return Number.isFinite(total) ? total : amount(item.quantity) * amount(item.price);
}

export function defaultRevenueRange(now = new Date()) {
  return {
    from: inputDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: inputDate(now),
  };
}

export function validateRevenueRange(options = {}) {
  const start = parseLocalDate(options.from), end = parseLocalDate(options.to, true);
  const fields = [];
  if (!start) fields.push('from');
  if (!end) fields.push('to');
  if (fields.length) return { ok: false, message: !start ? 'Vui lòng chọn từ ngày.' : 'Vui lòng chọn đến ngày.', fields };
  if (start.getTime() > end.getTime()) return { ok: false, message: 'Từ ngày không được lớn hơn đến ngày.', fields: ['from', 'to'] };
  return { ok: true, start, end };
}

export function filterInvoicesByRange(invoices, options) {
  const result = validateRevenueRange(options);
  if (!result.ok) return [];
  return invoices.filter((invoice) => {
    const time = new Date(invoice.createdAt).getTime();
    return Number.isFinite(time) && time >= result.start.getTime() && time <= result.end.getTime();
  });
}

export function buildRevenueTimeline(invoices, options) {
  const result = validateRevenueRange(options);
  if (!result.ok) return { group: 'day', rows: [] };
  const { start, end } = result;
  const inclusiveDays = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / DAY_MS) + 1;
  const twelveMonthsLater = new Date(start.getFullYear(), start.getMonth() + 12, start.getDate(), 23, 59, 59, 999);
  const points = [];
  let group;

  if (inclusiveDays <= 31) {
    group = 'day';
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const date = new Date(cursor);
      points.push({ key: dayKey(date), label: `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`, title: `Ngày ${displayDate(inputDate(date))}` });
    }
  } else if (end <= twelveMonthsLater) {
    group = 'month';
    for (let cursor = new Date(start.getFullYear(), start.getMonth(), 1); cursor <= end; cursor.setMonth(cursor.getMonth() + 1)) {
      const date = new Date(cursor), label = `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
      points.push({ key: monthKey(date), label, title: `Tháng ${label}` });
    }
  } else {
    group = 'year';
    for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) points.push({ key: year, label: String(year), title: `Năm ${year}` });
  }

  const keyOf = (invoice) => {
    const date = new Date(invoice.createdAt);
    if (group === 'day') return dayKey(date);
    if (group === 'month') return monthKey(date);
    return date.getFullYear();
  };
  return {
    group,
    rows: points.map((point) => {
      const matches = invoices.filter((invoice) => keyOf(invoice) === point.key);
      return { label: point.label, title: point.title, invoiceCount: matches.length, revenue: matches.reduce((total, invoice) => total + amount(invoice.total), 0) };
    }),
  };
}

export function buildRevenueReport(invoices, options) {
  const validation = validateRevenueRange(options);
  if (!validation.ok) {
    const error = new Error(validation.message);
    error.fields = validation.fields;
    throw error;
  }
  const filtered = filterInvoicesByRange(invoices, options);
  const totalRevenue = filtered.reduce((total, invoice) => total + amount(invoice.total), 0);
  const invoiceCount = filtered.length;
  const invoiceRows = filtered.map((invoice, index) => ({
    index: index + 1,
    id: String(invoice.id || ''),
    createdAt: invoice.createdAt,
    customer: String(invoice.customerName || invoice.note || '').trim(),
    productLineCount: Array.isArray(invoice.items) ? invoice.items.length : 0,
    totalQuantity: (invoice.items || []).reduce((total, item) => total + amount(item.quantity), 0),
    total: amount(invoice.total),
  }));
  const productRows = filtered.flatMap((invoice) => (invoice.items || []).map((item) => ({
    invoiceId: String(invoice.id || ''),
    createdAt: invoice.createdAt,
    customer: String(invoice.customerName || invoice.note || '').trim(),
    productName: String(item.name || '').trim(),
    quantity: amount(item.quantity),
    price: amount(item.price),
    total: itemAmount(item),
  }))).map((row, index) => ({ index: index + 1, ...row }));
  const productGroups = new Map();
  productRows.forEach((row) => {
    const key = row.productName.toLocaleLowerCase('vi-VN');
    const current = productGroups.get(key) || { productName: row.productName, totalQuantity: 0, invoiceIds: new Set(), totalRevenue: 0 };
    current.totalQuantity += row.quantity;
    current.invoiceIds.add(row.invoiceId);
    current.totalRevenue += row.total;
    productGroups.set(key, current);
  });
  const productSummary = [...productGroups.values()].map((row, index) => ({
    index: index + 1,
    productName: row.productName,
    totalQuantity: row.totalQuantity,
    invoiceCount: row.invoiceIds.size,
    totalRevenue: row.totalRevenue,
  }));
  return {
    options: { from: options.from, to: options.to },
    fromDisplay: displayDate(options.from),
    toDisplay: displayDate(options.to),
    invoices: filtered,
    invoiceRows,
    productRows,
    productSummary,
    totalRevenue,
    invoiceCount,
    averageInvoice: invoiceCount ? totalRevenue / invoiceCount : 0,
    largestInvoice: invoiceCount ? Math.max(...filtered.map((invoice) => amount(invoice.total))) : 0,
    smallestInvoice: invoiceCount ? Math.min(...filtered.map((invoice) => amount(invoice.total))) : 0,
    timeline: buildRevenueTimeline(filtered, options),
  };
}
