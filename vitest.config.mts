import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src'), 'server-only': path.resolve(import.meta.dirname, 'test/empty.ts') } },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    fileParallelism: false,
    globalSetup: ['test/global-setup.ts'],
    env: { DATABASE_URL: 'file:./test.db' },
  },
});
