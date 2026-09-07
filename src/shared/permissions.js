(function exposePermissions(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InvoicePermissions = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function createPermissions() {
  const GROUPS = [
    { key: 'dashboard', label: 'Tổng quan', items: [
      ['dashboard.view', 'Xem Dashboard'], ['dashboard.view_today_revenue', 'Xem doanh thu hôm nay'],
      ['dashboard.view_month_revenue', 'Xem doanh thu tháng'], ['dashboard.view_quarter_revenue', 'Xem doanh thu quý'],
      ['dashboard.view_year_revenue', 'Xem doanh thu năm'], ['dashboard.view_chart', 'Xem biểu đồ'],
      ['dashboard.view_recent_invoices', 'Xem hóa đơn gần đây']
    ]},
    { key: 'invoice', label: 'Hóa đơn', items: [
      ['invoice.view', 'Xem hóa đơn'], ['invoice.create', 'Tạo hóa đơn'], ['invoice.update', 'Sửa hóa đơn'],
      ['invoice.delete', 'Xóa hóa đơn'], ['invoice.print', 'In hóa đơn']
    ]},
    { key: 'revenue', label: 'Doanh thu', items: [
      ['revenue.view', 'Xem doanh thu'], ['revenue.view_day', 'Theo ngày'], ['revenue.view_month', 'Theo tháng'],
      ['revenue.view_quarter', 'Theo quý'], ['revenue.view_year', 'Theo năm']
    ]},
    { key: 'backup', label: 'Sao lưu', items: [
      ['backup.view', 'Xem sao lưu'], ['backup.export', 'Xuất dữ liệu'], ['backup.restore', 'Khôi phục dữ liệu']
    ]},
    { key: 'user', label: 'Người dùng', items: [
      ['user.view', 'Xem'], ['user.create', 'Tạo'], ['user.update', 'Sửa'], ['user.delete', 'Xóa'],
      ['user.lock', 'Khóa'], ['user.unlock', 'Mở khóa'], ['user.reset_password', 'Reset mật khẩu']
    ]},
    { key: 'role', label: 'Vai trò', items: [
      ['role.view', 'Xem'], ['role.create', 'Tạo'], ['role.update', 'Sửa'], ['role.delete', 'Xóa'],
      ['role.assign_user', 'Gán vai trò'], ['role.manage_permissions', 'Quản lý quyền']
    ]},
    { key: 'settings', label: 'Cài đặt', items: [
      ['settings.view', 'Xem cài đặt'], ['settings.update', 'Cập nhật cài đặt'], ['settings.registration', 'Quản lý đăng ký']
    ]},
    { key: 'profile', label: 'Tài khoản cá nhân', items: [
      ['profile.view', 'Xem hồ sơ'], ['profile.update', 'Cập nhật hồ sơ'], ['profile.change_password', 'Đổi mật khẩu']
    ]}
  ];
  const ALL = GROUPS.flatMap((group) => group.items.map(([key]) => key));
  const DASHBOARD = ALL.filter((key) => key.startsWith('dashboard.'));
  const INVOICE = ALL.filter((key) => key.startsWith('invoice.'));
  const REVENUE = ALL.filter((key) => key.startsWith('revenue.'));
  const PROFILE = ALL.filter((key) => key.startsWith('profile.'));
  const DEFAULT_ROLE_DEFINITIONS = [
    { id: 'ROLE_SUPER_ADMIN', name: 'super_admin', label: 'Super Admin', description: 'Toàn quyền hệ thống', permissions: [], isSystem: true },
    { id: 'ROLE_MANAGER', name: 'manager', label: 'Quản lý', description: 'Quản lý hóa đơn, doanh thu và xuất backup', permissions: [...DASHBOARD, ...INVOICE, ...REVENUE, 'backup.view', 'backup.export', ...PROFILE], isSystem: true },
    { id: 'ROLE_USER', name: 'user', label: 'Nhân viên', description: 'Tạo, sửa, xem và in hóa đơn', permissions: ['dashboard.view', 'invoice.view', 'invoice.create', 'invoice.update', 'invoice.print', ...PROFILE], isSystem: true }
  ];
  return { GROUPS, ALL, DEFAULT_ROLE_DEFINITIONS };
}));
