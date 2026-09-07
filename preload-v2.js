const { contextBridge, ipcRenderer } = require('electron');
const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('electronAPI', {
  bootstrap: invoke('app:bootstrap'), setupAdmin: invoke('auth:setup'), login: invoke('auth:login'), register: invoke('auth:register'), logout: invoke('auth:logout'), getCurrentUser: invoke('auth:current'), hasPermission: invoke('auth:has-permission'), updateProfile: invoke('profile:update'), changePassword: invoke('profile:change-password'),
  getData: invoke('data:get'), getInvoice: invoke('invoice:get'), saveInvoice: invoke('invoice:save'), updateInvoice: invoke('invoice:update'), deleteInvoice: invoke('invoice:delete'), removeDemo: invoke('demo:remove'), printInvoice: invoke('invoice:print'), copyInvoiceImage: invoke('invoice:copy-image'),
  exportRevenuePdf: invoke('revenue:export-pdf'), exportRevenueExcel: invoke('revenue:export-excel'),
  exportBackup: invoke('backup:export'), selectBackup: invoke('backup:select'), restoreBackup: invoke('backup:restore'), getDataPath: invoke('app:data-path'), updateRegistration: invoke('settings:update-registration'), updateInvoiceInfo: invoke('settings:update-invoice-info'),
  getUsers: invoke('user:list'), createUser: invoke('user:create'), updateUser: invoke('user:update'), deleteUser: invoke('user:delete'), toggleUserStatus: invoke('user:toggle'), resetUserPassword: invoke('user:reset-password'),
  getRoles: invoke('role:list'), createRole: invoke('role:create'), updateRole: invoke('role:update'), deleteRole: invoke('role:delete'), getPermissions: invoke('permission:list'),
  onPrintPayload: (callback) => ipcRenderer.once('print:payload', (_, payload) => callback(payload)),
  invoiceRenderReady: (dimensions) => ipcRenderer.send('invoice-render:ready', dimensions),
  onRevenueReportPayload: (callback) => ipcRenderer.once('revenue-report:payload', (_, payload) => callback(payload)),
  revenueReportReady: () => ipcRenderer.send('revenue-report:ready')
});
