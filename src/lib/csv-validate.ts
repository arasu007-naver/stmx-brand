export const MAX_CSV_BYTES = 10 * 1024 * 1024;
export const MAX_CSV_ROWS = 1000;
const IMAGE_HEADERS = ['image_url', 'original_image_url', '상품이미지url', '이미지url', 'product'];

export type CsvCheck = { ok: true; rows: number } | { ok: false; error: string };

/** RFC 4180 파서: 따옴표 인용, CRLF/LF 처리. 모든 레코드(빈 줄 포함)를 돌려준다. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      out.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

export function validateCsv(file: { name: string; size: number; text: string }): CsvCheck {
  if (!/\.csv$/i.test(file.name)) return { ok: false, error: 'CSV 파일(.csv)만 올릴 수 있습니다.' };
  if (file.size > MAX_CSV_BYTES) return { ok: false, error: '파일이 10MB를 넘습니다.' };
  const text = file.text.replace(/^﻿/, '');
  const records = parseCsv(text);
  const isBlank = (r: string[]) => r.every((c) => c.trim() === '');
  const header = records.find((r) => !isBlank(r));
  if (!header) return { ok: false, error: '머리글이 없습니다.' };
  const names = header.map((h) => h.trim().toLowerCase());
  if (!names.some((n) => IMAGE_HEADERS.includes(n)))
    return {
      ok: false,
      error: '머리글에 이미지 열(image_url, original_image_url, 상품이미지url, 이미지url, product)이 필요합니다.',
    };
  const data = records.slice(records.indexOf(header) + 1).filter((r) => !isBlank(r));
  if (data.length === 0) return { ok: false, error: '데이터 행이 없습니다.' };
  if (data.length > MAX_CSV_ROWS)
    return { ok: false, error: `한 번에 ${MAX_CSV_ROWS}개까지 올릴 수 있습니다 (${data.length}개).` };
  return { ok: true, rows: data.length };
}
