import 'server-only';

const store = new Map<string, { value: unknown; expires: number }>();

/** 공개 화면이 열릴 때마다 Supabase 를 부르지 않게 결과를 잠깐 들고 있는다. `ok` 가 거짓인 결과(실패)는 남기지 않는다. */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, ok: (v: T) => boolean): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  if (ok(value)) store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}
