import { defineConfig } from 'vitest/config';
// Loads TEST_DATABASE_URL etc. from the root .env if present (shell variables win).
import './src/config/loadEnv.js';

export default defineConfig({
  test: {
    environment: 'node',
    // Integration tests share one PostgreSQL test database, so run files one at a time.
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
