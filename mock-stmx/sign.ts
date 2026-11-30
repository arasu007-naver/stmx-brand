import { createHmac } from 'node:crypto';

/** X-STMX-Signature 값: sha256=<hex(HMAC-SHA256(secret, ts + '.' + body))> */
export function signWebhook(secret: string, timestamp: string | number, body: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}
