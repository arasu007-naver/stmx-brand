import { handleStmxWebhook } from '@/lib/webhook-handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = (req: Request) => handleStmxWebhook(req);
