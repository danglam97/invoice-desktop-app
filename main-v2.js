const { app, BrowserWindow, Menu, dialog, ipcMain, clipboard } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { DataStore, migrateData, validData } = require('./services/data-store');
const { SecurityService } = require('./services/security-service');
const { writeRevenueExcel } = require('./services/revenue-export-service');

let mainWindow, pendingRestorePath, store, security;
let revenueReportModulePromise;
const auditId = () => `AUD${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
const localDateTime = (date = new Date()) => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const reportFileDate = (value) => { const [year, month, day] = String(value || '').split('-'); return `${day}-${month}-${year}`; };
async function prepareRevenueExport(options) {
  const context = await security.requirePermission('revenue.view');
  const data = await store.read();
  revenueReportModulePromise ||= import(pathToFileURL(path.join(__dirname, 'src', 'shared', 'revenue-report.mjs')).href);
  const { buildRevenueReport } = await revenueReportModulePromise;
  const report = buildRevenueReport(data.invoices, options || {});
  const generatedAt = new Date();
  return { context, report, metadata: { generatedAt, generatedAtDisplay: localDateTime(generatedAt), exportedBy: context.user.fullName || context.user.username } };
}
async function writeRevenuePdf(filePath, payload) {
  const reportWindow = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'preload-v2.js'), contextIsolation: true, nodeIntegration: false } });
  let readyListener, timeout;
  try {
    await reportWindow.loadFile(path.join(__dirname, 'src', 'revenue-report.html'));
    const ready = new Promise((resolve, reject) => {
      readyListener = (event) => { if (event.sender === reportWindow.webContents) resolve(); };
      ipcMain.on('revenue-report:ready', readyListener);
      timeout = setTimeout(() => reject(new Error('Không thể chuẩn bị nội dung báo cáo PDF.')), 10000);
    });
    reportWindow.webContents.send('revenue-report:payload', payload);
    await ready;
    const buffer = await reportWindow.webContents.printToPDF({ landscape: true, printBackground: true, pageSize: 'A4', preferCSSPageSize: true });
    await fs.writeFile(filePath, buffer);
  } finally {
    clearTimeout(timeout);
    if (readyListener) ipcMain.removeListener('revenue-report:ready', readyListener);
    if (!reportWindow.isDestroyed()) reportWindow.destroy();
  }
}
async function createInvoiceRenderWindow(payload, mode = 'print') {
  const captureMode = mode === 'capture';
  const renderWindow = new BrowserWindow({
    show: false,
    frame: !captureMode,
    width: captureMode ? 1000 : 800,
    height: 800,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload-v2.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  let readyListener, timeout;
  try {
    await renderWindow.loadFile(path.join(__dirname, 'src', 'print.html'), { query: { mode } });
    const ready = new Promise((resolve, reject) => {
      readyListener = (event, dimensions) => {
        if (event.sender === renderWindow.webContents) resolve(dimensions);
      };
      ipcMain.on('invoice-render:ready', readyListener);
      timeout = setTimeout(() => reject(new Error('Không thể chuẩn bị nội dung hóa đơn.')), 10000);
    });
    renderWindow.webContents.send('print:payload', payload);
    const dimensions = await ready;
    return { renderWindow, dimensions };
  } catch (error) {
    if (!renderWindow.isDestroyed()) renderWindow.destroy();
    throw error;
  } finally {
    clearTimeout(timeout);
    if (readyListener) ipcMain.removeListener('invoice-render:ready', readyListener);
  }
}
function validateInvoice(invoice) {
  if (!invoice || !/^HD\d+$/.test(String(invoice.id || ''))) throw new Error('Dữ liệu hóa đơn không hợp lệ.');
  const note = String(invoice.note || '').trim();
  const customerPhone = String(invoice.customerPhone || '').trim();
  if (!note) throw new Error('Vui lòng nhập tên khách hàng.');
  if (!Array.isArray(invoice.items) || !invoice.items.length) throw new Error('Hóa đơn phải có ít nhất một sản phẩm.');
  const items = invoice.items.map((item) => {
    const name = String(item.name || '').trim(), quantity = Number(item.quantity), price = Number(item.price);
    if (!name) throw new Error('Vui lòng nhập tên sản phẩm.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Số lượng phải lớn hơn 0.');
    if (!Number.isFinite(price) || price < 0) throw new Error('Đơn giá không hợp lệ.');
    return { id: String(item.id), name, quantity, price, total: quantity * price };
  });
  return { ...invoice, note, customerPhone, items, total: items.reduce((sum, item) => sum + item.total, 0) };
}
async function authenticatedData() { const context = await security.context(); if (!context.user) throw new Error('Vui lòng đăng nhập để tiếp tục.'); const data = await store.read(); const canReadInvoices = context.permissions.some((permission) => permission.startsWith('invoice.') || permission.startsWith('dashboard.') || permission.startsWith('revenue.')); return { version: data.version, demoInitialized: data.demoInitialized, settings: data.settings, invoices: canReadInvoices ? data.invoices : [], recoveryWarning: data.recoveryWarning }; }
async function mutate(permission, action, entityId, handler) { const context = await security.requirePermission(permission); const data = await store.update((state) => { const next = handler(state); next.auditLogs.push({ id: auditId(), userId: context.user.id, action, entityId, createdAt: new Date().toISOString() }); return next; }); return { version: data.version, demoInitialized: data.demoInitialized, settings: data.settings, invoices: data.invoices }; }

function authIpc() {
  ipcMain.handle('app:bootstrap', () => security.publicState());
  ipcMain.handle('auth:setup', (_, input) => security.setup(input));
  ipcMain.handle('auth:register', (_, input) => security.register(input));
  ipcMain.handle('auth:login', (_, input) => security.login(input));
  ipcMain.handle('auth:logout', () => security.logout());
  ipcMain.handle('auth:current', () => security.current());
  ipcMain.handle('auth:has-permission', (_, permission) => security.hasPermission(permission));
  ipcMain.handle('profile:update', (_, input) => security.updateProfile(input));
  ipcMain.handle('profile:change-password', (_, input) => security.changePassword(input));
}
function administrationIpc() {
  ipcMain.handle('user:list', () => security.users());
  ipcMain.handle('user:create', (_, input) => security.createUser(input));
  ipcMain.handle('user:update', (_, input) => security.updateUser(input));
  ipcMain.handle('user:delete', (_, id) => security.deleteUser(id));
  ipcMain.handle('user:toggle', (_, id) => security.toggleUser(id));
  ipcMain.handle('user:reset-password', (_, input) => security.resetPassword(input));
  ipcMain.handle('role:list', () => security.roles());
  ipcMain.handle('role:create', (_, input) => security.createRole(input));
  ipcMain.handle('role:update', (_, input) => security.updateRole(input));
  ipcMain.handle('role:delete', (_, id) => security.deleteRole(id));
  ipcMain.handle('permission:list', async () => { await security.requirePermission('role.view'); return security.permissions(); });
}
function businessIpc() {
  ipcMain.handle('data:get', () => authenticatedData());
  ipcMain.handle('invoice:get', async (_, id) => { await security.requirePermission('invoice.view'); const data = await store.read(); const persisted = data.invoices.find((item) => item.id === String(id || '')); if (!persisted) throw new Error('Không tìm thấy hóa đơn.'); return { invoice: validateInvoice(persisted), settings: data.settings }; });
  ipcMain.handle('invoice:save', async (_, input) => { const invoice = validateInvoice(input); return mutate('invoice.create', 'invoice.create', invoice.id, (data) => { if (data.invoices.some((item) => item.id === invoice.id)) throw new Error('Mã hóa đơn đã tồn tại.'); data.invoices.push(invoice); return data; }); });
  ipcMain.handle('invoice:update', async (_, input) => { const invoice = validateInvoice(input); return mutate('invoice.update', 'invoice.update', invoice.id, (data) => { const index = data.invoices.findIndex((item) => item.id === invoice.id); if (index < 0) throw new Error('Không tìm thấy hóa đơn.'); data.invoices[index] = invoice; return data; }); });
  ipcMain.handle('invoice:delete', (_, id) => mutate('invoice.delete', 'invoice.delete', id, (data) => { if (!data.invoices.some((item) => item.id === id)) throw new Error('Không tìm thấy hóa đơn.'); data.invoices = data.invoices.filter((item) => item.id !== id); return data; }));
  ipcMain.handle('demo:remove', () => mutate('settings.update', 'demo.remove', null, (data) => { data.invoices = data.invoices.filter((item) => !item.isDemo); data.demoInitialized = true; return data; }));
  ipcMain.handle('app:data-path', async () => { await security.requirePermission('settings.view'); return store.file('data.json'); });
  ipcMain.handle('settings:update-registration', (_, enabled) => mutate('settings.registration', 'settings.registration', null, (data) => { data.settings.allowRegistration = Boolean(enabled); return data; }));
  ipcMain.handle('settings:update-invoice-info', (_, input) => mutate('settings.update', 'settings.invoice_info', null, (data) => { const source = input || {}; data.settings.invoiceInfo = { businessName: String(source.businessName || '').trim(), subtitle: String(source.subtitle || '').trim(), address: String(source.address || '').trim(), phone1: String(source.phone1 || '').trim(), phone2: String(source.phone2 || '').trim(), bankAccount: String(source.bankAccount || '').trim(), bankName: String(source.bankName || '').trim(), accountHolder: String(source.accountHolder || '').trim() }; return data; }));
  ipcMain.handle('revenue:export-pdf', async (_, options) => {
    const { context, report, metadata } = await prepareRevenueExport(options);
    const result = await dialog.showSaveDialog(mainWindow, { title: 'Xuất báo cáo doanh thu PDF', defaultPath: `bao-cao-doanh-thu-${reportFileDate(report.options.from)}-den-${reportFileDate(report.options.to)}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    await writeRevenuePdf(result.filePath, { report, generatedAtDisplay: metadata.generatedAtDisplay, exportedBy: metadata.exportedBy });
    await store.addAudit('revenue.export_pdf', context.user.id);
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle('revenue:export-excel', async (_, options) => {
    const { context, report, metadata } = await prepareRevenueExport(options);
    const result = await dialog.showSaveDialog(mainWindow, { title: 'Xuất báo cáo doanh thu Excel', defaultPath: `bao-cao-doanh-thu-${reportFileDate(report.options.from)}-den-${reportFileDate(report.options.to)}.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    await writeRevenueExcel(result.filePath, report, metadata);
    await store.addAudit('revenue.export_excel', context.user.id);
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle('backup:export', async () => { const context = await security.requirePermission('backup.export'); const date = new Date().toISOString().slice(0, 10); const result = await dialog.showSaveDialog(mainWindow, { title: 'Xuất dữ liệu', defaultPath: `hoa-don-backup-${date}.json`, filters: [{ name: 'JSON', extensions: ['json'] }] }); if (result.canceled || !result.filePath) return { canceled: true }; const data = await store.read(); await fs.writeFile(result.filePath, JSON.stringify(migrateData(data), null, 2), 'utf8'); await store.addAudit('backup.export', context.user.id); return { canceled: false, filePath: result.filePath }; });
  ipcMain.handle('backup:select', async () => { await security.requirePermission('backup.restore'); const result = await dialog.showOpenDialog(mainWindow, { title: 'Chọn file khôi phục', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] }); if (result.canceled || !result.filePaths[0]) return { canceled: true }; const candidate = JSON.parse(await fs.readFile(result.filePaths[0], 'utf8')); if (!validData(candidate)) throw new Error('File JSON không đúng cấu trúc dữ liệu hóa đơn.'); const migrated = migrateData(candidate); pendingRestorePath = result.filePaths[0]; return { canceled: false, summary: { version: Number(candidate.version) || 1, invoices: migrated.invoices.length, users: migrated.users.length, roles: migrated.roles.length } }; });
  ipcMain.handle('backup:restore', async () => { const context = await security.requirePermission('backup.restore'); if (!pendingRestorePath) throw new Error('Vui lòng chọn lại file khôi phục.'); const candidate = JSON.parse(await fs.readFile(pendingRestorePath, 'utf8')); if (!validData(candidate)) throw new Error('File JSON không hợp lệ.'); await store.backupBeforeRestore(); const migrated = migrateData(candidate); migrated.auditLogs.push({ id: auditId(), userId: context.user.id, action: 'backup.restore', entityId: null, createdAt: new Date().toISOString() }); await store.atomicWrite(migrated); pendingRestorePath = null; await security.logout(); return { success: true, backupPath: store.file('data-backup-before-restore.json') }; });
  ipcMain.handle('invoice:print', async (_, input) => { await security.requirePermission('invoice.print'); const data = await store.read(); const requestedInvoice = input?.invoice || input; const persisted = data.invoices.find((item) => item.id === String(requestedInvoice?.id || '')); if (!persisted) throw new Error('Chỉ có thể in hóa đơn đã được lưu.'); const invoice = validateInvoice(input?.invoice || persisted); const settings = input?.invoice ? input.settings : data.settings; const { renderWindow } = await createInvoiceRenderWindow({ invoice, settings }); return new Promise((resolve) => renderWindow.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => { if (!renderWindow.isDestroyed()) renderWindow.close(); resolve({ success, error: failureReason || null }); })); });
  ipcMain.handle('invoice:copy-image', async (_, id) => {
    await security.requirePermission('invoice.print');
    const data = await store.read();
    const persisted = data.invoices.find((item) => item.id === String(id || ''));
    if (!persisted) throw new Error('Không tìm thấy hóa đơn.');
    const payload = { invoice: validateInvoice(persisted), settings: data.settings };
    const { renderWindow, dimensions } = await createInvoiceRenderWindow(payload, 'capture');
    try {
      const x = Math.max(0, Math.floor(Number(dimensions?.x) || 0));
      const y = Math.max(0, Math.floor(Number(dimensions?.y) || 0));
      const width = Math.max(1, Math.ceil(Number(dimensions?.width) || 0));
      const height = Math.max(1, Math.ceil(Number(dimensions?.height) || 0));
      renderWindow.setContentSize(x + width, y + height);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const image = await renderWindow.webContents.capturePage(
        { x, y, width, height },
        { stayHidden: true, stayAwake: true }
      );
      if (image.isEmpty()) throw new Error('Ảnh hóa đơn trống.');
      clipboard.writeImage(image);
      const imageSize = image.getSize();
      return { success: true, width: imageSize.width, height: imageSize.height };
    } finally {
      if (!renderWindow.isDestroyed()) renderWindow.destroy();
    }
  });
}
function createWindow() { mainWindow = new BrowserWindow({ width: 1400, height: 900, minWidth: 1000, minHeight: 650, center: true, backgroundColor: '#f5f7fb', show: false, webPreferences: { preload: path.join(__dirname, 'preload-v2.js'), contextIsolation: true, nodeIntegration: false } }); Menu.setApplicationMenu(null); mainWindow.loadFile(path.join(__dirname, 'src', 'index.html')); mainWindow.once('ready-to-show', () => mainWindow.show()); }
app.whenReady().then(async () => {
  const productionDefault = path.join(__dirname, 'data', 'default-data.json');
  const developmentSeed = path.join(__dirname, 'hoa-don-backup-2026-09-04.json');
  const initialDataPath = app.isPackaged
    ? productionDefault
    : await fs.access(developmentSeed).then(() => developmentSeed).catch(() => productionDefault);
  const runtimeDataPath = app.isPackaged
    ? app.getPath('userData')
    : path.join(app.getPath('userData'), 'development');
  store = new DataStore(runtimeDataPath, initialDataPath);
  security = new SecurityService(store);
  authIpc(); administrationIpc(); businessIpc(); createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
