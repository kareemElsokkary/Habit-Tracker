import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, createHabit, resetData, setupDatabase, signedInAgent } from './helpers.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool);
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const track = (agent, habitId, date, status) =>
  agent.put(`/api/v1/habits/${habitId}/entries/${date}`).send({ status });
const summary = (agent, from, to) => agent.get(`/api/v1/dashboard/summary?from=${from}&to=${to}`);

describe('GET /dashboard/summary (US-05)', () => {
  it('counts completed and missed entries within the range only', async () => {
    const { agent } = await signedInAgent(app);
    const walk = await createHabit(agent, { name: 'Walk' });
    const read = await createHabit(agent, { name: 'Read' });

    await track(agent, walk.id, '2026-12-10', 'completed'); // outside range
    await track(agent, walk.id, '2026-12-12', 'completed');
    await track(agent, walk.id, '2026-12-13', 'completed');
    await track(agent, walk.id, '2026-12-14', 'missed');
    await track(agent, read.id, '2026-12-18', 'missed');
    await track(agent, read.id, '2026-12-19', 'completed'); // outside range

    const res = await summary(agent, '2026-12-12', '2026-12-18');
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ completed: 2, missed: 2, tracked: 4, completionRate: 50 });
    expect(res.body.habits).toEqual([
      {
        habitId: walk.id,
        name: 'Walk',
        isArchived: false,
        completed: 2,
        missed: 1,
        completionRate: 66.7,
      },
      {
        habitId: read.id,
        name: 'Read',
        isArchived: false,
        completed: 0,
        missed: 1,
        completionRate: 0,
      },
    ]);

    // Cross-check against the raw table.
    const { rows } = await pool.query(
      `SELECT status, count(*)::int AS n FROM habit_entries
        WHERE entry_date BETWEEN '2026-12-12' AND '2026-12-18' GROUP BY status`,
    );
    const raw = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    expect(res.body.totals.completed).toBe(raw.completed);
    expect(res.body.totals.missed).toBe(raw.missed);
  });

  it('includes archived habits only when they have entries in range', async () => {
    const { agent } = await signedInAgent(app);
    const kept = await createHabit(agent, { name: 'Kept' });
    const quiet = await createHabit(agent, { name: 'Quiet' });
    await track(agent, kept.id, '2026-12-15', 'completed');
    await agent.post(`/api/v1/habits/${kept.id}/archive`).send({});
    await agent.post(`/api/v1/habits/${quiet.id}/archive`).send({});

    const res = await summary(agent, '2026-12-01', '2026-12-18');
    expect(res.body.habits.map((h) => [h.name, h.isArchived])).toEqual([['Kept', true]]);
  });

  it('returns zero totals for a user with no records', async () => {
    const { agent } = await signedInAgent(app);
    await createHabit(agent);
    const res = await summary(agent, '2026-12-12', '2026-12-18');
    expect(res.body.totals).toEqual({ completed: 0, missed: 0, tracked: 0, completionRate: null });
    expect(res.body.habits[0]).toMatchObject({ completed: 0, missed: 0, completionRate: null });
  });

  it('only includes the current user’s records', async () => {
    const { agent: ana } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const anaHabit = await createHabit(ana);
    await track(ana, anaHabit.id, '2026-12-15', 'completed');

    const res = await summary(ben, '2026-12-01', '2026-12-18');
    expect(res.body.totals.tracked).toBe(0);
    expect(res.body.habits).toEqual([]);
  });

  it('validates the range and requires authentication', async () => {
    const { agent } = await signedInAgent(app);
    expect((await summary(agent, '2026-12-18', '2026-12-01')).status).toBe(400);
    expect((await summary(agent, '2025-01-01', '2026-12-18')).status).toBe(400);
    expect((await agent.get('/api/v1/dashboard/summary')).status).toBe(400);
    expect(
      (await request(app).get('/api/v1/dashboard/summary?from=2026-12-01&to=2026-12-18')).status,
    ).toBe(401);
  });
});
