import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/brand-session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  await requireSession();
  redirect('/shop');
}
