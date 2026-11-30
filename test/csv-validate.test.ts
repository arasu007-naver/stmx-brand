import { describe, it, expect } from 'vitest';
import { validateCsv } from '@/lib/csv-validate';

const f = (text: string, name = 'a.csv', size?: number) => ({ name, size: size ?? Buffer.byteLength(text), text });
const rows = (n: number) => Array.from({ length: n }, (_, i) => `p${i},https://x.com/${i}.jpg`).join('\n');

describe('validateCsv', () => {
  it('accepts korean header', () => {
    const r = validateCsv(f('상품번호,상품명,카테고리,상품이미지url\n1,a,b,https://x/1.jpg'));
    expect(r).toEqual({ ok: true, rows: 1 });
  });
  it('accepts 이미지url / product / BOM / 1000 rows', () => {
    expect(validateCsv(f('이미지url\nhttps://x/1.jpg')).ok).toBe(true);
    expect(validateCsv(f('Product\nabc')).ok).toBe(true);
    expect(validateCsv(f('﻿image_url\nhttps://x/1.jpg')).ok).toBe(true);
    const r = validateCsv(f('name,image_url\n' + rows(1000)));
    expect(r).toEqual({ ok: true, rows: 1000 });
  });
  it('rejects', () => {
    expect(validateCsv(f('a,b\n1,2')).ok).toBe(false);
    expect(validateCsv(f('image_url\n')).ok).toBe(false);
    expect(validateCsv(f('name,image_url\n' + rows(1001))).ok).toBe(false);
    expect(validateCsv(f('image_url\nx', 'a.csv', 10 * 1024 * 1024 + 1)).ok).toBe(false);
    expect(validateCsv(f('image_url\nx', 'a.txt')).ok).toBe(false);
  });
  it('handles quotes, CRLF, blank lines', () => {
    const r = validateCsv(f('name,image_url\r\n"a, ""b""\nc",https://x/1.jpg\r\n\r\n"d",https://x/2.jpg\r\n'));
    expect(r).toEqual({ ok: true, rows: 2 });
  });
  it('allows exactly 10MB', () => {
    expect(validateCsv(f('image_url\nx', 'A.CSV', 10 * 1024 * 1024)).ok).toBe(true);
  });
});
