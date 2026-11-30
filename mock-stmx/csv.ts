import { parseCsv } from '../src/lib/csv-validate';

const IMAGE_ALIASES = ['image_url', 'original_image_url', '상품이미지url', '이미지url', 'product'];
const REF_ALIASES = ['ref', 'model_id', '상품번호', 'product_id', 'id', 'product_name', '상품명'];

export type MockRow = { line: number; ref: string | null; imageUrl: string; primeTarget: string | null };
export type ParseResult =
  | { ok: true; rows: MockRow[] }
  | { ok: false; status: number; error: string };

function privateHost(h: string): boolean {
  const host = h.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '0.0.0.0') return true;
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return /^(fc|fd|fe80)/.test(host);
}
export const isPrivateHost = privateHost;

export function parseMockCsv(text: string): ParseResult {
  const records = parseCsv(text.replace(/^﻿/, ''));
  const blank = (r: string[]) => r.every((c) => c.trim() === '');
  const hIdx = records.findIndex((r) => !blank(r));
  if (hIdx < 0) return { ok: false, status: 400, error: 'CSV 1행: 머리글이 없습니다.' };
  const names = records[hIdx].map((h) => h.trim().toLowerCase());
  const imgCol = names.findIndex((n) => IMAGE_ALIASES.includes(n));
  if (imgCol < 0) return { ok: false, status: 400, error: 'CSV 1행: 이미지 열(image_url 등)이 없습니다.' };
  const refCol = names.findIndex((n) => REF_ALIASES.includes(n));
  const ptCol = names.indexOf('prime_target');
  const rows: MockRow[] = [];
  for (let i = hIdx + 1; i < records.length; i++) {
    if (blank(records[i])) continue;
    rows.push({
      line: i + 1,
      ref: refCol >= 0 ? records[i][refCol]?.trim() || null : null,
      imageUrl: (records[i][imgCol] ?? '').trim(),
      primeTarget: ptCol >= 0 ? records[i][ptCol]?.trim() || null : null,
    });
  }
  if (rows.length === 0) return { ok: false, status: 400, error: '데이터 행이 없습니다.' };
  if (rows.length > 1000) return { ok: false, status: 413, error: `한 번에 1000개까지 받습니다 (${rows.length}개).` };
  for (const r of rows) {
    let u: URL;
    try {
      u = new URL(r.imageUrl);
    } catch {
      return { ok: false, status: 400, error: `CSV ${r.line}행: 이미지 URL 형식이 올바르지 않습니다.` };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:')
      return { ok: false, status: 400, error: `CSV ${r.line}행: 이미지 URL은 http(s)만 허용합니다.` };
    if (u.username || u.password)
      return { ok: false, status: 400, error: `CSV ${r.line}행: 이미지 URL에 자격 증명을 넣을 수 없습니다.` };
    if (privateHost(u.hostname))
      return { ok: false, status: 400, error: `CSV ${r.line}행: localhost·사설 IP 이미지 URL은 허용하지 않습니다.` };
  }
  return { ok: true, rows };
}

export function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
