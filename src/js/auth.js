import { escapeHtml } from './utils.js';

const passwordField = (id, label) => `<div class="field"><label>${label}</label><div class="password-wrap"><input class="input" id="${id}" type="password" autocomplete="new-password"><button type="button" class="password-toggle" data-toggle-password="${id}">Hiện</button></div></div>`;
export function renderAuth(root, mode, options = {}) {
  const setup = mode === 'setup', register = mode === 'register';
  root.innerHTML = `<div class="auth-screen"><div class="auth-card"><img class="auth-logo store-logo" src="./assets/thanh-hang.png" alt="Tổng kho đồ chơi Thanh Hằng"><h1>${setup ? 'THIẾT LẬP SUPER ADMIN' : register ? 'ĐĂNG KÝ TÀI KHOẢN' : 'QUẢN LÝ HÓA ĐƠN'}</h1><p>${setup ? 'Tạo Super Admin đầu tiên để bắt đầu' : register ? 'Tạo tài khoản nhân viên mới' : 'Đăng nhập để tiếp tục'}</p><form id="auth-form">${setup || register ? '<div class="field"><label>HỌ VÀ TÊN</label><input class="input" id="auth-fullname" autocomplete="name"></div>' : ''}<div class="field"><label>TÊN ĐĂNG NHẬP</label><input class="input" id="auth-username" autocomplete="username"></div>${passwordField('auth-password', 'MẬT KHẨU')}${setup || register ? passwordField('auth-confirm', 'NHẬP LẠI MẬT KHẨU') : '<label class="remember"><input type="checkbox" id="remember-username"> Ghi nhớ tên đăng nhập</label>'}<button class="btn btn-primary auth-submit" type="submit">${setup ? 'Tạo Super Admin' : register ? 'Đăng ký' : 'Đăng nhập'}</button></form>${!setup ? `<div class="auth-links">${register ? '<button class="link-btn" data-auth-mode="login">Quay lại đăng nhập</button>' : options.allowRegistration ? '<button class="link-btn" data-auth-mode="register">Đăng ký tài khoản</button>' : ''}</div>` : ''}<div class="auth-offline">● Hoạt động hoàn toàn offline</div></div></div>`;
  if (mode === 'login') root.querySelector('#auth-username').value = localStorage.getItem('rememberedUsername') || '';
}
export function readAuthForm(root, mode) {
  root.querySelectorAll('.invalid').forEach((field) => field.classList.remove('invalid'));
  const usernameField = root.querySelector('#auth-username'), passwordField = root.querySelector('#auth-password');
  const username = usernameField.value.trim(), password = passwordField.value;
  if (mode === 'login') {
    if (!username) usernameField.classList.add('invalid');
    if (!password) passwordField.classList.add('invalid');
    if (!username) return { ok: false, message: 'Vui lòng nhập tên đăng nhập.' };
    if (!password) return { ok: false, message: 'Vui lòng nhập mật khẩu.' };
    return { ok: true, data: { username, password }, remember: root.querySelector('#remember-username').checked };
  }
  const fullNameField = root.querySelector('#auth-fullname'), confirmField = root.querySelector('#auth-confirm');
  const fullName = fullNameField.value.trim(), confirm = confirmField.value;
  if (!fullName) fullNameField.classList.add('invalid');
  if (!username) usernameField.classList.add('invalid');
  if (!password || password.length < 8) passwordField.classList.add('invalid');
  if (!confirm || password !== confirm) confirmField.classList.add('invalid');
  if (!fullName) return { ok: false, message: 'Vui lòng nhập họ và tên.' };
  if (!username) return { ok: false, message: 'Vui lòng nhập tên đăng nhập.' };
  if (!password) return { ok: false, message: 'Vui lòng nhập mật khẩu.' };
  if (password.length < 8) return { ok: false, message: 'Mật khẩu phải có ít nhất 8 ký tự.' };
  if (!confirm) return { ok: false, message: 'Vui lòng nhập lại mật khẩu.' };
  if (password !== confirm) return { ok: false, message: 'Mật khẩu nhập lại không khớp.' };
  return { ok: true, data: { fullName, username, password } };
}
export function profileModalBody(user) { return `<div class="field"><label>USERNAME</label><input class="input" value="${escapeHtml(user.username)}" disabled></div><div class="field" style="margin-top:14px"><label>HỌ VÀ TÊN</label><input class="input" id="profile-name" value="${escapeHtml(user.fullName)}"></div><p class="muted">Vai trò: ${escapeHtml(user.role?.label || '')}</p>`; }
export function passwordModalBody() { return `${passwordField('current-password', 'MẬT KHẨU HIỆN TẠI')}${passwordField('new-password', 'MẬT KHẨU MỚI')}${passwordField('confirm-password', 'XÁC NHẬN MẬT KHẨU MỚI')}`; }
