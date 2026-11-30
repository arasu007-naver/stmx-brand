export type BasicAuthResult = 'ok' | 'unauthorized' | 'not_configured';

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  // 길이를 맞춘 뒤 바이트 XOR 누적 (길이 차이도 결과에 반영)
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function checkBasicAuth(
  header: string | null | undefined,
  user: string | undefined,
  pass: string | undefined,
): BasicAuthResult {
  if (!user || !pass) return 'not_configured';
  if (!header || !/^Basic\s+/i.test(header)) return 'unauthorized';
  let decoded: string;
  try {
    const bin = atob(header.replace(/^Basic\s+/i, '').trim());
    decoded = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return 'unauthorized';
  }
  const i = decoded.indexOf(':');
  if (i < 0) return 'unauthorized';
  const okUser = safeEqual(decoded.slice(0, i), user);
  const okPass = safeEqual(decoded.slice(i + 1), pass);
  return okUser && okPass ? 'ok' : 'unauthorized';
}
