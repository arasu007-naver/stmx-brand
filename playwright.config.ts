import { defineConfig } from '@playwright/test';

const APP = 3210;
const MOCK = 4210;
const SUPABASE = 4211;
export const E2E = {
  app: `http://localhost:${APP}`,
  key: 'stmx_live_e2e_dummykey_0123456789',
  user: 'demo',
  pass: 'demo-pass',
};

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  use: { baseURL: E2E.app, httpCredentials: { username: E2E.user, password: E2E.pass } },
  webServer: [
    {
      command: 'npx tsx test/fake-supabase.ts',
      port: SUPABASE,
      reuseExistingServer: false,
      env: { FAKE_SUPABASE_PORT: String(SUPABASE) },
    },
    {
      command: 'npx tsx mock-stmx/server.ts',
      url: `http://localhost:${MOCK}/api/v1/me`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        MOCK_STMX_PORT: String(MOCK),
        MOCK_STMX_WEBHOOK_SECRET: 'whsec_e2e_dummy',
        MOCK_STMX_ITEM_DELAY_MS: '300',
        MOCK_STMX_STAGE_DELAY_MS: '300',
        MOCK_STMX_STREAM_POLL_MS: '150',
        MOCK_STMX_STREAM_BUDGET_MS: '2500',
      },
      // /api/v1/me는 인증이 필요해 401이 정상 응답 — 서버 기동 확인용
    },
    {
      command: 'rm -f prisma/e2e.db && npx prisma db push --skip-generate && npx next dev -p ' + APP,
      url: `${E2E.app}/settings`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        STMX_API_BASE_URL: `http://localhost:${MOCK}`,
        STMX_API_KEY: E2E.key,
        STMX_WEBHOOK_SECRET: 'whsec_e2e_dummy',
        PUBLIC_BASE_URL: E2E.app,
        DEMO_BASIC_AUTH_USER: E2E.user,
        DEMO_BASIC_AUTH_PASSWORD: E2E.pass,
        DATABASE_URL: 'file:./e2e.db',
        NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${SUPABASE}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
      },
    },
  ],
});
