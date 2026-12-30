export const PAGE_SIZE = 24;

/** 주소의 page 값을 1..마지막 쪽으로 맞추고, 현재 쪽 둘레의 쪽 번호를 최대 `span` 개 준다. */
export function paging(total: number, rawPage: string | undefined, span = 5) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const n = /^\d{1,6}$/.test(rawPage ?? '') ? Number(rawPage) : 1;
  const page = Math.min(Math.max(n, 1), last);
  const start = Math.max(1, Math.min(page - Math.floor(span / 2), last - span + 1));
  const pages = Array.from({ length: Math.min(span, last) }, (_, i) => start + i);
  return { page, last, pages, skip: (page - 1) * PAGE_SIZE };
}
