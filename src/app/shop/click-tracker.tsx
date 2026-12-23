'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ClickTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const clickId = searchParams.get('stmx_click_id') ?? searchParams.get('click_id');
    if (!clickId || !UUID_RE.test(clickId)) return;

    const dedupeKey = `stmx_click_logged:${clickId}:${pathname}`;
    try {
      if (sessionStorage.getItem(dedupeKey)) return;
      sessionStorage.setItem(dedupeKey, String(Date.now()));
    } catch {
      // sessionStorage may be unavailable; server also deduplicates within 5s
    }

    const match = pathname.match(/^\/shop\/products\/([^/]+)/);
    const productId = match ? decodeURIComponent(match[1]) : null;

    void fetch('/shop/api/clicks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        clickId,
        productId,
        path: pathname,
        utmSource: searchParams.get('utm_source'),
        utmMedium: searchParams.get('utm_medium'),
        utmCampaign: searchParams.get('utm_campaign'),
        utmContent: searchParams.get('utm_content'),
        referrer: typeof document !== 'undefined' ? document.referrer || null : null,
      }),
    }).catch(() => {
      // ignore client telemetry errors
    });
  }, [pathname, searchParams]);

  return null;
}
