'use client';
import { useEffect, useRef, useState } from 'react';

type Cand = { style_id: string; style?: { name?: string | null; sub_title?: string | null; definition?: string | null } | null };
type Item = {
  seq: number; ref?: string | null; status: string; style_id?: string | null; style_ids?: string[];
  candidates?: Cand[]; error?: string | null;
};
type JobV = { status: string; total: number; done: number; failed: number; pending: number; finished_at?: string | null };
type Bubble =
  | { kind: 'system'; key: string; text: string }
  | { kind: 'item'; key: string; item: Item }
  | { kind: 'error'; key: string; item: Item }
  | { kind: 'done'; key: string; text: string };

const TERMINAL = ['done', 'partial', 'failed'];

export default function JobView({ jobId, initialWebhookAt }: { jobId: string; initialWebhookAt: string | null }) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [job, setJob] = useState<JobV | null>(null);
  const [errors, setErrors] = useState<Item[]>([]);
  const [finished, setFinished] = useState(false);
  const [webhookAt, setWebhookAt] = useState<string | null>(initialWebhookAt);
  const seen = useRef(new Set<number>());
  const doneSeen = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const styleCount = useRef(0);
  const webhookSeen = useRef(!!initialWebhookAt);

  useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let gone = false;
    let lastId: string | null = null;
    let errStreak = 0;
    let n = 0;
    const add = (b: Bubble) => setBubbles((p) => [...p, b]);
    const key = () => `b${n++}`;

    const onItem = (it: Item, id?: string | null) => {
      if (id) lastId = id;
      if (it.status !== 'done' && it.status !== 'failed') return; // 아직 끝나지 않은 item은 그리지 않는다
      if (seen.current.has(it.seq)) return;
      seen.current.add(it.seq);
      if (it.status === 'failed') {
        add({ kind: 'error', key: key(), item: it });
        setErrors((p) => [...p, it]);
      } else if (it.status === 'done') {
        if (it.style_id) styleCount.current++;
        add({ kind: 'item', key: key(), item: it });
      }
    };
    const onJob = (j: JobV) => {
      setJob(j);
      if (!TERMINAL.includes(j.status))
        add({ kind: 'system', key: key(), text: `상태: ${j.status} — 완료 ${j.done} / 실패 ${j.failed} / 대기 ${j.pending} / 전체 ${j.total}` });
    };
    const complete = (status: string, sc: number, ec: number, total: number) => {
      if (doneSeen.current) return;
      doneSeen.current = true;
      setFinished(true);
      add({ kind: 'done', key: key(), text: `작업 완료: status=${status}, style_id_count=${sc}, error_count=${ec}, total=${total}` });
      stop();
      watchWebhook();
    };
    // 스트림이 닫힌 뒤에 오는 웹훅은 로컬 기록(local.webhook_received_at)으로 확인해 시각만 표시한다
    const watchWebhook = async () => {
      for (let i = 0; i < 8 && !gone; i++) {
        if (webhookSeen.current) return;
        try {
          const r = await fetch(`/api/stmx/jobs/${jobId}?limit=1`);
          const b = r.ok ? await r.json() : null;
          if (b?.local?.webhook_received_at) {
            webhookSeen.current = true;
            setWebhookAt(b.local.webhook_received_at);
            return;
          }
        } catch { /* 재시도 */ }
        await new Promise((res) => setTimeout(res, 1500));
      }
    };
    const stop = () => {
      stopped = true;
      es?.close();
      if (poll) clearTimeout(poll);
    };

    const startPoll = () => {
      let delay = 2000;
      let received = 0;
      const step = async () => {
        if (stopped) return;
        try {
          const r = await fetch(`/api/stmx/jobs/${jobId}?offset=${received}&limit=500`);
          if (r.ok) {
            const b = await r.json();
            const items: Item[] = b.items ?? [];
            // 아직 끝나지 않은 item(queued/running)은 다시 받아야 하므로, 앞에서부터 종결된 item 수만큼만 offset을 올린다
            let lead = 0;
            while (lead < items.length && (items[lead].status === 'done' || items[lead].status === 'failed')) lead++;
            received += lead;
            items.forEach((i) => onItem(i));
            setJob(b.job);
            if (b.local?.webhook_received_at) setWebhookAt(b.local.webhook_received_at);
            if (b.job?.finished_at || TERMINAL.includes(b.job?.status)) {
              complete(b.job.status, styleCount.current, b.job.failed, b.job.total);
              return;
            }
          }
        } catch { /* 다음 주기에 재시도 */ }
        delay = Math.min(10000, delay + 2000);
        poll = setTimeout(step, delay);
      };
      poll = setTimeout(step, 0);
    };

    const connect = () => {
      if (stopped) return;
      const url = `/api/stmx/jobs/${jobId}/stream${lastId ? `?last_event_id=${encodeURIComponent(lastId)}` : ''}`;
      es = new EventSource(url);
      es.onopen = () => { errStreak = 0; };
      es.addEventListener('job', (e) => onJob(JSON.parse((e as MessageEvent).data)));
      es.addEventListener('item', (e) => onItem(JSON.parse((e as MessageEvent).data), (e as MessageEvent).lastEventId || null));
      es.addEventListener('done', (e) => {
        const d = JSON.parse((e as MessageEvent).data);
        complete(d.status, d.style_id_count, d.error_count, d.total);
      });
      es.addEventListener('timeout', () => {
        add({ kind: 'system', key: key(), text: '재연결 중…' });
        es?.close();
        connect();
      });
      es.addEventListener('webhook_received', (e) => {
        const d = JSON.parse((e as MessageEvent).data);
        setWebhookAt(d.received_at);
        webhookSeen.current = true;
        if (!doneSeen.current)
          add({ kind: 'system', key: key(), text: `STMX 웹훅을 수신했습니다 (status=${d.status}, style_id_count=${d.style_id_count}, error_count=${d.error_count}, total=${d.total})` });
      });
      es.onerror = () => {
        errStreak++;
        if (es?.readyState === EventSource.CLOSED || errStreak >= 3) {
          es?.close();
          if (!stopped && !doneSeen.current) startPoll();
        }
      };
    };
    connect();
    return () => {
      gone = true;
      stop();
    };
  }, [jobId]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: 'smooth' }); }, [bubbles.length]);

  const total = job?.total ?? 0;
  const progressed = (job?.done ?? 0) + (job?.failed ?? 0);
  const label = (it: Item) => it.ref || `#${it.seq}`;

  return (
    <main>
      <h1>작업 {jobId}</h1>
      <div>
        <span data-testid="status-badge" style={{ background: '#eee', padding: '2px 8px', borderRadius: 8 }}>{job?.status ?? '연결 중'}</span>{' '}
        <progress data-testid="progress" max={total || 1} value={progressed} />{' '}
        <span data-testid="progress-text">{progressed}/{total}</span>
      </div>
      {webhookAt && <p data-testid="webhook-at">웹훅 수신: {new Date(webhookAt).toLocaleString('ko-KR')}</p>}
      <div data-testid="bubbles" style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '12px 0' }}>
        {bubbles.map((b) => {
          if (b.kind === 'item')
            return (
              <div key={b.key} data-testid="bubble-item" data-seq={b.item.seq} style={{ background: '#e8f4ff', padding: 8, borderRadius: 8 }}>
                <strong>{label(b.item)}</strong> → <span data-testid="style-id">{b.item.style_id}</span>
                {(b.item.style_ids?.length ?? 0) >= 2 && <div>후보: {b.item.style_ids!.join(', ')}</div>}
                {(b.item.candidates ?? []).filter((c) => c.style?.name).map((c) => (
                  <div key={c.style_id}>
                    {c.style_id}: {c.style!.name}
                    {c.style!.definition && <details><summary>정의</summary>{c.style!.definition}</details>}
                  </div>
                ))}
              </div>
            );
          if (b.kind === 'error')
            return <div key={b.key} data-testid="bubble-error" data-seq={b.item.seq} style={{ background: '#ffeaea', padding: 8, borderRadius: 8 }}>{label(b.item)}: {b.item.error}</div>;
          if (b.kind === 'done')
            return <div key={b.key} data-testid="bubble-done" style={{ background: '#e6ffe6', padding: 8, borderRadius: 8 }}>{b.text}</div>;
          return <div key={b.key} data-testid="bubble-system" style={{ background: '#f4f4f4', padding: 8, borderRadius: 8 }}>{b.text}</div>;
        })}
        <div ref={endRef} />
      </div>
      <h2>행 오류</h2>
      <ul data-testid="error-list">
        {errors.map((e) => <li key={e.seq}>{label(e)}: {e.error}</li>)}
      </ul>
      {finished && <a data-testid="csv-download" href={`/api/stmx/jobs/${jobId}?format=csv`}>결과 CSV 내려받기</a>}
    </main>
  );
}
