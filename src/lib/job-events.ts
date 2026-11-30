export type JobEvent = {
  type: 'webhook_received';
  job_id: string;
  status: string;
  total: number;
  style_id_count: number;
  error_count: number;
  finished_at: string | null;
  received_at: string;
};
type Listener = (e: JobEvent) => void;

// 프로세스 내 pub/sub (dev 핫리로드·라우트 번들 분리에도 공유되도록 globalThis에 둔다)
const g = globalThis as unknown as { __jobSubs?: Map<string, Set<Listener>> };
const subs = (g.__jobSubs ??= new Map());

export function subscribe(jobId: string, fn: Listener): () => void {
  let set = subs.get(jobId);
  if (!set) subs.set(jobId, (set = new Set()));
  set.add(fn);
  return () => {
    set!.delete(fn);
    if (set!.size === 0) subs.delete(jobId);
  };
}

export function publish(jobId: string, e: JobEvent): void {
  for (const fn of [...(subs.get(jobId) ?? [])]) {
    try {
      fn(e);
    } catch {
      /* 구독자 오류는 무시 */
    }
  }
}
