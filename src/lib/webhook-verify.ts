import { createHmac, timingSafeEqual } from 'node:crypto';

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export function verifyWebhook(p: {
  secret: string;
  timestamp: string | null | undefined;
  signature: string | null | undefined;
  rawBody: string;
  nowSec: number;
  toleranceSec: number;
}): VerifyResult {
  if (!p.signature) return { ok: false, reason: 'signature_missing' };
  if (!/^sha256=[0-9a-fA-F]{64}$/.test(p.signature)) return { ok: false, reason: 'signature_format' };
  if (!p.timestamp || !/^-?\d+$/.test(p.timestamp.trim())) return { ok: false, reason: 'timestamp_invalid' };
  const ts = Number(p.timestamp.trim());
  if (Math.abs(p.nowSec - ts) > p.toleranceSec) return { ok: false, reason: 'timestamp_out_of_window' };
  const expected = createHmac('sha256', p.secret).update(`${p.timestamp.trim()}.${p.rawBody}`).digest('hex');
  const given = p.signature.slice(7).toLowerCase();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: 'signature_mismatch' };
  return { ok: true };
}
