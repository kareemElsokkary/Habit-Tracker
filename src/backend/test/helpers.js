import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db/pool.js';
import { migrate } from '../src/db/migrate.js';

// Fixed clock: Friday 18 Dec 2026, midday UTC. Latest trackable date is 2026-12-19.
export const NOW = new Date('2026-12-18T12:00:00Z');

export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Point it at an empty PostgreSQL database used only for tests (see README).',
    );
  }
  return url;
}

export async function setupDatabase() {
  const pool = createPool(testDatabaseUrl());
  // Rebuild the schema from migrations so tests also prove migrations work on a clean database.
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool, { log: () => {} });
  return pool;
}

export async function resetData(pool) {
  await pool.query(
    'TRUNCATE users, sessions, habits, habit_entries, habit_steps, step_checks, reduce_logs, plan_items CASCADE',
  );
}

export function buildApp(pool, overrides = {}) {
  return createApp({
    db: pool,
    now: () => NOW,
    config: {
      sessionTtlDays: 14,
      cookieSecure: false,
      authRateLimit: 1000,
      staticDir: null,
      ...overrides,
    },
  });
}

let counter = 0;
/** Registers a fresh user and returns a cookie-keeping supertest agent. */
export async function signedInAgent(app, email = `user${++counter}@example.com`) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send({ email, password: 'correct horse' });
  if (res.status !== 201)
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.user };
}

export async function createHabit(agent, overrides = {}) {
  const res = await agent
    .post('/api/v1/habits')
    .send({ name: 'Morning walk', schedule: { type: 'daily' }, ...overrides });
  if (res.status !== 201)
    throw new Error(`create habit failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.habit;
}
