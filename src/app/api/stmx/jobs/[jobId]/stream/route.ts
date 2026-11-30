import { subscribe, type JobEvent } from '@/lib/job-events';
import { stmxFetch, UUID_RE } from '@/lib/stmx-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!UUID_RE.test(jobId)) return new Response('Not Found', { status: 404 });
  const url = new URL(req.url);
  const last = req.headers.get('last-event-id') ?? url.searchParams.get('last_event_id');

  const ac = new AbortController();
  req.signal.addEventListener('abort', () => ac.abort());
  let up: Response;
  try {
    up = await stmxFetch(`/api/v1/job-stream/${jobId}`, {
      headers: last ? { 'Last-Event-ID': last, Accept: 'text/event-stream' } : { Accept: 'text/event-stream' },
      signal: ac.signal,
    });
  } catch {
    return Response.json({ ok: false, error: '잠시 후 다시 시도해 주세요.' }, { status: 502 });
  }
  if (up.status !== 200 || !(up.headers.get('content-type') ?? '').includes('text/event-stream') || !up.body) {
    const body = await up.text();
    return new Response(body, {
      status: up.status === 200 ? 502 : up.status,
      headers: { 'Content-Type': up.headers.get('content-type') ?? 'application/json; charset=utf-8' },
    });
  }

  const enc = new TextEncoder();
  const reader = up.body.getReader();
  let unsub: (() => void) | null = null;
  const pending: string[] = [];
  let tail = ''; // 마지막 이벤트 경계 이후의 미완성 바이트 여부 판단용

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const flushPending = () => {
        while (pending.length) controller.enqueue(enc.encode(pending.shift()!));
      };
      unsub = subscribe(jobId, (e: JobEvent) => {
        pending.push(`event: webhook_received\ndata: ${JSON.stringify(e)}\n\n`);
        // 경계 위치라면 바로 내보낸다
        if (tail === '' || /\n\n$/.test(tail)) flushPending();
      });
      const close = () => {
        if (closed) return;
        closed = true;
        unsub?.();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener('abort', () => {
        unsub?.();
        reader.cancel().catch(() => {});
        closed = true;
      });
      (async () => {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
            tail = (tail + new TextDecoder().decode(value, { stream: true })).slice(-2);
            if (/\n\n$/.test(tail) || tail === '') flushPending();
          }
        } catch {
          /* upstream aborted */
        }
        if (!closed) {
          flushPending();
          close();
        }
      })();
    },
    cancel() {
      unsub?.();
      ac.abort();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
