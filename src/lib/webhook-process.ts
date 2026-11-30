import { db } from '@/lib/db';
import { publish } from '@/lib/job-events';
import { allowedResultPath, stmxFetch, toItemRow } from '@/lib/stmx-client';

export type WebhookBody = {
  event: string;
  job_id: string;
  status: string;
  total: number;
  style_id_count: number;
  error_count: number;
  created_at?: string;
  finished_at: string;
  result_url?: string;
};

/** 응답 이후(after) 실행: Job upsert, 이벤트 저장, result_url 조회, 스트림 푸시 */
export async function processWebhook(body: WebhookBody, deliveryId: string | null): Promise<void> {
  const now = new Date();
  const data = {
    status: body.status,
    total: Number(body.total ?? 0),
    styleIdCount: Number(body.style_id_count ?? 0),
    errorCount: Number(body.error_count ?? 0),
    finishedAt: new Date(body.finished_at),
    webhookReceivedAt: now,
  };
  await db.job.upsert({
    where: { id: body.job_id },
    create: { id: body.job_id, createdAt: body.created_at ? new Date(body.created_at) : now, ...data },
    update: data,
  });
  try {
    await db.webhookEvent.create({
      data: {
        jobId: body.job_id,
        event: body.event,
        finishedAt: body.finished_at,
        deliveryId,
        payload: JSON.stringify({
          event: body.event,
          job_id: body.job_id,
          status: body.status,
          total: body.total,
          style_id_count: body.style_id_count,
          error_count: body.error_count,
          created_at: body.created_at,
          finished_at: body.finished_at,
        }),
      },
    });
  } catch {
    return; // unique 충돌: 경쟁 중복 → 조용히 무시
  }

  const path = allowedResultPath(body.result_url, body.job_id);
  if (path) {
    try {
      for (let offset = 0; ; ) {
        const res = await stmxFetch(`${path}?offset=${offset}&limit=500`);
        if (!res.ok) break;
        const j = (await res.json()) as { items?: { seq: number }[] };
        const items = Array.isArray(j.items) ? j.items : [];
        for (const it of items) {
          if (typeof it?.seq !== 'number') continue;
          const { seq, ...rest } = toItemRow(it as never);
          await db.jobItem.upsert({
            where: { jobId_seq: { jobId: body.job_id, seq } },
            create: { jobId: body.job_id, seq, ...rest },
            update: rest,
          });
        }
        offset += items.length;
        if (items.length < 500) break;
      }
    } catch {
      /* 조회 실패는 푸시를 막지 않는다 */
    }
  }
  publish(body.job_id, {
    type: 'webhook_received',
    job_id: body.job_id,
    status: body.status,
    total: data.total,
    style_id_count: data.styleIdCount,
    error_count: data.errorCount,
    finished_at: body.finished_at,
    received_at: now.toISOString(),
  });
}
