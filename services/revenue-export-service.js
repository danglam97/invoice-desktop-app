const ExcelJS = require('exceljs');

const MONEY_FORMAT = '#,##0 "đ"';
const DATE_FORMAT = 'dd/mm/yyyy';
const COLORS = { navy: '1F4E78', blue: 'D9EAF7', light: 'F3F6F9', white: 'FFFFFF', border: 'D9E1E8', ink: '1F2937' };
const excelLocalDate = (value) => { const date = new Date(value); return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); };

function styleTitle(sheet, range) {
  sheet.mergeCells(range);
  const cell = sheet.getCell(range.split(':')[0]);
  cell.font = { name: 'Arial', size: 16, bold: true, color: { argb: COLORS.navy } };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
}

function styleSection(cell) {
  cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: COLORS.navy } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.blue } };
}

function styleHeader(row) {
  row.height = 25;
  row.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: COLORS.border } } };
  });
}

function styleBody(sheet, startRow, endRow, moneyColumns = [], dateColumns = [], centerColumns = []) {
  if (endRow < startRow) return;
  for (let rowNumber = startRow; rowNumber <= endRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    row.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: COLORS.ink } };
      cell.alignment = { vertical: 'top', wrapText: true };
      cell.border = { bottom: { style: 'hair', color: { argb: COLORS.border } } };
    });
    moneyColumns.forEach((column) => {
      row.getCell(column).numFmt = MONEY_FORMAT;
      row.getCell(column).alignment = { vertical: 'top', horizontal: 'right' };
    });
    dateColumns.forEach((column) => {
      row.getCell(column).numFmt = DATE_FORMAT;
      row.getCell(column).alignment = { vertical: 'top', horizontal: 'center' };
    });
    centerColumns.forEach((column) => {
      row.getCell(column).alignment = { vertical: 'top', horizontal: 'center' };
    });
  }
}

function addTableSheet(workbook, name, columns, rows, options = {}) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
  sheet.columns = columns;
  styleHeader(sheet.getRow(1));
  rows.forEach((row) => sheet.addRow(columns.map((column) => row[column.key])));
  styleBody(sheet, 2, sheet.rowCount, options.moneyColumns, options.dateColumns, options.centerColumns);
  sheet.autoFilter = { from: 'A1', to: `${sheet.getColumn(columns.length).letter}1` };
  return sheet;
}

function createRevenueWorkbook(report, metadata) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = metadata.exportedBy || 'Quản Lý Hóa Đơn';
  workbook.created = metadata.generatedAt;
  workbook.modified = metadata.generatedAt;

  const summary = workbook.addWorksheet('Tổng hợp', { views: [{ showGridLines: false }] });
  summary.columns = [{ width: 30 }, { width: 22 }, { width: 4 }];
  summary.getCell('A1').value = 'BÁO CÁO DOANH THU';
  styleTitle(summary, 'A1:B1');
  summary.getCell('A3').value = 'Từ ngày';
  summary.getCell('B3').value = report.fromDisplay;
  summary.getCell('A4').value = 'Đến ngày';
  summary.getCell('B4').value = report.toDisplay;
  summary.getCell('A5').value = 'Ngày xuất';
  summary.getCell('B5').value = metadata.generatedAtDisplay;
  if (metadata.exportedBy) {
    summary.getCell('A6').value = 'Người xuất báo cáo';
    summary.getCell('B6').value = metadata.exportedBy;
  }
  summary.getCell('A8').value = 'TỔNG HỢP';
  styleSection(summary.getCell('A8'));
  summary.getCell('A9').value = 'Tổng doanh thu';
  summary.getCell('B9').value = report.totalRevenue;
  summary.getCell('A10').value = 'Số hóa đơn';
  summary.getCell('B10').value = report.invoiceCount;
  summary.getCell('A11').value = 'Giá trị hóa đơn trung bình';
  summary.getCell('B11').value = report.averageInvoice;
  summary.getCell('A12').value = 'Hóa đơn lớn nhất';
  summary.getCell('B12').value = report.largestInvoice;
  summary.getCell('A13').value = 'Hóa đơn nhỏ nhất';
  summary.getCell('B13').value = report.smallestInvoice;
  ['B9', 'B11', 'B12', 'B13'].forEach((address) => {
    summary.getCell(address).numFmt = MONEY_FORMAT;
    summary.getCell(address).alignment = { horizontal: 'right' };
  });
  summary.getCell('B10').numFmt = '#,##0';
  summary.getCell('A15').value = 'DOANH THU THEO THỜI GIAN';
  styleSection(summary.getCell('A15'));
  summary.addRow(['Thời gian', 'Số hóa đơn', 'Doanh thu']);
  styleHeader(summary.getRow(16));
  report.timeline.rows.forEach((row) => summary.addRow([row.label, row.invoiceCount, row.revenue]));
  styleBody(summary, 17, summary.rowCount, [3], [], [2]);
  summary.getColumn(3).width = 22;
  summary.autoFilter = { from: 'A16', to: 'C16' };
  summary.views = [{ state: 'frozen', ySplit: 16, showGridLines: false }];

  addTableSheet(workbook, 'Hóa đơn', [
    { header: 'STT', key: 'index', width: 8 },
    { header: 'Mã hóa đơn', key: 'id', width: 16 },
    { header: 'Ngày tạo', key: 'createdAt', width: 14 },
    { header: 'Khách hàng', key: 'customer', width: 32 },
    { header: 'Số dòng sản phẩm', key: 'productLineCount', width: 18 },
    { header: 'Tổng số lượng', key: 'totalQuantity', width: 16 },
    { header: 'Tổng tiền', key: 'total', width: 20 },
  ], report.invoiceRows.map((row) => ({ ...row, createdAt: excelLocalDate(row.createdAt) })), { moneyColumns: [7], dateColumns: [3], centerColumns: [1, 2, 4, 5, 6] });

  addTableSheet(workbook, 'Chi tiết sản phẩm', [
    { header: 'STT', key: 'index', width: 8 },
    { header: 'Mã hóa đơn', key: 'invoiceId', width: 16 },
    { header: 'Ngày', key: 'createdAt', width: 14 },
    { header: 'Khách hàng', key: 'customer', width: 32 },
    { header: 'Tên sản phẩm', key: 'productName', width: 38 },
    { header: 'Số lượng', key: 'quantity', width: 12 },
    { header: 'Đơn giá', key: 'price', width: 18 },
    { header: 'Thành tiền', key: 'total', width: 20 },
  ], report.productRows.map((row) => ({ ...row, createdAt: excelLocalDate(row.createdAt) })), { moneyColumns: [7, 8], dateColumns: [3], centerColumns: [1, 2, 6] });

  addTableSheet(workbook, 'Tổng hợp sản phẩm', [
    { header: 'STT', key: 'index', width: 8 },
    { header: 'Tên sản phẩm', key: 'productName', width: 40 },
    { header: 'Tổng số lượng', key: 'totalQuantity', width: 18 },
    { header: 'Số hóa đơn có sản phẩm', key: 'invoiceCount', width: 24 },
    { header: 'Tổng doanh thu', key: 'totalRevenue', width: 22 },
  ], report.productSummary, { moneyColumns: [5], centerColumns: [1, 3, 4] });

  return workbook;
}

async function writeRevenueExcel(filePath, report, metadata) {
  const workbook = createRevenueWorkbook(report, metadata);
  await workbook.xlsx.writeFile(filePath);
}

module.exports = { createRevenueWorkbook, writeRevenueExcel };
