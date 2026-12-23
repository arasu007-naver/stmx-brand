import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ProductAliasRedirect({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      for (const item of v) qs.append(k, item);
    } else if (typeof v === 'string') {
      qs.set(k, v);
    }
  }
  const query = qs.toString();
  redirect(`/shop/products/${encodeURIComponent(id)}${query ? `?${query}` : ''}`);
}
