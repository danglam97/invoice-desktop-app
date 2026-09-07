const pagination = window.InvoicePagination;
export const { PAGE_SIZES, getTotalPages, clampPage, paginateData, createPaginationRange } = pagination;
export function renderPageSize(scope, pageSize) { return `<label class="page-size">Hiển thị <select data-page-size="${scope}" aria-label="Số bản ghi mỗi trang">${PAGE_SIZES.map((size) => `<option value="${size}" ${size === pageSize ? 'selected' : ''}>${size}</option>`).join('')}</select> bản ghi</label>`; }
export function renderPagination(scope, result, itemLabel) {
  if (!result.totalItems) return '';
  const pageNumbers = createPaginationRange(result.currentPage, result.totalPages).map((page) => page === 'ellipsis' ? '<span class="page-ellipsis" aria-hidden="true">…</span>' : `<button class="page-button ${page === result.currentPage ? 'active' : ''}" data-pagination-scope="${scope}" data-pagination-page="${page}" aria-label="Trang ${page}" ${page === result.currentPage ? 'aria-current="page"' : ''}>${page}</button>`).join('');
  const previous = result.totalPages > 1 ? `<button class="page-button page-nav" data-pagination-scope="${scope}" data-pagination-page="${result.currentPage - 1}" aria-label="Trang trước" ${result.currentPage === 1 ? 'disabled' : ''}>‹ Trước</button>` : '';
  const next = result.totalPages > 1 ? `<button class="page-button page-nav" data-pagination-scope="${scope}" data-pagination-page="${result.currentPage + 1}" aria-label="Trang sau" ${result.currentPage === result.totalPages ? 'disabled' : ''}>Sau ›</button>` : '';
  return `<div class="pagination pagination-footer"><div class="pagination-info">Hiển thị ${result.from} - ${result.to} trong tổng số ${result.totalItems} ${itemLabel}</div><div class="pagination-page-size">${renderPageSize(scope, result.pageSize)}</div><div class="pagination-controls"><div class="page-buttons">${previous}${pageNumbers}${next}</div></div></div>`;
}
