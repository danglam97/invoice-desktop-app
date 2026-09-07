const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getData: () => ipcRenderer.invoke('data:get'),
  saveInvoice: (invoice) => ipcRenderer.invoke('invoice:save', invoice),
  updateInvoice: (invoice) => ipcRenderer.invoke('invoice:update', invoice),
  deleteInvoice: (id) => ipcRenderer.invoke('invoice:delete', id),
  initializeDemo: (invoices) => ipcRenderer.invoke('demo:initialize', invoices),
  removeDemo: () => ipcRenderer.invoke('demo:remove'),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  selectBackup: () => ipcRenderer.invoke('backup:select'),
  restoreBackup: () => ipcRenderer.invoke('backup:restore'),
  printInvoice: (invoice) => ipcRenderer.invoke('invoice:print', invoice),
  getDataPath: () => ipcRenderer.invoke('app:data-path'),
  onPrintPayload: (callback) => ipcRenderer.once('print:payload', (_, invoice) => callback(invoice))
});
