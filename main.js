const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

let mainWindow;
let pendingRestorePath = null;
const defaultData = { version: 1, invoices: [], demoInitialized: false };

function dataPath() { return path.join(app.getPath('userData'), 'data.json'); }
function tempPath() { return path.join(app.getPath('userData'), 'data.tmp.json'); }
function restoreBackupPath() { return path.join(app.getPath('userData'), 'data-backup-before-restore.json'); }

function validData(data) {
  return Boolean(data && Number(data.version) >= 1 && Array.isArray(data.invoices));
}

async function atomicWrite(data) {
  const target = dataPath();
  const previous = path.join(app.getPath('userData'), 'data.previous.json');
  const cleanData = { version: Number(data.version) || 1, invoices: data.invoices || [], demoInitialized: Boolean(data.demoInitialized) };
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(tempPath(), JSON.stringify(cleanData, null, 2), 'utf8');
  try { await fs.rm(previous, { force: true }); } catch (_) {}
  try { await fs.rename(target, previous); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  try {
    await fs.rename(tempPath(), target);
    await fs.rm(previous, { force: true });
  } catch (error) {
    try { await fs.rename(previous, target); } catch (_) {}
    throw error;
  }
}

async function readData() {
  try {
    const data = JSON.parse(await fs.readFile(dataPath(), 'utf8'));
    if (!validData(data)) throw new Error('Cấu trúc dữ liệu không hợp lệ.');
    return { ...defaultData, ...data };
  } catch (error) {
    if (error.code === 'ENOENT') {
      await atomicWrite(defaultData);
      return { ...defaultData };
    }
    try {
      const backup = JSON.parse(await fs.readFile(restoreBackupPath(), 'utf8'));
      if (!validData(backup)) throw new Error('Backup không hợp lệ.');
      await atomicWrite(backup);
      return { ...defaultData, ...backup, recoveryWarning: 'data.json bị lỗi; ứng dụng đã tự khôi phục từ bản backup gần nhất.' };
    } catch (_) {
      const recovered = { ...defaultData, demoInitialized: true };
      try {
        await fs.rename(dataPath(), path.join(app.getPath('userData'), `data-corrupt-${Date.now()}.json`));
      } catch (_) {}
      await atomicWrite(recovered);
      return { ...recovered, recoveryWarning: `Dữ liệu cũ bị lỗi (${error.message}); ứng dụng đã tạo file dữ liệu an toàn mới.` };
    }
  }
}

async function updateData(mutator) {
  const data = await readData();
  const next = await mutator(data);
  await atomicWrite(next);
  return next;
}

function registerIpc() {
  ipcMain.handle('data:get', async () => readData());
  ipcMain.handle('invoice:save', async (_, invoice) => updateData((data) => {
    if (data.invoices.some((item) => item.id === invoice.id)) throw new Error('Mã hóa đơn đã tồn tại.');
    data.invoices.push(invoice); return data;
  }));
  ipcMain.handle('invoice:update', async (_, invoice) => updateData((data) => {
    const index = data.invoices.findIndex((item) => item.id === invoice.id);
    if (index < 0) throw new Error('Không tìm thấy hóa đơn.');
    data.invoices[index] = invoice; return data;
  }));
  ipcMain.handle('invoice:delete', async (_, id) => updateData((data) => {
    data.invoices = data.invoices.filter((item) => item.id !== id); return data;
  }));
  ipcMain.handle('demo:remove', async () => updateData((data) => {
    data.invoices = data.invoices.filter((item) => !item.isDemo);
    data.demoInitialized = true; return data;
  }));
  ipcMain.handle('demo:initialize', async (_, invoices) => updateData((data) => {
    if (!data.demoInitialized && data.invoices.length === 0) {
      data.invoices = invoices; data.demoInitialized = true;
    }
    return data;
  }));
  ipcMain.handle('app:data-path', () => dataPath());
  ipcMain.handle('backup:export', async () => {
    const date = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Xuất dữ liệu', defaultPath: `hoa-don-backup-${date}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const data = await readData();
    await fs.writeFile(result.filePath, JSON.stringify(data, null, 2), 'utf8');
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle('backup:select', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn file khôi phục', properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    const candidate = JSON.parse(await fs.readFile(result.filePaths[0], 'utf8'));
    if (!validData(candidate)) throw new Error('File JSON không đúng cấu trúc dữ liệu hóa đơn.');
    pendingRestorePath = result.filePaths[0];
    return { canceled: false, summary: { invoices: candidate.invoices.length } };
  });
  ipcMain.handle('backup:restore', async () => {
    if (!pendingRestorePath) throw new Error('Vui lòng chọn lại file khôi phục.');
    const candidate = JSON.parse(await fs.readFile(pendingRestorePath, 'utf8'));
    if (!validData(candidate)) throw new Error('File JSON không hợp lệ.');
    try { await fs.copyFile(dataPath(), restoreBackupPath()); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await atomicWrite({ ...defaultData, ...candidate });
    pendingRestorePath = null;
    return { success: true, backupPath: restoreBackupPath() };
  });
  ipcMain.handle('invoice:print', async (_, invoice) => {
    const printWindow = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
    await printWindow.loadFile(path.join(__dirname, 'src', 'print.html'));
    printWindow.webContents.send('print:payload', invoice);
    await new Promise((resolve) => setTimeout(resolve, 250));
    return new Promise((resolve) => printWindow.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
      printWindow.close(); resolve({ success, error: failureReason || null });
    }));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 650, center: true,
    backgroundColor: '#f5f7fb', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

app.whenReady().then(() => { registerIpc(); createWindow(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
