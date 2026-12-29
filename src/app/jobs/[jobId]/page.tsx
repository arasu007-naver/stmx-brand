import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { UUID_RE } from '@/lib/stmx-client';
import AdminShell from '@/components/admin-shell';
import JobView from './job-view';

export const dynamic = 'force-dynamic';

export default async function JobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!UUID_RE.test(jobId)) notFound();
  const job = await db.job.findUnique({ where: { id: jobId }, select: { webhookReceivedAt: true } });
  return (
    <AdminShell>
      <JobView jobId={jobId} initialWebhookAt={job?.webhookReceivedAt?.toISOString() ?? null} />
    </AdminShell>
  );
}
