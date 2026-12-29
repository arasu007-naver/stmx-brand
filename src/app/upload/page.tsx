import { db } from '@/lib/db';
import AdminShell from '@/components/admin-shell';
import UploadForm from '../upload-form';

export const dynamic = 'force-dynamic';

export default async function UploadPage() {
  const jobs = await db.job.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
  return (
    <AdminShell>
      <main>
        <h1>상품 CSV 업로드</h1>
        <UploadForm />
        <h2>최근 작업</h2>
        <ul data-testid="recent-jobs">
          {jobs.map((j) => (
            <li key={j.id}>
              <a href={`/jobs/${j.id}`}>{j.id}</a> — {j.status} ({j.total})
            </li>
          ))}
          {jobs.length === 0 && <li>아직 작업이 없습니다.</li>}
        </ul>
      </main>
    </AdminShell>
  );
}
