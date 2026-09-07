import { can } from './permissions.js';
import { escapeHtml, formatDate } from './utils.js';

export function renderUsers(container, users) {
  container.innerHTML = `<div class="card"><div class="section-title"><h2>${users.length} người dùng</h2>${can('user.create') ? '<button class="btn btn-primary" id="create-user">＋ Thêm người dùng</button>' : ''}</div><div class="table-scroll"><table><thead><tr><th>STT</th><th>Họ tên</th><th>Username</th><th>Vai trò</th><th>Trạng thái</th><th>Lần đăng nhập cuối</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>${users.map((user, index) => `<tr><td>${index + 1}</td><td class="highlight">${escapeHtml(user.fullName)}</td><td>${escapeHtml(user.username)}</td><td>${escapeHtml(user.role?.label || '—')}</td><td><span class="status ${user.isActive ? 'active' : 'locked'}">${user.isActive ? 'Hoạt động' : 'Đã khóa'}</span></td><td>${user.lastLoginAt ? formatDate(user.lastLoginAt, true) : 'Chưa đăng nhập'}</td><td>${formatDate(user.createdAt)}</td><td><div class="actions">${can('user.update') ? `<button class="btn btn-sm" data-user-edit="${user.id}">Sửa</button>` : ''}${can(user.isActive ? 'user.lock' : 'user.unlock') ? `<button class="btn btn-sm" data-user-toggle="${user.id}">${user.isActive ? 'Khóa' : 'Mở khóa'}</button>` : ''}${can('user.reset_password') ? `<button class="btn btn-sm" data-user-reset="${user.id}">Reset MK</button>` : ''}${can('user.delete') ? `<button class="btn btn-danger btn-sm" data-user-delete="${user.id}">Xóa</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div></div>`;
}
export function userForm(user, roles, allowRole = true) { return `<div class="form-stack"><div class="field"><label>HỌ VÀ TÊN</label><input class="input" id="user-fullname" value="${escapeHtml(user?.fullName || '')}"></div>${user ? '' : '<div class="field"><label>USERNAME</label><input class="input" id="user-username"></div><div class="field"><label>MẬT KHẨU (TỐI THIỂU 8 KÝ TỰ)</label><input class="input" type="password" id="user-password"></div>'}${allowRole ? `<div class="field"><label>VAI TRÒ</label><select id="user-role">${roles.map((role) => `<option value="${role.id}" ${user?.roleId === role.id ? 'selected' : ''}>${escapeHtml(role.label)}</option>`).join('')}</select></div>` : ''}</div>`; }
export function readUserForm(root, user = null, allowRole = true) {
  root.querySelectorAll('.invalid').forEach((field) => field.classList.remove('invalid'));
  const fullNameField = root.querySelector('#user-fullname'), usernameField = root.querySelector('#user-username'), passwordField = root.querySelector('#user-password'), roleField = root.querySelector('#user-role');
  const fullName = fullNameField.value.trim(), username = usernameField?.value.trim() || '', password = passwordField?.value || '', roleId = roleField?.value || '';
  if (!fullName) fullNameField.classList.add('invalid');
  if (!user && !username) usernameField.classList.add('invalid');
  if (!user && (!password || password.length < 8)) passwordField.classList.add('invalid');
  if (allowRole && !roleId) roleField.classList.add('invalid');
  if (!fullName) return { ok: false, message: 'Vui lòng nhập họ và tên.' };
  if (!user && !username) return { ok: false, message: 'Vui lòng nhập tên đăng nhập.' };
  if (!user && !password) return { ok: false, message: 'Vui lòng nhập mật khẩu.' };
  if (!user && password.length < 8) return { ok: false, message: 'Mật khẩu phải có ít nhất 8 ký tự.' };
  if (allowRole && !roleId) return { ok: false, message: 'Vui lòng chọn vai trò.' };
  return { ok: true, input: { id: user?.id, fullName, roleId: roleId || undefined, ...(!user ? { username, password } : {}) } };
}
