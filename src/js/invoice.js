import {
  formatCurrency,
  localDate,
  nextInvoiceId,
  uid,
  escapeHtml,
  sum,
} from "./utils.js";
let editing = null;
const unitPriceFormat = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 20,
});

function readUnitPrice(value) {
  const text = value.trim();
  if (!text) return 0;
  if (!/^\d[\d.]*(?:,\d*)?$/.test(text)) return NaN;
  return Number(text.replaceAll(".", "").replace(",", "."));
}

function groupUnitPrice(input) {
  const value = input.value;
  if (!/^\d[\d.]*(?:,\d*)?$/.test(value)) return;

  const [integer, fraction] = value.replaceAll(".", "").split(",");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const formatted = fraction === undefined ? grouped : grouped + "," + fraction;
  if (formatted === value) return;

  // Keep the caret next to the same digit when grouping changes.
  let remaining = value.slice(0, input.selectionStart).replaceAll(".", "").length;
  let caret = 0;
  while (remaining > 0 && caret < formatted.length) {
    if (formatted[caret++] !== ".") remaining--;
  }
  input.value = formatted;
  input.setSelectionRange(caret, caret);
}
const row = (item = { id: uid(), name: "", quantity: 1, price: 0 }) =>
  `<tr data-id="${escapeHtml(item.id)}"><td class="row-index"></td><td><input class="input item-name" value="${escapeHtml(item.name)}" placeholder="Nhập tên sản phẩm"></td><td><input class="input number item-quantity" type="number" min="1" step="1" value="${item.quantity}"></td><td><input class="input number item-price" type="text" inputmode="decimal" value="${unitPriceFormat.format(item.price)}"></td><td class="money item-total">${formatCurrency(item.quantity * item.price)}</td><td><button class="btn btn-danger btn-sm remove-row">Xóa</button></td></tr>`;
function update(container) {
  container.querySelectorAll("tbody tr").forEach((tr, i) => {
    tr.querySelector(".row-index").textContent = i + 1;
    tr.querySelector(".item-total").textContent = formatCurrency(
      (Number(tr.querySelector(".item-quantity").value) || 0) *
        (readUnitPrice(tr.querySelector(".item-price").value) || 0),
    );
  });
  const total = [...container.querySelectorAll("tbody tr")].reduce(
    (n, tr) =>
      n +
      (Number(tr.querySelector(".item-quantity").value) || 0) *
        (readUnitPrice(tr.querySelector(".item-price").value) || 0),
    0,
  );
  container.querySelector("#grand-total").textContent = formatCurrency(total);
}
function values(container) {
  return [...container.querySelectorAll("tbody tr")].map((tr) => {
    const quantity = Number(tr.querySelector(".item-quantity").value),
      price = readUnitPrice(tr.querySelector(".item-price").value);
    return {
      id: tr.dataset.id,
      name: tr.querySelector(".item-name").value.trim(),
      quantity,
      price,
      total: quantity * price,
    };
  });
}
function validate(container) {
  container.querySelectorAll(".invalid")
      .forEach((el) => el.classList.remove("invalid"));

  const customer = container.querySelector("#invoice-note");
  const phone = container.querySelector("#customer-phone");
  const items = values(container);

  let ok = true;
  let message = "";

  if (!customer.value.trim()) {
    customer.classList.add("invalid");
    customer.focus();
    ok = false;
    message = "Vui lòng nhập tên khách hàng.";
  }

  const phoneValue = phone.value.trim();

  if (phoneValue && !/^0\d{9}$/.test(phoneValue)) {
    phone.classList.add("invalid");

    if (ok) phone.focus();

    ok = false;
    message ||= "Số điện thoại khách hàng phải gồm 10 số và bắt đầu bằng 0.";
  }

  if (!items.length) {
    ok = false;
    message ||= "Hóa đơn phải có ít nhất một sản phẩm.";
  }

  container.querySelectorAll("tbody tr").forEach((tr, i) => {
    const { name, quantity, price } = items[i];

    const errors = [
      [".item-name", !name, "Vui lòng nhập tên sản phẩm."],
      [
        ".item-quantity",
        !Number.isFinite(quantity) || quantity <= 0,
        "Số lượng phải lớn hơn 0.",
      ],
      [
        ".item-price",
        !Number.isFinite(price) || price < 0,
        "Đơn giá không hợp lệ.",
      ],
    ];

    errors.forEach(([selector, invalid, fieldMessage]) => {
      if (!invalid) return;

      tr.querySelector(selector).classList.add("invalid");
      ok = false;
      message ||= fieldMessage;
    });
  });

  return { ok, items, message };
}
export function renderInvoice(container, invoices, invoice = null) {
  editing = invoice;
  const id = invoice?.id || nextInvoiceId(invoices),
    date = invoice ? new Date(invoice.createdAt ?? NaN) : new Date(),
    dateValue = Number.isFinite(date.getTime()) ? localDate(date) : "",
    items = invoice?.items?.length
      ? invoice.items
      : [{ id: uid(), name: "", quantity: 1, price: 0 }];
  container.innerHTML = `<div class="card form-card"><div class="form-header invoice-form-header"><div class="field"><label>MÃ HÓA ĐƠN</label><input class="input" id="invoice-id" value="${escapeHtml(id)}" disabled></div><div class="field"><label for="invoice-date">NGÀY</label><input class="input" id="invoice-date" type="date" lang="vi" value="${dateValue}" required></div><div class="field grow"><label>TÊN KHÁCH HÀNG</label><textarea id="invoice-note" rows="1" placeholder="Nhập tên khách hàng cho hóa đơn">${escapeHtml(invoice?.note || "")}</textarea></div><div class="field"><label>SỐ ĐIỆN THOẠI</label><input class="input" id="customer-phone" type="tel" autocomplete="tel" value="${escapeHtml(invoice?.customerPhone || "")}" placeholder="Nhập số điện thoại khách hàng"></div></div><div class="table-scroll"><table class="invoice-table"><thead><tr><th>STT</th><th>Tên sản phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th><th></th></tr></thead><tbody>${items.map(row).join("")}</tbody></table></div><button class="btn" id="add-row" style="margin-top:14px">＋ Thêm sản phẩm</button><div class="total-row"><b>TỔNG CỘNG</b><span class="grand-total" id="grand-total">0 đ</span></div><div class="form-actions"><button class="btn" id="reset-invoice">Làm mới</button><div class="right-actions">${editing ? '<button class="btn" id="print-current">In hóa đơn</button>' : ""}<button class="btn btn-primary" id="save-invoice">${editing ? "Cập nhật hóa đơn" : "Lưu hóa đơn"}</button></div></div></div>`;
  update(container);
  container.querySelector("#add-row").onclick = () => {
    container.querySelector("tbody").insertAdjacentHTML("beforeend", row());
    update(container);
    container.querySelector("tbody tr:last-child .item-name").focus();
  };
  container
    .querySelector("tbody")
    .addEventListener("input", (event) => {
      if (event.target.classList.contains("item-price")) groupUnitPrice(event.target);
      update(container);
    });
  container.querySelector("tbody").addEventListener("click", (e) => {
    if (e.target.closest(".remove-row")) {
      e.target.closest("tr").remove();
      update(container);
    }
  });
  container.querySelector("tbody").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.classList.contains("item-price")) {
      e.preventDefault();
      container.querySelector("#add-row").click();
    }
  });
}
function invoiceDateOn(value, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(now);
  date.setFullYear(year, month - 1, day);
  return localDate(date) === value ? date.toISOString() : null;
}

export function getInvoiceForm(container) {
  const result = validate(container);
  if (!result.ok) return result;
  const now = new Date();
  const dateField = container.querySelector("#invoice-date");
  const savedDate = new Date(editing?.createdAt ?? NaN);
  const baseDate = Number.isFinite(savedDate.getTime()) ? savedDate : now;
  const createdAt = invoiceDateOn(dateField.value, baseDate);
  if (!createdAt) {
    dateField.classList.add("invalid");
    dateField.focus();
    return { ok: false, message: "Vui lòng chọn ngày hóa đơn hợp lệ." };
  }
  const items = result.items;
  return {
    ok: true,
    invoice: {
      id: container.querySelector("#invoice-id").value,
      createdAt,
      updatedAt: now.toISOString(),
      note: container.querySelector("#invoice-note").value.trim(),
      customerPhone: container.querySelector("#customer-phone").value.trim(),
      items,
      total: sum(items, (x) => x.total),
      ...(editing?.isDemo ? { isDemo: true } : {}),
    },
  };
}
