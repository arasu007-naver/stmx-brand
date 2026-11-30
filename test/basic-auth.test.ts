import { describe, it, expect } from 'vitest';
import { checkBasicAuth } from '@/lib/basic-auth';

const h = (u: string, p: string) => 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

describe('checkBasicAuth', () => {
  it('ok on match', () => expect(checkBasicAuth(h('a', 'b'), 'a', 'b')).toBe('ok'));
  it('unauthorized on wrong/missing', () => {
    expect(checkBasicAuth(h('a', 'x'), 'a', 'b')).toBe('unauthorized');
    expect(checkBasicAuth(null, 'a', 'b')).toBe('unauthorized');
    expect(checkBasicAuth('Bearer x', 'a', 'b')).toBe('unauthorized');
    expect(checkBasicAuth('Basic !!!', 'a', 'b')).toBe('unauthorized');
  });
  it('not_configured when empty', () => {
    expect(checkBasicAuth(h('a', 'b'), '', 'b')).toBe('not_configured');
    expect(checkBasicAuth(h('a', 'b'), 'a', undefined)).toBe('not_configured');
  });
  it('password may contain colon', () => expect(checkBasicAuth(h('a', 'b:c'), 'a', 'b:c')).toBe('ok'));
});
