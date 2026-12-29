import { defineConfig, devices } from '@playwright/test';
// Loads E2E_DATABASE_URL / TEST_DATABASE_URL from .env if present (shell variables win).
import './src/backend/src/config/loadEnv.js';

// End-to-end tests run the real stack: the built React app served by Express
// against a PostgreSQL database. Set E2E_DATABASE_URL (or TEST_DATABASE_URL).
const databaseUrl = process.env.E2E_DATABASE_URL || process.env.TEST_DATABASE_URL;
const port = Number(process.env.E2E_PORT) || 3100;

if (!databaseUrl) {
  throw new Error(
    'Set E2E_DATABASE_URL or TEST_DATABASE_URL to run end-to-end tests (see README).',
  );
}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    // Optional: use an existing Chrome/Chromium instead of `npx playwright install chromium`.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command:
      'npm run build && node src/backend/src/db/migrate.js && node src/backend/src/server.js',
    url: `http://localhost:${port}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      SERVE_FRONTEND: 'true',
      AUTH_RATE_LIMIT: '1000',
    },
  },
});
