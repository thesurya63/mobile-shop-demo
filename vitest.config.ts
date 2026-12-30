import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  test: {
    projects: [
      { resolve: { alias: { '@': path.join(root, 'src') } }, test: { name: 'rules', include: ['tests/**/*.test.ts'] } },
      {
        plugins: [
          cloudflareTest(async () => ({
            main: './worker/index.ts',
            miniflare: {
              compatibilityDate: '2026-12-17',
              d1Databases: ['DB'],
              r2Buckets: ['PICTURES'],
              ratelimits: { QUOTE_LIMIT: { namespace_id: '1001', simple: { limit: 20, period: 60 } }, CHAT_LIMIT: { namespace_id: '1002', simple: { limit: 20, period: 60 } } },
              // Not a real key, and the address answers nothing: the tests never reach Claude.
              bindings: { OPENROUTER_API_KEY: 'not-a-real-key', ASSISTANT_URL: 'https://claude.invalid', ASSISTANT_MODEL: 'anthropic/claude-haiku-5.5', ASSISTANT_DAILY_USD: '1', STAFF_KEY: 'only-for-the-tests-0123456789abcdef', MIGRATIONS: await readD1Migrations(path.join(root, 'migrations')) },
            },
          })),
        ],
        // The Claude package has old-style parts that the test runtime cannot load one by one.
        test: { name: 'server', include: ['tests-worker/**/*.test.ts'], deps: { optimizer: { ssr: { enabled: true, include: ['@anthropic-ai/sdk'] } } } },
      },
    ],
  },
})
