import { defineConfig } from '@playwright/test'

// The built site on its own local server and database, away from the shop's data.
const server = (state: string, port: number, first = '') => ({
  command: `${first}npx wrangler dev --local --ip 127.0.0.1 --port ${port} --inspector-port ${port + 1000} --env-file .wrangler/test/vars.env --persist-to .wrangler/test/${state} --show-interactive-dev-session=false`,
  url: `http://127.0.0.1:${port}/api/catalog`,
  timeout: 90_000,
})

// Uses the Edge already on this computer, so no browser is downloaded.
export default defineConfig({
  testDir: 'e2e',
  timeout: 15_000,
  workers: 4,
  fullyParallel: true,
  forbidOnly: true,
  use: { baseURL: 'http://127.0.0.1:5181', channel: 'msedge' },
  projects: [
    { name: '390px', use: { viewport: { width: 390, height: 844 } } },
    { name: '1280px', use: { viewport: { width: 1280, height: 800 } } },
  ],
  // The real site, a copy that also has the samples, and one for the staff tests at each screen size. They start one after the other.
  webServer: [
    // In place of Claude, so the tests cost nothing.
    { command: 'node scripts/fake-claude.ts', url: 'http://127.0.0.1:5185' },
    server('real', 5181, 'npm run build && node scripts/test-data.ts && '),
    server('samples', 5182),
    server('staff-390px', 5183),
    server('staff-1280px', 5184),
  ],
})
