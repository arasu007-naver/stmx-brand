import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { BrandSession } from '@prisma/client';
import { db } from '@/lib/db';

export const SESSION_COOKIE = 'stmx_brand_session';
export const SESSION_SEC = 12 * 60 * 60;

export type Brand = { id: string; slug: string; name: string };

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(email: string, brand: Brand): Promise<string> {
  const now = Date.now();
  await db.brandSession.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  const token = randomBytes(32).toString('base64url');
  await db.brandSession.create({
    data: {
      tokenHash: hash(token), email, brandId: brand.id, brandSlug: brand.slug, brandName: brand.name,
      expiresAt: new Date(now + SESSION_SEC * 1000),
    },
  });
  return token;
}

export async function findSession(token: string | undefined): Promise<BrandSession | null> {
  // 쿠키가 없어도 DB 를 읽는다. 배포의 healthcheck 가 /shop 으로 DB 상태를 본다.
  return db.brandSession.findFirst({ where: { tokenHash: hash(token ?? ''), expiresAt: { gt: new Date() } } });
}

export async function deleteSession(token: string | undefined): Promise<void> {
  if (token) await db.brandSession.deleteMany({ where: { tokenHash: hash(token) } });
}

export async function currentSession(): Promise<BrandSession | null> {
  return findSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** 브랜드 담당자만 보는 화면에서 부른다. 로그인하지 않았으면 로그인 화면으로 보낸다. */
export async function requireSession(): Promise<BrandSession> {
  return (await currentSession()) ?? redirect('/login');
}
