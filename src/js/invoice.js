import {
  formatCurrency,
  localDate,
  nextInvoiceId,
  uid,
  escapeHtml,
  sum,
} from "./utils.js";
let editing = null;
const row = (item = { id: uid(), name: "", quantity: 1, price: 0 }) =>
  `<tr data-id="${escapeHtml(item.id)}"><td class="row-index"></td><td><input class="input item-name" value="${escapeHtml(item.name)}" placeholder="Nhập tên sản phẩm"></td><td><input class="input number item-quantity" type="number" min="1" step="1" value="${item.quantity}"></td><td><input class="input number item-price" type="number" min="0" step="1000" value="${item.price}"></td><td class="money item-total">${formatCurrency(item.quantity * item.price)}</td><td><button class="btn btn-danger btn-sm remove-row">Xóa</button></td></tr>`;
function update(container) {
  container.querySelectorAll("tbody tr").forEach((tr, i) => {
    tr.querySelector(".row-index").textContent = i + 1;
    tr.querySelector(".item-total").textContent = formatCurrency(
      (Number(tr.querySelector(".item-quantity").value) || 0) *
        (Number(tr.querySelector(".item-price").value) || 0),
    );
  });
  const total = [...container.querySelectorAll("tbody tr")].reduce(
    (n, tr) =>
      n +
      (Number(tr.querySelector(".item-quantity").value) || 0) *
        (Number(tr.querySelector(".item-price").value) || 0),
    0,
  );
  container.querySelector("#grand-total").textContent = formatCurrency(total);
}
function values(container) {
  return [...container.querySelectorAll("tbody tr")].map((tr) => {
    const quantity = Number(tr.querySelector(".item-quantity").value),
      price = Number(tr.querySelector(".item-price").value);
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
    date = invoice?.createdAt || new Date().toISOString(),
    items = invoice?.items?.length
      ? invoice.items
      : [{ id: uid(), name: "", quantity: 1, price: 0 }];
  container.innerHTML = `<div class="card form-card"><div class="form-header invoice-form-header"><div class="field"><label>MÃ HÓA ĐƠN</label><input class="input" id="invoice-id" value="${escapeHtml(id)}" disabled></div><div class="field"><label>NGÀY</label><input class="input" value="${localDate(date)}" disabled></div><div class="field grow"><label>TÊN KHÁCH HÀNG</label><textarea id="invoice-note" rows="1" placeholder="Nhập tên khách hàng cho hóa đơn">${escapeHtml(invoice?.note || "")}</textarea></div><div class="field"><label>SỐ ĐIỆN THOẠI</label><input class="input" id="customer-phone" type="tel" autocomplete="tel" value="${escapeHtml(invoice?.customerPhone || "")}" placeholder="Nhập số điện thoại khách hàng"></div></div><div class="table-scroll"><table class="invoice-table"><thead><tr><th>STT</th><th>Tên sản phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th><th></th></tr></thead><tbody>${items.map(row).join("")}</tbody></table></div><button class="btn" id="add-row" style="margin-top:14px">＋ Thêm sản phẩm</button><div class="total-row"><b>TỔNG CỘNG</b><span class="grand-total" id="grand-total">0 đ</span></div><div class="form-actions"><button class="btn" id="reset-invoice">Làm mới</button><div class="right-actions">${editing ? '<button class="btn" id="print-current">In hóa đơn</button>' : ""}<button class="btn btn-primary" id="save-invoice">${editing ? "Cập nhật hóa đơn" : "Lưu hóa đơn"}</button></div></div></div>`;
  update(container);
  container.querySelector("#add-row").onclick = () => {
    container.querySelector("tbody").insertAdjacentHTML("beforeend", row());
    update(container);
    container.querySelector("tbody tr:last-child .item-name").focus();
  };
  container
    .querySelector("tbody")
    .addEventListener("input", () => update(container));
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
export function getInvoiceForm(container) {
  const result = validate(container);
  if (!result.ok) return result;
  const now = new Date().toISOString(),
    items = result.items;
  return {
    ok: true,
    invoice: {
      id: container.querySelector("#invoice-id").value,
      createdAt: editing?.createdAt || now,
      updatedAt: now,
      note: container.querySelector("#invoice-note").value.trim(),
      customerPhone: container.querySelector("#customer-phone").value.trim(),
      items,
      total: sum(items, (x) => x.total),
      ...(editing?.isDemo ? { isDemo: true } : {}),
    },
  };
}
