const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const money = (value) => `${new Intl.NumberFormat('vi-VN').format(Number(value) || 0)} đ`;
const date = (value) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value));

window.electronAPI.onRevenueReportPayload(async ({ report, generatedAtDisplay, exportedBy }) => {
  const rows = report.invoices.map((invoice, invoiceIndex) => {
    const customer = invoice.customerName || invoice.note || '';
    const products = (invoice.items || []).map((item, itemIndex) => `<tr><td class="center">${itemIndex ? '' : invoiceIndex + 1}</td><td>${itemIndex ? '' : escapeHtml(invoice.id)}</td><td class="center">${itemIndex ? '' : date(invoice.createdAt)}</td><td>${itemIndex ? '' : escapeHtml(customer)}</td><td>${escapeHtml(item.name)}</td><td class="center">${Number(item.quantity) || 0}</td><td class="money">${money(item.price)}</td><td class="money">${money(item.total)}</td></tr>`).join('');
    return `<tbody class="invoice-group">${products}<tr class="invoice-total"><td colspan="7">Tổng hóa đơn: ${escapeHtml(invoice.id)}</td><td class="money">${money(invoice.total)}</td></tr></tbody>`;
  }).join('');
  const details = rows || '<tbody><tr><td colspan="8" class="center">Không có dữ liệu trong khoảng thời gian đã chọn.</td></tr></tbody>';
  document.querySelector('#report').innerHTML = `<article class="report"><h1>BÁO CÁO DOANH THU</h1><div class="meta"><div><b>Từ ngày:</b> ${report.fromDisplay}</div><div><b>Đến ngày:</b> ${report.toDisplay}</div><div><b>Ngày xuất báo cáo:</b> ${generatedAtDisplay}</div>${exportedBy ? `<div><b>Người xuất báo cáo:</b> ${escapeHtml(exportedBy)}</div>` : ''}</div><div class="section-title">TỔNG HỢP</div><div class="summary"><div><span>Tổng doanh thu</span><b>${money(report.totalRevenue)}</b></div><div><span>Tổng số hóa đơn</span><b>${report.invoiceCount}</b></div><div><span>Giá trị trung bình</span><b>${money(report.averageInvoice)}</b></div><div><span>Hóa đơn lớn nhất</span><b>${money(report.largestInvoice)}</b></div><div><span>Hóa đơn nhỏ nhất</span><b>${money(report.smallestInvoice)}</b></div></div><div class="section-title">CHI TIẾT HÓA ĐƠN</div><table><thead><tr><th>STT</th><th>Mã hóa đơn</th><th>Ngày</th><th>Khách hàng</th><th>Tên sản phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>${details}</table><div class="final-total">TỔNG DOANH THU: ${money(report.totalRevenue)}</div><div class="signature"><b>Người lập báo cáo</b><div class="signature-space"></div><div>____________________</div></div></article>`;
  await document.fonts.ready;
  window.electronAPI.revenueReportReady();
});
