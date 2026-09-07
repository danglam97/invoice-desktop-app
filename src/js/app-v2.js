import {
  renderAuth,
  readAuthForm,
  profileModalBody,
  passwordModalBody,
} from "./auth.js";
import { setPermissions, can } from "./permissions.js";
import { renderDashboard } from "./dashboard-v2.js";
import { renderInvoice, getInvoiceForm } from "./invoice.js";
import { renderHistory, readFilters } from "./history-paginated.js";
import {
  defaultRevenueRange,
  readRevenueRange,
  renderRevenue,
} from "./revenue-v2.js";
import { renderBackup } from "./backup-v2.js";
import {
  renderUsers,
  userForm,
  readUserForm,
  readUserFilters,
} from "./users-paginated.js";
import {
  renderRoles,
  roleForm,
  validateRoleForm,
  readRoleFilters,
} from "./roles-paginated.js";
import {
  toast,
  modal,
  confirmDialog,
  errorMessage,
} from "./ui.js";
import { escapeHtml } from "./utils.js";
import { buildInvoiceTemplate } from "./invoice-template.js";

let session = null,
  data = { invoices: [], settings: {} },
  page = null,
  authMode = "login";
let historyFilters = {},
  userFilters = {},
  roleFilters = {},
  revenueOptions = null,
  users = [],
  roles = [];
const invoicePagination = {
  currentPage: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 0,
};
const userPagination = {
  currentPage: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 0,
};
const rolePagination = {
  currentPage: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 0,
};
const authRoot = document.querySelector("#auth-root"),
  shell = document.querySelector("#app-shell");
const navigation = [
  ["dashboard", "▦", "Tổng quan", "dashboard.view"],
  ["invoice", "＋", "Tạo hóa đơn", "invoice.create"],
  ["history", "☷", "Lịch sử hóa đơn", "invoice.view"],
  ["revenue", "↗", "Doanh thu", "revenue.view"],
  ["backup", "⇅", "Sao lưu dữ liệu", "backup.view"],
  ["users", "♙", "Người dùng", "user.view"],
  ["roles", "⌘", "Phân quyền", "role.view"],
  ["settings", "⚙", "Cài đặt", "settings.view"],
];
const titles = {
  dashboard: ["Tổng quan", "Theo dõi hoạt động kinh doanh"],
  invoice: ["Tạo hóa đơn", "Nhập nhanh thông tin và sản phẩm"],
  history: ["Lịch sử hóa đơn", "Tìm kiếm và quản lý hóa đơn"],
  revenue: ["Doanh thu", "Phân tích kết quả kinh doanh"],
  backup: ["Sao lưu dữ liệu", "Bảo vệ dữ liệu JSON"],
  users: ["Người dùng", "Quản lý tài khoản và trạng thái"],
  roles: ["Phân quyền", "Vai trò và permission chi tiết"],
  settings: ["Cài đặt", "Thiết lập ứng dụng"],
};
function firstPage() {
  return navigation.find((item) => can(item[3]))?.[0] || null;
}
function findInvoice(id) {
  return data.invoices.find((item) => item.id === id);
}
function renderNavigation() {
  document.querySelector("#nav").innerHTML = navigation
    .filter((item) => can(item[3]))
    .map(
      ([key, icon, label]) =>
        `<button class="nav-item ${page === key ? "active" : ""}" data-page="${key}"><span>${icon}</span><b>${label}</b></button>`,
    )
    .join("");
  const user = session.user;
  document.querySelector("#sidebar-user").innerHTML =
    `<span class="avatar">${escapeHtml(user.fullName.slice(0, 1).toUpperCase())}</span><div><b>${escapeHtml(user.fullName)}</b><small>${escapeHtml(user.role.label)}</small></div>`;
  document.querySelector("#user-menu").innerHTML =
    `<span class="avatar">${escapeHtml(user.fullName.slice(0, 1).toUpperCase())}</span><span><b>${escapeHtml(user.fullName)}</b><small>${escapeHtml(user.role.label)}</small></span><i>⌄</i>`;
}
async function loadData() {
  data = await window.electronAPI.getData();
  if (data.recoveryWarning) toast(data.recoveryWarning, "error");
}
async function startApplication(nextSession) {
  session = nextSession;
  users = [];
  roles = [];
  setPermissions(session.permissions);
  authRoot.innerHTML = "";
  shell.classList.remove("hidden");
  await loadData();
  page = firstPage();
  renderNavigation();
  await render();
}
function showAuth(mode, options = {}) {
  authMode = mode;
  session = null;
  setPermissions([]);
  shell.classList.add("hidden");
  renderAuth(authRoot, mode, options);
}
async function bootstrap() {
  const state = await window.electronAPI.bootstrap();
  if (state.recoveryWarning) toast(state.recoveryWarning, "error");
  if (state.needsSetup) showAuth("setup", state);
  else if (state.session) await startApplication(state.session);
  else showAuth("login", state);
}
function deny() {
  document
    .querySelectorAll(".page")
    .forEach((item) => item.classList.remove("active"));
  const container =
    document.querySelector(`#${page}-page`) || document.querySelector(".page");
  container.classList.add("active");
  container.innerHTML =
    '<div class="card forbidden"><b>403</b><h2>Bạn không có quyền truy cập chức năng này.</h2><button class="btn btn-primary" data-page-first>Quay lại</button></div>';
}
function showFormError(root, error, rules = []) {
  const message = errorMessage(error);
  rules.forEach(([pattern, selectors]) => {
    if (pattern.test(message))
      selectors.forEach((selector) =>
        root.querySelector(selector)?.classList.add("invalid"),
      );
  });
  toast(message, "error");
}
async function exportRevenue(format) {
  const result = readRevenueRange(document.querySelector("#revenue-page"));
  if (!result.ok) return toast(result.message, "error");
  revenueOptions = result.options;
  await render();
  const exported =
    format === "pdf"
      ? await window.electronAPI.exportRevenuePdf(revenueOptions)
      : await window.electronAPI.exportRevenueExcel(revenueOptions);
  if (!exported.canceled)
    toast(
      format === "pdf"
        ? "Xuất báo cáo PDF thành công."
        : "Xuất báo cáo Excel thành công.",
    );
}
function pruneHistoryActions(container) {
  if (!can("invoice.update"))
    container.querySelectorAll("[data-edit]").forEach((item) => item.remove());
  if (!can("invoice.delete"))
    container
      .querySelectorAll("[data-delete]")
      .forEach((item) => item.remove());
  if (!can("invoice.print"))
    container.querySelectorAll("[data-print]").forEach((item) => item.remove());
}
function renderInvoiceEditor(container, invoice = null) {
  renderInvoice(container, data.invoices, invoice);
  if (!can("invoice.print"))
    container.querySelector("#print-current")?.remove();
}
async function render(editInvoice = null) {
  const required = navigation.find((item) => item[0] === page)?.[3];
  if (!required || !can(required)) return deny();
  document
    .querySelectorAll(".page")
    .forEach((item) => item.classList.remove("active"));
  const container = document.querySelector(`#${page}-page`);
  container.classList.add("active");
  document.querySelector("#page-title").textContent = titles[page][0];
  document.querySelector("#page-subtitle").textContent = titles[page][1];
  renderNavigation();
  if (page === "dashboard") renderDashboard(container, data.invoices, can);
  if (page === "invoice") {
    renderInvoiceEditor(container, editInvoice);
  }
  if (page === "history")
    renderHistory(
      container,
      data.invoices,
      historyFilters,
      invoicePagination,
      can,
    );
  if (page === "revenue") {
    revenueOptions ||= defaultRevenueRange();
    renderRevenue(container, data.invoices, revenueOptions);
  }
  if (page === "backup") renderBackup(container, can);
  if (page === "users") {
    users = await window.electronAPI.getUsers();
    if (!roles.length && can("role.view"))
      roles = await window.electronAPI.getRoles();
    const roleOptions = roles.length
      ? roles
      : [
          ...new Map(
            users
              .filter((user) => user.role)
              .map((user) => [user.role.id, user.role]),
          ).values(),
        ];
    renderUsers(container, users, roleOptions, userFilters, userPagination);
  }
  if (page === "roles") {
    roles = await window.electronAPI.getRoles();
    renderRoles(container, roles, roleFilters, rolePagination);
  }
  if (page === "settings") await renderSettings(container);
}
async function renderSettings(container) {
  const path = await window.electronAPI.getDataPath();
  const info = data.settings.invoiceInfo || {};
  const disabled = can("settings.update") ? "" : " disabled";
  const field = (name, label) => `<div class="field"><label>${label}</label><input class="input" name="${name}" value="${escapeHtml(info[name] || "")}"${disabled}></div>`;
  container.innerHTML = `<div class="card settings-list"><div class="setting-row"><div><b>Cho phép đăng ký</b><p>Hiển thị chức năng tự đăng ký tài khoản Nhân viên.</p></div>${can("settings.registration") ? `<label class="switch"><input type="checkbox" id="allow-registration" ${data.settings.allowRegistration ? "checked" : ""}><span></span></label>` : `<b>${data.settings.allowRegistration ? "Bật" : "Tắt"}</b>`}</div><div class="setting-row"><div><b>Vị trí dữ liệu</b><p class="path">${escapeHtml(path)}</p></div></div></div>
    <div class="card settings-list invoice-info-settings"><div class="section-title"><div><h2>Thông tin cửa hàng trên hóa đơn</h2><p>Các trường để trống sẽ không xuất hiện khi xem và in hóa đơn.</p></div></div><div id="invoice-info-form" class="invoice-info-form">${field("businessName", "TÊN CỬA HÀNG")}${field("subtitle", "DÒNG GIỚI THIỆU")}${field("address", "ĐỊA CHỈ")}${field("phone1", "ĐIỆN THOẠI 1")}${field("phone2", "ĐIỆN THOẠI 2")}${field("bankAccount", "SỐ TÀI KHOẢN")}${field("bankName", "NGÂN HÀNG")}${field("accountHolder", "CHỦ TÀI KHOẢN")}</div>${can("settings.update") ? '<div class="settings-form-actions"><button class="btn btn-primary" id="save-invoice-info">Lưu thông tin hóa đơn</button></div>' : ""}</div>
    ${can("settings.update") ? '<div class="card settings-list"><div class="setting-row"><div><b>Dữ liệu mẫu</b><p>Xóa các hóa đơn mẫu được tạo ở lần chạy đầu.</p></div><button class="btn btn-danger" id="remove-demo">Xóa dữ liệu mẫu</button></div></div>' : ""}`;
}
function go(next, edit = null) {
  page = next;
  return render(edit);
}
async function showInvoice(id) {
  const { invoice, settings } = await window.electronAPI.getInvoice(id);
  modal({
    title: `Xem hóa đơn ${invoice.id}`,
    large: true,
    body: `<div class="invoice-preview-stage"><div class="invoice-paper">${buildInvoiceTemplate(invoice, settings)}</div></div>`,
    actions: `<button class="btn" data-close>Đóng</button>${can("invoice.print") ? '<button class="btn btn-primary" id="modal-print">In hóa đơn</button><button class="btn btn-primary" id="modal-copy-image">Sao chép hóa đơn</button>' : ""}`,
    onOpen(root) {
      root.querySelector("#modal-print")?.addEventListener("click", async () => {
        try {
          await window.electronAPI.printInvoice({ invoice, settings });
        } catch (error) {
          toast(errorMessage(error), "error");
        }
      });
      root.querySelector("#modal-copy-image")?.addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          await window.electronAPI.copyInvoiceImage(invoice.id);
          toast("Đã sao chép hóa đơn. Bạn có thể dán vào Zalo bằng Ctrl + V.");
        } catch (error) {
          toast("Không thể sao chép hóa đơn.", "error");
        } finally {
          button.disabled = false;
        }
      });
    },
  });
}
function showUserForm(user = null) {
  const assign = can("role.assign_user");
  const available = assign
    ? roles.filter(
        (role) =>
          session.user.role.name === "super_admin" ||
          role.name !== "super_admin",
      )
    : [];
  modal({
    title: user ? "Sửa người dùng" : "Thêm người dùng",
    body: userForm(user, available, assign),
    actions:
      '<button class="btn" data-close>Hủy</button><button class="btn btn-primary" id="save-user">Lưu</button>',
    onOpen(root) {
      root.querySelector("#save-user").onclick = async () => {
        const result = readUserForm(root, user, assign);
        if (!result.ok) return toast(result.message, "error");
        try {
          if (!user) await window.electronAPI.createUser(result.input);
          else await window.electronAPI.updateUser(result.input);
          root.innerHTML = "";
          toast(
            user
              ? "Cập nhật người dùng thành công."
              : "Tạo người dùng thành công.",
          );
          await render();
        } catch (error) {
          showFormError(root, error, [[/mật khẩu/i, ["#reset-password"]]]);
        }
      };
    },
  });
}
function showResetPassword(user) {
  modal({
    title: `Reset mật khẩu: ${user.username}`,
    small: true,
    body: '<div class="field"><label>MẬT KHẨU MỚI</label><input class="input" type="password" id="reset-password"></div>',
    actions:
      '<button class="btn" data-close>Hủy</button><button class="btn btn-primary" id="save-reset">Đổi mật khẩu</button>',
    onOpen(root) {
      root.querySelector("#save-reset").onclick = async () => {
        const passwordInput = root.querySelector("#reset-password");
        passwordInput.classList.remove("invalid");
        if (!passwordInput.value) {
          passwordInput.classList.add("invalid");
          return toast("Vui lòng nhập mật khẩu mới.", "error");
        }
        if (passwordInput.value.length < 8) {
          passwordInput.classList.add("invalid");
          return toast("Mật khẩu mới phải có ít nhất 8 ký tự.", "error");
        }
        try {
          await window.electronAPI.resetUserPassword({
            id: user.id,
            password: passwordInput.value,
          });
          root.innerHTML = "";
          toast("Reset mật khẩu thành công.");
        } catch (error) {
          showFormError(root, error, [[/vai trò/i, ["#role-label"]]]);
        }
      };
    },
  });
}
function bindRoleControls(root) {
  root.querySelector("#select-all")?.addEventListener("click", () =>
    root.querySelectorAll("[data-permission]").forEach((item) => {
      item.checked = true;
    }),
  );
  root.querySelector("#clear-all")?.addEventListener("click", () =>
    root.querySelectorAll("[data-permission]").forEach((item) => {
      item.checked = false;
    }),
  );
  root.querySelectorAll("[data-select-group]").forEach(
    (button) =>
      (button.onclick = () =>
        root
          .querySelectorAll(`[data-group="${button.dataset.selectGroup}"]`)
          .forEach((item) => {
            item.checked = true;
          })),
  );
}
function showRoleForm(role = null, readonly = false) {
  modal({
    title: readonly
      ? `Vai trò: ${role.label}`
      : role
        ? "Sửa vai trò"
        : "Thêm vai trò",
    body: roleForm(role, readonly),
    actions: readonly
      ? '<button class="btn" data-close>Đóng</button>'
      : '<button class="btn" data-close>Hủy</button><button class="btn btn-primary" id="save-role">Lưu</button>',
    onOpen(root) {
      bindRoleControls(root);
      root.querySelector("#save-role")?.addEventListener("click", async () => {
        const result = validateRoleForm(root);
        if (!result.ok) return toast(result.message, "error");
        try {
          const input = { id: role?.id, ...result.input };
          if (role) await window.electronAPI.updateRole(input);
          else await window.electronAPI.createRole(input);
          root.innerHTML = "";
          toast(role ? "Cập nhật vai trò thành công." : "Tạo vai trò thành công.");
          await render();
        } catch (error) {
          toast(errorMessage(error), "error");
        }
      });
    },
  });
}
function showUserMenu() {
  modal({
    title: "Tài khoản",
    small: true,
    body: `<div class="account-menu">${can("profile.view") ? '<button id="open-profile">Thông tin cá nhân</button>' : ""}${can("profile.change_password") ? '<button id="open-password">Đổi mật khẩu</button>' : ""}<button class="danger" id="logout">Đăng xuất</button></div>`,
    onOpen(root) {
      root
        .querySelector("#open-profile")
        ?.addEventListener("click", () => showProfile());
      root
        .querySelector("#open-password")
        ?.addEventListener("click", () => showChangePassword());
      root.querySelector("#logout").onclick = async () => {
        await window.electronAPI.logout();
        root.innerHTML = "";
        const state = await window.electronAPI.bootstrap();
        showAuth("login", state);
      };
    },
  });
}
function showProfile() {
  modal({
    title: "Thông tin cá nhân",
    small: true,
    body: profileModalBody(session.user),
    actions: `<button class="btn" data-close>Đóng</button>${can("profile.update") ? '<button class="btn btn-primary" id="save-profile">Lưu</button>' : ""}`,
    onOpen(root) {
      root
        .querySelector("#save-profile")
        ?.addEventListener("click", async () => {
          const fullNameInput = root.querySelector("#profile-name");
          fullNameInput.classList.remove("invalid");
          if (!fullNameInput.value.trim()) {
            fullNameInput.classList.add("invalid");
            return toast("Vui lòng nhập họ và tên.", "error");
          }
          try {
            session = await window.electronAPI.updateProfile({
              fullName: fullNameInput.value.trim(),
            });
            root.innerHTML = "";
            renderNavigation();
            toast("Cập nhật hồ sơ thành công.");
          } catch (error) {
            showFormError(root, error, [[/họ và tên/i, ["#profile-name"]]]);
          }
        });
    },
  });
}
function showChangePassword() {
  modal({
    title: "Đổi mật khẩu",
    small: true,
    body: passwordModalBody(),
    actions:
      '<button class="btn" data-close>Hủy</button><button class="btn btn-primary" id="save-password">Đổi mật khẩu</button>',
    onOpen(root) {
      root.querySelector("#save-password").onclick = async () => {
        const currentInput = root.querySelector("#current-password"),
          newInput = root.querySelector("#new-password"),
          confirmInput = root.querySelector("#confirm-password"),
          currentPassword = currentInput.value,
          newPassword = newInput.value,
          confirm = confirmInput.value;
        [currentInput, newInput, confirmInput].forEach((input) =>
          input.classList.remove("invalid"),
        );
        if (!currentPassword) currentInput.classList.add("invalid");
        if (!newPassword || newPassword.length < 8)
          newInput.classList.add("invalid");
        if (!confirm || confirm !== newPassword)
          confirmInput.classList.add("invalid");
        if (!currentPassword)
          return toast("Vui lòng nhập mật khẩu hiện tại.", "error");
        if (!newPassword)
          return toast("Vui lòng nhập mật khẩu mới.", "error");
        if (newPassword.length < 8)
          return toast("Mật khẩu mới phải có ít nhất 8 ký tự.", "error");
        if (!confirm)
          return toast("Vui lòng xác nhận mật khẩu mới.", "error");
        if (newPassword !== confirm)
          return toast("Mật khẩu xác nhận không khớp.", "error");
        try {
          await window.electronAPI.changePassword({
            currentPassword,
            newPassword,
          });
          root.innerHTML = "";
          toast("Đổi mật khẩu thành công.");
        } catch (error) {
          showFormError(root, error, [
            [/mật khẩu hiện tại/i, ["#current-password"]],
            [/mật khẩu mới/i, ["#new-password"]],
          ]);
        }
      };
    },
  });
}

document.addEventListener("submit", async (event) => {
  if (event.target.id !== "auth-form") return;
  event.preventDefault();
  const result = readAuthForm(authRoot, authMode);
  if (!result.ok) return toast(result.message, "error");
  try {
    if (authMode === "setup")
      return startApplication(await window.electronAPI.setupAdmin(result.data));
    if (authMode === "register") {
      await window.electronAPI.register(result.data);
      toast("Đăng ký thành công. Hãy đăng nhập.");
      const state = await window.electronAPI.bootstrap();
      return showAuth("login", state);
    }
    if (result.remember)
      localStorage.setItem("rememberedUsername", result.data.username);
    else localStorage.removeItem("rememberedUsername");
    await startApplication(await window.electronAPI.login(result.data));
  } catch (error) {
    showFormError(authRoot, error, [
      [/tên đăng nhập hoặc mật khẩu/i, ["#auth-username", "#auth-password"]],
      [/tên đăng nhập|tài khoản.*bị khóa/i, ["#auth-username"]],
      [/mật khẩu/i, ["#auth-password"]],
      [/họ và tên/i, ["#auth-fullname"]],
    ]);
  }
});
document.addEventListener("input", (event) =>
  event.target.classList?.remove("invalid"),
);
document.addEventListener("click", async (event) => {
  try {
    const auth = event.target.closest("[data-auth-mode]");
    if (auth) {
      const state = await window.electronAPI.bootstrap();
      return showAuth(auth.dataset.authMode, state);
    }
    const togglePassword = event.target.closest("[data-toggle-password]");
    if (togglePassword) {
      const input = document.querySelector(
        `#${togglePassword.dataset.togglePassword}`,
      );
      input.type = input.type === "password" ? "text" : "password";
      togglePassword.textContent = input.type === "password" ? "Hiện" : "Ẩn";
      return;
    }
    const paginationButton = event.target.closest("[data-pagination-page]");
    if (paginationButton && !paginationButton.disabled) {
      const states = {
        invoice: invoicePagination,
        user: userPagination,
        role: rolePagination,
      };
      states[paginationButton.dataset.paginationScope].currentPage = Number(
        paginationButton.dataset.paginationPage,
      );
      return render();
    }
    const nav = event.target.closest("[data-page]");
    if (nav) return go(nav.dataset.page);
    if (event.target.closest("[data-page-first]")) return go(firstPage());
    if (event.target.closest("#user-menu")) return showUserMenu();
    const view = event.target.closest("[data-view]");
    if (view) return showInvoice(view.dataset.view);
    const edit = event.target.closest("[data-edit]");
    if (edit) return go("invoice", findInvoice(edit.dataset.edit));
    const print = event.target.closest("[data-print]");
    if (print)
      return window.electronAPI.printInvoice(findInvoice(print.dataset.print));
    const remove = event.target.closest("[data-delete]");
    if (remove)
      return confirmDialog(
        `Bạn có chắc chắn muốn xóa hóa đơn ${remove.dataset.delete}?`,
        async () => {
          data = await window.electronAPI.deleteInvoice(remove.dataset.delete);
          toast("Xóa hóa đơn thành công");
          await render();
        },
      );
    if (event.target.id === "save-invoice") {
      const result = getInvoiceForm(document.querySelector("#invoice-page"));
      if (!result.ok) return toast(result.message, "error");
      const updating = Boolean(findInvoice(result.invoice.id));
      data = updating
        ? await window.electronAPI.updateInvoice(result.invoice)
        : await window.electronAPI.saveInvoice(result.invoice);
      toast(
        updating ? "Cập nhật hóa đơn thành công" : "Lưu hóa đơn thành công",
      );
      const savedInvoice = findInvoice(result.invoice.id);
      if (!savedInvoice) throw new Error("Không tìm thấy hóa đơn vừa lưu.");
      return renderInvoiceEditor(
        document.querySelector("#invoice-page"),
        savedInvoice,
      );
    }
    if (event.target.id === "reset-invoice")
      return renderInvoiceEditor(document.querySelector("#invoice-page"));
    if (event.target.id === "save-invoice-info") {
      const form = document.querySelector("#invoice-info-form");
      const invoiceInfo = Object.fromEntries(
        [...form.querySelectorAll("[name]")].map((input) => [
          input.name,
          input.value.trim(),
        ]),
      );
      data = await window.electronAPI.updateInvoiceInfo(invoiceInfo);
      toast("Cập nhật thông tin hóa đơn thành công");
      return render();
    }
    if (event.target.id === "print-current") {
      const invoicePage = document.querySelector("#invoice-page");
      const invoiceId = invoicePage.querySelector("#invoice-id")?.value;
      const savedInvoice = findInvoice(invoiceId);
      if (!savedInvoice)
        return toast("Chỉ có thể in hóa đơn đã được lưu.", "error");
      return window.electronAPI.printInvoice(savedInvoice);
    }
    if (event.target.id === "apply-filter") {
      historyFilters = readFilters(document.querySelector("#history-page"));
      invoicePagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "reset-filter") {
      historyFilters = {};
      invoicePagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "apply-revenue") {
      const result = readRevenueRange(document.querySelector("#revenue-page"));
      if (!result.ok) return toast(result.message, "error");
      revenueOptions = result.options;
      return render();
    }
    if (event.target.id === "reset-revenue") {
      revenueOptions = defaultRevenueRange();
      return render();
    }
    if (event.target.id === "export-revenue-pdf")
      return exportRevenue("pdf");
    if (event.target.id === "export-revenue-excel")
      return exportRevenue("excel");
    if (event.target.id === "export-backup") {
      const result = await window.electronAPI.exportBackup();
      if (!result.canceled) toast("Xuất dữ liệu thành công");
      return;
    }
    if (event.target.id === "select-backup") {
      const selected = await window.electronAPI.selectBackup();
      if (selected.canceled) return;
      return modal({
        title: "Khôi phục dữ liệu",
        small: true,
        body: `<p>Backup v${selected.summary.version}: <b>${selected.summary.invoices}</b> hóa đơn, <b>${selected.summary.users}</b> user, <b>${selected.summary.roles}</b> role.</p><p>Khôi phục sẽ thay thế dữ liệu hiện tại và đăng xuất.</p>`,
        actions:
          '<button class="btn" data-close>Hủy</button><button class="btn btn-primary" id="confirm-restore">Khôi phục</button>',
        onOpen(root) {
          root.querySelector("#confirm-restore").onclick = async () => {
            try {
              await window.electronAPI.restoreBackup();
              root.innerHTML = "";
              toast("Khôi phục thành công. Vui lòng đăng nhập lại.");
              await bootstrap();
            } catch (error) {
              toast(errorMessage(error), "error");
            }
          };
        },
      });
    }
    if (event.target.id === "remove-demo")
      return confirmDialog(
        "Bạn có chắc chắn muốn xóa toàn bộ hóa đơn mẫu?",
        async () => {
          data = await window.electronAPI.removeDemo();
          toast("Đã xóa dữ liệu mẫu");
          await render();
        },
      );
    if (event.target.id === "apply-user-filter") {
      userFilters = readUserFilters(document.querySelector("#users-page"));
      userPagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "reset-user-filter") {
      userFilters = {};
      userPagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "create-user") {
      roles = can("role.assign_user")
        ? await window.electronAPI.getRoles()
        : [];
      return showUserForm();
    }
    const userEdit = event.target.closest("[data-user-edit]");
    if (userEdit) {
      roles = can("role.assign_user")
        ? await window.electronAPI.getRoles()
        : [];
      return showUserForm(
        users.find((item) => item.id === userEdit.dataset.userEdit),
      );
    }
    const userToggle = event.target.closest("[data-user-toggle]");
    if (userToggle) {
      await window.electronAPI.toggleUserStatus(userToggle.dataset.userToggle);
      toast("Cập nhật trạng thái thành công");
      return render();
    }
    const userReset = event.target.closest("[data-user-reset]");
    if (userReset)
      return showResetPassword(
        users.find((item) => item.id === userReset.dataset.userReset),
      );
    const userDelete = event.target.closest("[data-user-delete]");
    if (userDelete)
      return confirmDialog(
        "Bạn có chắc chắn muốn xóa người dùng này?",
        async () => {
          await window.electronAPI.deleteUser(userDelete.dataset.userDelete);
          toast("Xóa người dùng thành công");
          await render();
        },
      );
    if (event.target.id === "apply-role-filter") {
      roleFilters = readRoleFilters(document.querySelector("#roles-page"));
      rolePagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "reset-role-filter") {
      roleFilters = {};
      rolePagination.currentPage = 1;
      return render();
    }
    if (event.target.id === "create-role") return showRoleForm();
    const roleView = event.target.closest("[data-role-view]");
    if (roleView)
      return showRoleForm(
        roles.find((item) => item.id === roleView.dataset.roleView),
        true,
      );
    const roleEdit = event.target.closest("[data-role-edit]");
    if (roleEdit)
      return showRoleForm(
        roles.find((item) => item.id === roleEdit.dataset.roleEdit),
      );
    const roleDelete = event.target.closest("[data-role-delete]");
    if (roleDelete)
      return confirmDialog(
        "Bạn có chắc chắn muốn xóa vai trò này?",
        async () => {
          await window.electronAPI.deleteRole(roleDelete.dataset.roleDelete);
          toast("Xóa vai trò thành công");
          await render();
        },
      );
  } catch (error) {
    toast(errorMessage(error), "error");
  }
});
document.addEventListener("change", async (event) => {
  event.target.classList?.remove("invalid");
  try {
    const scope = event.target.dataset.pageSize;
    if (scope) {
      const states = {
        invoice: invoicePagination,
        user: userPagination,
        role: rolePagination,
      };
      states[scope].pageSize = Number(event.target.value);
      states[scope].currentPage = 1;
      return render();
    }
    if (event.target.id === "allow-registration") {
      data = await window.electronAPI.updateRegistration(event.target.checked);
      toast("Cập nhật cài đặt thành công");
    }
  } catch (error) {
    toast(errorMessage(error), "error");
  }
});
bootstrap().catch((error) => toast(errorMessage(error), "error"));
