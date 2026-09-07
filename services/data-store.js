const fs = require('node:fs/promises');
const path = require('node:path');
const { DEFAULT_ROLE_DEFINITIONS } = require('../src/shared/permissions');

function now() { return new Date().toISOString(); }

function invoiceInfo(input = {}) {
  return {
    businessName: String(input.businessName || ''),
    subtitle: String(input.subtitle || ''),
    address: String(input.address || ''),
    phone1: String(input.phone1 || ''),
    phone2: String(input.phone2 || ''),
    bankAccount: String(input.bankAccount || ''),
    bankName: String(input.bankName || ''),
    accountHolder: String(input.accountHolder || '')
  };
}

function defaultRoles(existing = []) {
  const timestamp = now();
  const byName = new Map((existing || []).map((role) => [role.name, role]));
  return DEFAULT_ROLE_DEFINITIONS.map((role) => ({
    ...role, createdAt: byName.get(role.name)?.createdAt || timestamp,
    updatedAt: byName.get(role.name)?.updatedAt || timestamp,
    ...byName.get(role.name),
    ...(role.name === 'super_admin' ? { id: 'ROLE_SUPER_ADMIN', name: 'super_admin', label: 'Super Admin', permissions: [], isSystem: true } : {})
  })).concat((existing || []).filter((role) => !DEFAULT_ROLE_DEFINITIONS.some((item) => item.name === role.name)));
}

function migrateData(input) {
  if (!input || !Array.isArray(input.invoices)) throw new Error('Cấu trúc dữ liệu không hợp lệ.');
  const migrated = {
    version: 2,
    demoInitialized: Boolean(input.demoInitialized),
    settings: {
      allowRegistration: input.settings?.allowRegistration !== false,
      invoiceInfo: invoiceInfo(input.settings?.invoiceInfo)
    },
    users: Array.isArray(input.users) ? input.users : [],
    roles: defaultRoles(Array.isArray(input.roles) ? input.roles : []),
    invoices: input.invoices,
    auditLogs: Array.isArray(input.auditLogs) ? input.auditLogs : []
  };
  return migrated;
}

function validData(data) {
  if (!data || Number(data.version) < 1 || !Array.isArray(data.invoices)) return false;
  if (Number(data.version) < 2) return true;
  if (!Array.isArray(data.users) || !Array.isArray(data.roles) || !data.settings || typeof data.settings.allowRegistration !== 'boolean') return false;
  return data.users.every((user) => typeof user.passwordHash === 'string' && user.passwordHash.startsWith('$2') && !Object.hasOwn(user, 'password'));
}

class DataStore {
  constructor(userDataPath, defaultDataPath = null) { this.userDataPath = userDataPath; this.defaultDataPath = defaultDataPath; }
  file(name) { return path.join(this.userDataPath, name); }
  async initialData() {
    if (!this.defaultDataPath) return migrateData({ version: 2, demoInitialized: true, settings: { allowRegistration: false }, users: [], roles: [], invoices: [], auditLogs: [] });
    const source = JSON.parse(await fs.readFile(this.defaultDataPath, 'utf8'));
    if (!validData(source)) throw new Error('Dữ liệu mặc định production không hợp lệ.');
    return migrateData(source);
  }
  async atomicWrite(data) {
    const target = this.file('data.json');
    const temporary = this.file('data.tmp.json');
    const previous = this.file('data.previous.json');
    const clean = migrateData(data);
    await fs.mkdir(this.userDataPath, { recursive: true });
    await fs.writeFile(temporary, JSON.stringify(clean, null, 2), 'utf8');
    await fs.rm(previous, { force: true }).catch(() => {});
    try { await fs.rename(target, previous); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    try {
      await fs.rename(temporary, target);
      await fs.rm(previous, { force: true });
    } catch (error) {
      await fs.rename(previous, target).catch(() => {});
      throw error;
    }
    return clean;
  }
  async read() {
    try {
      const raw = JSON.parse(await fs.readFile(this.file('data.json'), 'utf8'));
      if (!validData(raw)) throw new Error('Cấu trúc dữ liệu không hợp lệ.');
      const migrated = migrateData(raw);
      if (Number(raw.version) !== 2 || !raw.roles || !raw.users || !raw.settings) await this.atomicWrite(migrated);
      return migrated;
    } catch (error) {
      if (error.code === 'ENOENT') return this.atomicWrite(await this.initialData());
      try {
        const backup = JSON.parse(await fs.readFile(this.file('data-backup-before-restore.json'), 'utf8'));
        const migrated = migrateData(backup);
        await this.atomicWrite(migrated);
        return { ...migrated, recoveryWarning: 'Dữ liệu lỗi đã được khôi phục từ backup gần nhất.' };
      } catch (_) {
        await fs.rename(this.file('data.json'), this.file(`data-corrupt-${Date.now()}.json`)).catch(() => {});
        const fresh = await this.atomicWrite(await this.initialData());
        return { ...fresh, recoveryWarning: `Dữ liệu cũ bị lỗi (${error.message}); đã tạo dữ liệu an toàn mới.` };
      }
    }
  }
  async update(mutator) {
    const data = await this.read();
    const next = await mutator(data);
    return this.atomicWrite(next);
  }
  async addAudit(action, userId = null, entityId = null) {
    return this.update((data) => {
      data.auditLogs.push({ id: `AUD${Date.now()}${Math.random().toString(36).slice(2, 6)}`, userId, action, entityId, createdAt: now() });
      if (data.auditLogs.length > 3000) data.auditLogs = data.auditLogs.slice(-3000);
      return data;
    });
  }
  async backupBeforeRestore() {
    await fs.copyFile(this.file('data.json'), this.file('data-backup-before-restore.json')).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  }
}

module.exports = { DataStore, migrateData, validData, defaultRoles };
