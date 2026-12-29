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

const entryUrl = (habitId, date) => `/api/v1/habits/${habitId}/entries/${date}`;
const countEntries = async () =>
  (await pool.query('SELECT count(*)::int AS n FROM habit_entries')).rows[0].n;

describe('PUT /habits/:id/entries/:date (US-03)', () => {
  it('creates one record, then updates it instead of duplicating', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);

    const first = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    expect(first.status).toBe(201);
    expect(first.body.entry).toMatchObject({
      habitId: habit.id,
      date: '2026-12-18',
      status: 'completed',
    });

    const again = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    expect(again.status).toBe(200);
    const changed = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'missed' });
    expect(changed.status).toBe(200);
    expect(changed.body.entry.id).toBe(first.body.entry.id);
    expect(await countEntries()).toBe(1);
  });

  it('stays a single record under concurrent submissions', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        agent.put(entryUrl(habit.id, '2026-12-17')).send({ status: 'completed' }),
      ),
    );
    expect(results.every((r) => [200, 201].includes(r.status))).toBe(true);
    expect(await countEntries()).toBe(1);
  });

  it('the database itself refuses duplicate (habit, date) rows', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const insert = () =>
      pool.query(
        `INSERT INTO habit_entries (habit_id, entry_date, status) VALUES ($1, '2026-12-01', 'completed')`,
        [habit.id],
      );
    await insert();
    await expect(insert()).rejects.toThrow(/habit_entries_habit_date_key/);
  });

  it.each([
    ['2026-02-30', 'INVALID_DATE'],
    ['18-12-2026', 'INVALID_DATE'],
    ['2026-12-20', 'FUTURE'],
  ])('rejects date %s with %s', async (date, code) => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent.put(entryUrl(habit.id, date)).send({ status: 'completed' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
    expect(await countEntries()).toBe(0);
  });

  it('accepts tomorrow in UTC so users ahead of UTC can track their today', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    expect(
      (await agent.put(entryUrl(habit.id, '2026-12-19')).send({ status: 'completed' })).status,
    ).toBe(201);
  });

  it('rejects unscheduled weekdays', async () => {
    const { agent } = await signedInAgent(app);
    const mwf = await createHabit(agent, { schedule: { type: 'weekdays', days: [1, 3, 5] } });
    const thursday = await agent.put(entryUrl(mwf.id, '2026-12-17')).send({ status: 'completed' });
    expect(thursday.body.error.code).toBe('NOT_SCHEDULED');
    expect(
      (await agent.put(entryUrl(mwf.id, '2026-12-16')).send({ status: 'completed' })).status,
    ).toBe(201);
  });

  it('rejects an invalid status', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'skipped' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('status');
  });

  it('refuses to track an archived habit', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await agent.post(`/api/v1/habits/${habit.id}/archive`).send({});
    const res = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    expect(res.status).toBe(409);
  });
});

describe('reflections (US-04)', () => {
  it('saves a missed status with a reflection, and edits it', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const saved = await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureReason: 'Late meeting', recoveryStrategy: 'Walk at lunch' });
    expect(saved.body.entry).toMatchObject({
      status: 'missed',
      failureReason: 'Late meeting',
      recoveryStrategy: 'Walk at lunch',
    });

    const edited = await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureReason: 'Late meeting', recoveryStrategy: 'Set an alarm' });
    expect(edited.body.entry.recoveryStrategy).toBe('Set an alarm');
    const list = await agent.get(`/api/v1/habits/${habit.id}/entries`);
    expect(list.body.entries[0].recoveryStrategy).toBe('Set an alarm');
  });

  it('saves and edits the reason category picked in the coach', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const saved = await agent.put(entryUrl(habit.id, '2026-12-18')).send({
      status: 'missed',
      failureCategory: 'no_time',
      failureReason: 'Work ran late',
      recoveryStrategy: 'Put it in my calendar',
    });
    expect(saved.body.entry).toMatchObject({
      failureCategory: 'no_time',
      failureReason: 'Work ran late',
      recoveryStrategy: 'Put it in my calendar',
    });

    const changed = await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureCategory: 'tired' });
    expect(changed.body.entry.failureCategory).toBe('tired');

    const list = await agent.get(`/api/v1/habits/${habit.id}/entries`);
    expect(list.body.entries[0].failureCategory).toBe('tired');
  });

  it('rejects an unknown reason category', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureCategory: 'lazy' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('failureCategory');
  });

  it('clears the reason category when the day becomes completed', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureCategory: 'forgot' });
    const res = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    expect(res.body.entry.failureCategory).toBeNull();
  });

  it('the database refuses a reason on a completed entry', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await expect(
      pool.query(
        `INSERT INTO habit_entries (habit_id, entry_date, status, failure_category)
         VALUES ($1, '2026-12-01', 'completed', 'tired')`,
        [habit.id],
      ),
    ).rejects.toThrow(/habit_entries_reflection_only_when_missed/);
  });

  it('records missed without any reflection', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'missed' });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      failureCategory: null,
      failureReason: null,
      recoveryStrategy: null,
    });
  });

  it('clears the reflection when the entry becomes completed', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureReason: 'Rain' });
    const res = await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    expect(res.body.entry.failureReason).toBeNull();
  });

  it('rejects reflections over the length limit', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureReason: 'x'.repeat(1001) });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('failureReason');
  });

  it('keeps entries and reflections private to their owner', async () => {
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app);
    const habit = await createHabit(owner);
    await owner
      .put(entryUrl(habit.id, '2026-12-18'))
      .send({ status: 'missed', failureReason: 'Secret reason' });

    const reads = [
      await intruder.get(`/api/v1/habits/${habit.id}/entries`),
      await intruder.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' }),
      await intruder
        .delete(entryUrl(habit.id, '2026-12-18'))
        .set('Content-Type', 'application/json'),
    ];
    for (const res of reads) {
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('Secret reason');
    }
    const tracking = await intruder.get('/api/v1/tracking/2026-12-18');
    expect(tracking.body.habits).toEqual([]);
    const entry = (await owner.get(`/api/v1/habits/${habit.id}/entries`)).body.entries[0];
    expect(entry).toMatchObject({ status: 'missed', failureReason: 'Secret reason' });
  });
});

describe('DELETE /habits/:id/entries/:date', () => {
  it('clears an entry', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await agent.put(entryUrl(habit.id, '2026-12-18')).send({ status: 'completed' });
    const del = () =>
      agent.delete(entryUrl(habit.id, '2026-12-18')).set('Content-Type', 'application/json');
    expect((await del()).status).toBe(204);
    expect((await del()).status).toBe(404);
    expect(await countEntries()).toBe(0);
  });
});

describe('GET /habits/:id/entries', () => {
  it('filters by date range and validates it', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    for (const date of ['2026-12-01', '2026-12-10', '2026-12-18']) {
      await agent.put(entryUrl(habit.id, date)).send({ status: 'completed' });
    }
    const res = await agent.get(`/api/v1/habits/${habit.id}/entries?from=2026-12-05&to=2026-12-18`);
    expect(res.body.entries.map((e) => e.date)).toEqual(['2026-12-18', '2026-12-10']);
    const bad = await agent.get(`/api/v1/habits/${habit.id}/entries?from=2026-12-18&to=2026-12-01`);
    expect(bad.status).toBe(400);
  });
});

describe('GET /tracking/:date', () => {
  it('returns active habits with entry, trackability and weekly progress', async () => {
    const { agent } = await signedInAgent(app);
    const daily = await createHabit(agent, { name: 'Daily' });
    const mwf = await createHabit(agent, {
      name: 'MWF',
      schedule: { type: 'weekdays', days: [1, 3, 5] },
    });
    const weekly = await createHabit(agent, {
      name: 'Gym',
      schedule: { type: 'times_per_week', count: 3 },
    });
    const archived = await createHabit(agent, { name: 'Old' });
    await agent.post(`/api/v1/habits/${archived.id}/archive`).send({});

    await agent
      .put(entryUrl(daily.id, '2026-12-17'))
      .send({ status: 'missed', failureReason: 'Busy' });
    await agent.put(entryUrl(weekly.id, '2026-12-14')).send({ status: 'completed' });
    await agent.put(entryUrl(weekly.id, '2026-12-16')).send({ status: 'completed' });
    await agent.put(entryUrl(weekly.id, '2026-12-11')).send({ status: 'completed' }); // previous week

    const res = await agent.get('/api/v1/tracking/2026-12-17'); // Thursday
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      date: '2026-12-17',
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
    });
    const byName = Object.fromEntries(res.body.habits.map((h) => [h.habit.name, h]));
    expect(Object.keys(byName).sort()).toEqual(['Daily', 'Gym', 'MWF']);
    expect(byName.Daily.entry).toMatchObject({ status: 'missed', failureReason: 'Busy' });
    expect(byName.Daily.trackable).toEqual({ ok: true });
    expect(byName.MWF.trackable.reason).toBe('not_scheduled');
    expect(byName.Gym.week).toEqual({ completed: 2, target: 3 });
    expect(byName.Gym.entry).toBeNull();
    expect(mwf.id).toBe(byName.MWF.habit.id);
  });

  it('validates the date', async () => {
    const { agent } = await signedInAgent(app);
    expect((await agent.get('/api/v1/tracking/yesterday')).status).toBe(400);
  });
});
