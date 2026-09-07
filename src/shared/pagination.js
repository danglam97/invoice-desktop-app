(function exposePagination(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InvoicePagination = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function createPagination() {
  const PAGE_SIZES = [10, 20, 50, 100];
  function getTotalPages(totalItems, pageSize) { return totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0; }
  function clampPage(page, totalPages) { if (!totalPages) return 1; return Math.min(Math.max(Number(page) || 1, 1), totalPages); }
  function paginateData(data, page = 1, pageSize = 10) {
    const size = PAGE_SIZES.includes(Number(pageSize)) ? Number(pageSize) : 10;
    const totalItems = data.length, totalPages = getTotalPages(totalItems, size), currentPage = clampPage(page, totalPages);
    const startIndex = (currentPage - 1) * size;
    return { items: data.slice(startIndex, startIndex + size), currentPage, pageSize: size, totalItems, totalPages, startIndex, from: totalItems ? startIndex + 1 : 0, to: Math.min(startIndex + size, totalItems) };
  }
  function createPaginationRange(currentPage, totalPages) {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
    const pages = new Set([1, totalPages]);
    for (let page = currentPage - 2; page <= currentPage + 2; page += 1) if (page > 1 && page < totalPages) pages.add(page);
    if (currentPage <= 3) [2, 3].forEach((page) => pages.add(page));
    if (currentPage >= totalPages - 2) [totalPages - 2, totalPages - 1].forEach((page) => pages.add(page));
    const sorted = [...pages].sort((a, b) => a - b), range = [];
    sorted.forEach((page, index) => { if (index && page - sorted[index - 1] > 1) range.push('ellipsis'); range.push(page); });
    return range;
  }
  return { PAGE_SIZES, getTotalPages, clampPage, paginateData, createPaginationRange };
}));
