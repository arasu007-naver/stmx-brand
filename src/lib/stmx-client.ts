import 'server-only';

function base(): string {
  const b = process.env.STMX_API_BASE_URL;
  if (!b) throw new Error('STMX_API_BASE_URL is not configured');
  return b.replace(/\/+$/, '');
}

/** 상대 경로(/api/v1/ 접두)만 허용한다. 절대 URL은 SSRF 방지를 위해 거부. */
export function stmxUrl(path: string): string {
  if (!path.startsWith('/api/v1/') || path.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(path))
    throw new Error('invalid STMX path');
  return base() + path;
}

export function stmxFetch(path: string, init: RequestInit & { headers?: Record<string, string> } = {}): Promise<Response> {
  const key = process.env.STMX_API_KEY ?? '';
  return fetch(stmxUrl(path), {
    ...init,
    redirect: 'manual',
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${key}` },
  });
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** result_url이 같은 job의 조회 경로(상대 또는 STMX_API_BASE_URL과 같은 오리진)일 때만 경로를 돌려준다. */
export function allowedResultPath(resultUrl: unknown, jobId: string): string | null {
  if (typeof resultUrl !== 'string') return null;
  const want = `/api/v1/style-id/jobs/${jobId}`;
  if (resultUrl.startsWith('/')) return resultUrl === want ? want : null;
  try {
    const u = new URL(resultUrl);
    const b = new URL(base());
    if (u.origin === b.origin && u.pathname === want && !u.search && !u.username) return want;
  } catch {
    /* fallthrough */
  }
  return null;
}

type PublicItem = {
  seq: number;
  ref?: string | null;
  status: string;
  prime_group?: string | null;
  style_id?: string | null;
  style_ids?: string[];
  candidates?: { style_id: string; style?: { name?: string | null } | null }[];
  axes?: Record<string, unknown> | null;
  error?: string | null;
  elapsed_ms?: number | null;
  finished_at?: string | null;
};

/** itemView에서 공개 필드만 DB 행으로 변환 */
export function toItemRow(it: PublicItem) {
  const axes: Record<string, string> = {};
  if (it.axes && typeof it.axes === 'object')
    for (const [k, v] of Object.entries(it.axes)) if (typeof v === 'string') axes[k] = v;
  return {
    seq: it.seq,
    ref: it.ref ?? null,
    status: String(it.status),
    primeGroup: it.prime_group ?? null,
    styleId: it.style_id ?? null,
    styleIds: JSON.stringify(Array.isArray(it.style_ids) ? it.style_ids.filter((s) => typeof s === 'string') : []),
    candidates: JSON.stringify(
      (Array.isArray(it.candidates) ? it.candidates : []).map((c) => ({
        style_id: c.style_id,
        name: c.style?.name ?? null,
      })),
    ),
    axes: Object.keys(axes).length ? JSON.stringify(axes) : null,
    error: it.error ?? null,
    elapsedMs: typeof it.elapsed_ms === 'number' ? Math.round(it.elapsed_ms) : null,
    finishedAt: it.finished_at ? new Date(it.finished_at) : null,
  };
}
