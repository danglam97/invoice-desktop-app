const bcrypt = require('bcryptjs');
const { ALL, GROUPS } = require('../src/shared/permissions');

const normalizeUsername = (value) => String(value || '').trim().toLowerCase();
const sanitizeUser = (user, role) => user ? ({ id: user.id, username: user.username, fullName: user.fullName, roleId: user.roleId, role: role ? { id: role.id, name: role.name, label: role.label } : null, isActive: user.isActive, createdAt: user.createdAt, updatedAt: user.updatedAt, lastLoginAt: user.lastLoginAt || null }) : null;
const nextId = (items, prefix) => `${prefix}${String(items.reduce((max, item) => Math.max(max, Number(String(item.id).replace(/\D/g, '')) || 0), 0) + 1).padStart(6, '0')}`;
const requirePassword = (password, messages = {}) => {
  const value = String(password || '');
  if (!value) throw new Error(messages.empty || 'Vui lòng nhập mật khẩu.');
  if (value.length < 8) throw new Error(messages.short || 'Mật khẩu phải có ít nhất 8 ký tự.');
};

class SecurityService {
  constructor(store) { this.store = store; this.currentSession = null; }
  async context() {
    if (!this.currentSession) return { user: null, role: null, permissions: [] };
    const data = await this.store.read();
    const user = data.users.find((item) => item.id === this.currentSession.userId);
    const role = user && data.roles.find((item) => item.id === user.roleId);
    if (!user || !role || !user.isActive) { this.currentSession = null; return { user: null, role: null, permissions: [] }; }
    return { user, role, permissions: role.name === 'super_admin' ? ALL : role.permissions.filter((item) => ALL.includes(item)) };
  }
  async publicState() {
    const data = await this.store.read();
    const context = await this.context();
    return { needsSetup: data.users.length === 0, allowRegistration: data.settings.allowRegistration, session: context.user ? this.sessionPayload(context) : null, recoveryWarning: data.recoveryWarning };
  }
  sessionPayload(context) { return { user: sanitizeUser(context.user, context.role), permissions: context.permissions, loginAt: this.currentSession?.loginAt || null }; }
  async current() { const context = await this.context(); return context.user ? this.sessionPayload(context) : null; }
  async hasPermission(permission) { const context = await this.context(); return context.permissions.includes(permission); }
  async requirePermission(permission) {
    const context = await this.context();
    if (!context.user) throw new Error('Phiên đăng nhập đã hết hạn.');
    if (!context.permissions.includes(permission)) throw new Error('Bạn không có quyền thực hiện chức năng này.');
    return context;
  }
  async setup(input) {
    const username = normalizeUsername(input.username), fullName = String(input.fullName || '').trim();
    if (!fullName) throw new Error('Vui lòng nhập họ và tên.');
    if (!username) throw new Error('Vui lòng nhập tên đăng nhập.');
    requirePassword(input.password);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const data = await this.store.update((state) => {
      if (state.users.length) throw new Error('Hệ thống đã có tài khoản quản trị.');
      const timestamp = new Date().toISOString();
      state.users.push({ id: 'USR000001', username, fullName, passwordHash, roleId: 'ROLE_SUPER_ADMIN', isActive: true, createdAt: timestamp, updatedAt: timestamp, lastLoginAt: timestamp });
      return state;
    });
    const user = data.users[0]; this.currentSession = { userId: user.id, roleId: user.roleId, loginAt: new Date().toISOString() };
    await this.store.addAudit('auth.setup', user.id, user.id);
    return this.current();
  }
  async register(input) {
    const username = normalizeUsername(input.username), fullName = String(input.fullName || '').trim();
    if (!fullName) throw new Error('Vui lòng nhập họ và tên.');
    if (!username) throw new Error('Vui lòng nhập tên đăng nhập.');
    requirePassword(input.password);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await this.store.update((data) => {
      if (!data.settings.allowRegistration) throw new Error('Chức năng đăng ký đang bị tắt.');
      if (!data.users.length) throw new Error('Vui lòng thiết lập Super Admin trước.');
      if (data.users.some((item) => item.username === username)) throw new Error('Tên đăng nhập đã tồn tại.');
      const timestamp = new Date().toISOString();
      data.users.push({ id: nextId(data.users, 'USR'), username, fullName, passwordHash, roleId: 'ROLE_USER', isActive: true, createdAt: timestamp, updatedAt: timestamp, lastLoginAt: null });
      return data;
    });
    return sanitizeUser(created.users.find((item) => item.username === username), created.roles.find((item) => item.id === 'ROLE_USER'));
  }
  async login(input) {
    const username = normalizeUsername(input.username);
    if (!username) throw new Error('Vui lòng nhập tên đăng nhập.');
    if (!String(input.password || '')) throw new Error('Vui lòng nhập mật khẩu.');
    const data = await this.store.read();
    const user = data.users.find((item) => item.username === username);
    if (!user || !(await bcrypt.compare(String(input.password || ''), user.passwordHash))) throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.');
    if (!user.isActive) throw new Error('Tài khoản của bạn đã bị khóa.');
    const timestamp = new Date().toISOString();
    await this.store.update((state) => { const target = state.users.find((item) => item.id === user.id); target.lastLoginAt = timestamp; return state; });
    this.currentSession = { userId: user.id, roleId: user.roleId, loginAt: timestamp };
    await this.store.addAudit('auth.login', user.id, user.id);
    return this.current();
  }
  async logout() {
    const userId = this.currentSession?.userId || null;
    this.currentSession = null;
    if (userId) await this.store.addAudit('auth.logout', userId, userId);
    return true;
  }
  async changePassword(input) {
    const context = await this.requirePermission('profile.change_password');
    if (!String(input.currentPassword || '')) throw new Error('Vui lòng nhập mật khẩu hiện tại.');
    requirePassword(input.newPassword, { empty: 'Vui lòng nhập mật khẩu mới.', short: 'Mật khẩu mới phải có ít nhất 8 ký tự.' });
    if (!(await bcrypt.compare(String(input.currentPassword || ''), context.user.passwordHash))) throw new Error('Mật khẩu hiện tại không chính xác.');
    const passwordHash = await bcrypt.hash(input.newPassword, 12);
    await this.store.update((data) => { const user = data.users.find((item) => item.id === context.user.id); user.passwordHash = passwordHash; user.updatedAt = new Date().toISOString(); return data; });
    await this.store.addAudit('profile.change_password', context.user.id, context.user.id);
    return true;
  }
  async updateProfile(input) {
    const context = await this.requirePermission('profile.update');
    const fullName = String(input.fullName || '').trim(); if (!fullName) throw new Error('Vui lòng nhập họ và tên.');
    await this.store.update((data) => { const user = data.users.find((item) => item.id === context.user.id); user.fullName = fullName; user.updatedAt = new Date().toISOString(); return data; });
    return this.current();
  }
  async users() { await this.requirePermission('user.view'); const data = await this.store.read(); return data.users.map((user) => sanitizeUser(user, data.roles.find((role) => role.id === user.roleId))); }
  async createUser(input) {
    const context = await this.requirePermission('user.create');
    const username = normalizeUsername(input.username), fullName = String(input.fullName || '').trim();
    if (!fullName) throw new Error('Vui lòng nhập họ và tên.');
    if (!username) throw new Error('Vui lòng nhập tên đăng nhập.');
    requirePassword(input.password);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const result = await this.store.update((data) => { if (data.users.some((item) => item.username === username)) throw new Error('Tên đăng nhập đã tồn tại.'); const requestedRole = context.permissions.includes('role.assign_user') ? input.roleId : 'ROLE_USER'; const role = data.roles.find((item) => item.id === requestedRole); if (!role) throw new Error('Vui lòng chọn vai trò.'); if (role.name === 'super_admin' && context.role.name !== 'super_admin') throw new Error('Chỉ Super Admin mới có thể gán vai trò Super Admin.'); const timestamp = new Date().toISOString(); data.users.push({ id: nextId(data.users, 'USR'), username, fullName, passwordHash, roleId: role.id, isActive: true, createdAt: timestamp, updatedAt: timestamp, lastLoginAt: null }); return data; });
    const user = result.users.find((item) => item.username === username); await this.store.addAudit('user.create', context.user.id, user.id); return sanitizeUser(user, result.roles.find((role) => role.id === user.roleId));
  }
  async updateUser(input) {
    const context = await this.requirePermission('user.update');
    const result = await this.store.update((data) => { const user = data.users.find((item) => item.id === input.id); if (!user) throw new Error('Không tìm thấy người dùng.'); const fullName = String(input.fullName || '').trim(); if (!fullName) throw new Error('Vui lòng nhập họ và tên.'); user.fullName = fullName; if (input.roleId && input.roleId !== user.roleId) { if (!context.permissions.includes('role.assign_user')) throw new Error('Bạn không có quyền gán vai trò.'); const requestedRole = data.roles.find((role) => role.id === input.roleId); if (!requestedRole) throw new Error('Vui lòng chọn vai trò.'); if (requestedRole.name === 'super_admin' && context.role.name !== 'super_admin') throw new Error('Chỉ Super Admin mới có thể gán vai trò Super Admin.'); if (user.roleId === 'ROLE_SUPER_ADMIN' && input.roleId !== 'ROLE_SUPER_ADMIN' && data.users.filter((item) => item.roleId === 'ROLE_SUPER_ADMIN' && item.isActive).length <= 1) throw new Error('Hệ thống phải còn ít nhất một Super Admin hoạt động.'); user.roleId = input.roleId; } user.updatedAt = new Date().toISOString(); return data; });
    await this.store.addAudit('user.update', context.user.id, input.id); const user = result.users.find((item) => item.id === input.id); return sanitizeUser(user, result.roles.find((role) => role.id === user.roleId));
  }
  async toggleUser(id) {
    const before = await this.store.read(); const target = before.users.find((item) => item.id === id); if (!target) throw new Error('Không tìm thấy người dùng.');
    const permission = target.isActive ? 'user.lock' : 'user.unlock'; const context = await this.requirePermission(permission);
    if (target.id === context.user.id) throw new Error('Bạn không thể tự khóa tài khoản của mình.');
    const role = before.roles.find((item) => item.id === target.roleId); if (role?.name === 'super_admin' && target.isActive && before.users.filter((item) => item.roleId === role.id && item.isActive).length <= 1) throw new Error('Không thể khóa Super Admin hoạt động cuối cùng.');
    await this.store.update((data) => { const user = data.users.find((item) => item.id === id); user.isActive = !user.isActive; user.updatedAt = new Date().toISOString(); return data; });
    await this.store.addAudit(target.isActive ? 'user.lock' : 'user.unlock', context.user.id, id); return true;
  }
  async resetPassword(input) { const context = await this.requirePermission('user.reset_password'); requirePassword(input.password, { empty: 'Vui lòng nhập mật khẩu mới.', short: 'Mật khẩu mới phải có ít nhất 8 ký tự.' }); const hash = await bcrypt.hash(input.password, 12); await this.store.update((data) => { const user = data.users.find((item) => item.id === input.id); if (!user) throw new Error('Không tìm thấy người dùng.'); user.passwordHash = hash; user.updatedAt = new Date().toISOString(); return data; }); await this.store.addAudit('user.reset_password', context.user.id, input.id); return true; }
  async deleteUser(id) {
    const context = await this.requirePermission('user.delete'); if (id === context.user.id) throw new Error('Bạn không thể tự xóa chính mình.');
    await this.store.update((data) => { const user = data.users.find((item) => item.id === id); if (!user) throw new Error('Không tìm thấy người dùng.'); const role = data.roles.find((item) => item.id === user.roleId); if (role?.name === 'super_admin') throw new Error('Không thể xóa tài khoản Super Admin.'); data.users = data.users.filter((item) => item.id !== id); return data; });
    await this.store.addAudit('user.delete', context.user.id, id); return true;
  }
  async roles() { await this.requirePermission('role.view'); const data = await this.store.read(); return data.roles.map((role) => ({ ...role, userCount: data.users.filter((user) => user.roleId === role.id).length })); }
  async createRole(input) {
    const context = await this.requirePermission('role.create'); if (!context.permissions.includes('role.manage_permissions')) throw new Error('Bạn không có quyền quản lý permission.');
    const label = String(input.label || '').trim(); if (!label) throw new Error('Vui lòng nhập tên vai trò.');
    const result = await this.store.update((data) => { if (data.roles.some((role) => role.label.trim().toLowerCase() === label.toLowerCase())) throw new Error('Vai trò đã tồn tại.'); const name = `custom_${Date.now()}`; const timestamp = new Date().toISOString(); data.roles.push({ id: nextId(data.roles, 'ROLE'), name, label, description: String(input.description || '').trim(), permissions: [...new Set(input.permissions || [])].filter((item) => ALL.includes(item)), isSystem: false, createdAt: timestamp, updatedAt: timestamp }); return data; });
    const role = result.roles.at(-1); await this.store.addAudit('role.create', context.user.id, role.id); return role;
  }
  async updateRole(input) {
    const context = await this.requirePermission('role.update'); if (!context.permissions.includes('role.manage_permissions')) throw new Error('Bạn không có quyền quản lý permission.');
    const result = await this.store.update((data) => { const role = data.roles.find((item) => item.id === input.id); if (!role) throw new Error('Không tìm thấy vai trò.'); if (role.name === 'super_admin') throw new Error('Không thể sửa quyền của Super Admin.'); const label = String(input.label || '').trim(); if (!label) throw new Error('Vui lòng nhập tên vai trò.'); if (data.roles.some((item) => item.id !== role.id && item.label.trim().toLowerCase() === label.toLowerCase())) throw new Error('Vai trò đã tồn tại.'); role.label = label; role.description = String(input.description || '').trim(); role.permissions = [...new Set(input.permissions || [])].filter((item) => ALL.includes(item)); role.updatedAt = new Date().toISOString(); return data; });
    await this.store.addAudit('role.update', context.user.id, input.id); return result.roles.find((item) => item.id === input.id);
  }
  async deleteRole(id) { const context = await this.requirePermission('role.delete'); await this.store.update((data) => { const role = data.roles.find((item) => item.id === id); if (!role) throw new Error('Không tìm thấy vai trò.'); if (role.name === 'super_admin' || role.isSystem) throw new Error('Không thể xóa vai trò hệ thống.'); if (data.users.some((user) => user.roleId === id)) throw new Error('Vai trò đang được sử dụng và không thể xóa.'); data.roles = data.roles.filter((item) => item.id !== id); return data; }); await this.store.addAudit('role.delete', context.user.id, id); return true; }
  permissions() { return { groups: GROUPS, all: ALL }; }
}

module.exports = { SecurityService, sanitizeUser, normalizeUsername };
