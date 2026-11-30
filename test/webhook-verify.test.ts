import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyWebhook } from '@/lib/webhook-verify';

const secret = 'whsec_test';
const now = 1_800_000_000;
const sign = (ts: string | number, body: string, s = secret) =>
  'sha256=' + createHmac('sha256', s).update(`${ts}.${body}`).digest('hex');
const v = (o: Partial<Parameters<typeof verifyWebhook>[0]> = {}) =>
  verifyWebhook({ secret, timestamp: String(now), signature: sign(now, 'body'), rawBody: 'body', nowSec: now, toleranceSec: 30000, ...o });

describe('verifyWebhook', () => {
  it('passes valid', () => expect(v()).toEqual({ ok: true }));
  it('fails wrong secret / tampered / no prefix / no header', () => {
    expect(v({ signature: sign(now, 'body', 'other') }).ok).toBe(false);
    expect(v({ rawBody: 'bodz' }).ok).toBe(false);
    expect(v({ signature: sign(now, 'body').slice(7) }).ok).toBe(false);
    expect(v({ signature: null }).ok).toBe(false);
  });
  it('tolerance', () => {
    const t = (ts: number) => v({ timestamp: String(ts), signature: sign(ts, 'body') }).ok;
    expect(t(now - 10800)).toBe(true);
    expect(t(now - 30000)).toBe(true);
    expect(t(now - 30001)).toBe(false);
    expect(t(now + 30001)).toBe(false);
    expect(v({ timestamp: null }).ok).toBe(false);
    expect(v({ timestamp: 'abc' }).ok).toBe(false);
  });
});
