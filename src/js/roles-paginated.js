import { can } from './permissions.js';
import { escapeHtml, formatDate } from './utils.js';
import { paginateData, renderPagination } from './pagination.js';
export { roleForm, readRoleForm, validateRoleForm } from './roles.js';

export function filterRoles(roles, filters = {}) { const query = (filters.query || '').toLowerCase(); return [...roles].filter((role) => !query || role.label.toLowerCase().includes(query) || role.name.toLowerCase().includes(query)).sort((a, b) => a.label.localeCompare(b.label, 'vi')); }
function renderRoleCard(role) {
  const id = escapeHtml(role.id);
  const admin = role.name === 'super_admin';
  return `<article class="card role-card${admin ? ' role-card-admin' : ''}">
    <div><h2>${escapeHtml(role.label)}</h2><p class="muted">${escapeHtml(role.description || role.name)}</p></div>
    <dl class="role-metrics">
      <div><dt>Người dùng</dt><dd>${role.userCount}</dd></div>
      <div><dt>Số quyền</dt><dd>${admin ? 'Tất cả' : role.permissions.length}</dd></div>
    </dl>
    <div class="role-card-footer">
      <span class="muted">Tạo ngày ${formatDate(role.createdAt)}</span>
      <div class="actions">
        <button class="btn btn-sm" data-role-view="${id}">Xem quyền</button>
        ${can('role.update') && !admin ? `<button class="btn btn-sm" data-role-edit="${id}">Sửa</button>` : ''}
        ${can('role.delete') && !role.isSystem ? `<button class="btn btn-danger btn-sm" data-role-delete="${id}">Xóa</button>` : ''}
      </div>
    </div>
  </article>`;
}

export function renderRoles(container, roles, filters, state) {
  const result = paginateData(filterRoles(roles, filters), state.currentPage, state.pageSize);
  Object.assign(state, {
    currentPage: result.currentPage,
    pageSize: result.pageSize,
    totalItems: result.totalItems,
    totalPages: result.totalPages,
  });
  container.innerHTML = `<div class="role-workspace">
    <div class="card role-toolbar">
      <div class="field">
        <label for="role-search">Tìm vai trò</label>
        <input class="input" id="role-search" placeholder="Tên hoặc mã vai trò" value="${escapeHtml(filters.query || '')}">
      </div>
      <div class="actions">
        <button class="btn" id="apply-role-filter">Lọc</button>
        <button class="btn" id="reset-role-filter">Đặt lại</button>
      </div>
      ${can('role.create') ? '<button class="btn btn-primary" id="create-role">＋ Thêm vai trò</button>' : ''}
    </div>
    ${result.items.length ? `<div class="role-grid">${result.items.map(renderRoleCard).join('')}</div>` : '<div class="card empty-state">Không tìm thấy vai trò.</div>'}
    ${renderPagination('role', result, 'vai trò')}
  </div>`;
}
export function readRoleFilters(container) { return { query: container.querySelector('#role-search').value.trim() }; }
