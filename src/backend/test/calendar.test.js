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

describe('GET /calendar/:month', () => {
  it('returns every day of the month with done/missed counts and totals', async () => {
    const { agent } = await signedInAgent(app);
    const walk = await createHabit(agent, { name: 'Walk' });
    const read = await createHabit(agent, { name: 'Read' });
    await track(agent, walk.id, '2026-12-01', 'completed');
    await track(agent, read.id, '2026-12-01', 'missed');
    await track(agent, walk.id, '2026-12-02', 'completed');
    await track(agent, read.id, '2026-12-02', 'completed');
    await track(agent, walk.id, '2026-12-03', 'missed');
    await track(agent, walk.id, '2026-11-30', 'completed'); // other month

    const res = await agent.get('/api/v1/calendar/2026-12');
    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2026-12');
    expect(res.body.days).toHaveLength(31);
    expect(res.body.days.slice(0, 4)).toEqual([
      { date: '2026-12-01', completed: 1, missed: 1 },
      { date: '2026-12-02', completed: 2, missed: 0 },
      { date: '2026-12-03', completed: 0, missed: 1 },
      { date: '2026-12-04', completed: 0, missed: 0 },
    ]);
    expect(res.body.totals).toEqual({ completed: 3, missed: 2, tracked: 5, completionRate: 60 });
  });

  it('keeps entries of archived habits in the history', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    await track(agent, habit.id, '2026-12-10', 'completed');
    await agent.post(`/api/v1/habits/${habit.id}/archive`).send({});
    const res = await agent.get('/api/v1/calendar/2026-12');
    expect(res.body.totals.completed).toBe(1);
  });

  it('only counts the current user’s entries', async () => {
    const { agent: ana } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const habit = await createHabit(ana);
    await track(ana, habit.id, '2026-12-10', 'completed');
    const res = await ben.get('/api/v1/calendar/2026-12');
    expect(res.body.totals).toEqual({ completed: 0, missed: 0, tracked: 0, completionRate: null });
    expect(res.body.days.every((d) => d.completed === 0 && d.missed === 0)).toBe(true);
  });

  it('validates the month and requires authentication', async () => {
    const { agent } = await signedInAgent(app);
    for (const bad of ['2026-13', '2026-1', 'december']) {
      const res = await agent.get(`/api/v1/calendar/${bad}`);
      expect(res.status).toBe(400);
      expect(res.body.error.fields).toHaveProperty('month');
    }
    expect((await request(app).get('/api/v1/calendar/2026-12')).status).toBe(401);
  });
});

describe('resetting the calendar', () => {
  const totals = async (agent) => (await agent.get('/api/v1/calendar/2026-12')).body.totals;

  it('empties it, keeps the record and score, and can be undone', async () => {
    const { agent } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const walk = await createHabit(agent, { name: 'Walk' });
    const other = await createHabit(ben, { name: 'Other' });
    await track(agent, walk.id, '2026-12-01', 'completed');
    await track(agent, walk.id, '2026-12-02', 'completed');
    await track(ben, other.id, '2026-12-01', 'completed');

    expect((await agent.post('/api/v1/calendar/reset').send({})).status).toBe(204);
    const res = await agent.get('/api/v1/calendar/2026-12');
    expect(res.body.totals.tracked).toBe(0);
    expect(res.body.resetAt).toBeTruthy();
    expect((await agent.get(`/api/v1/habits/${walk.id}`)).body.habit.score).toBe(2);
    expect((await agent.get('/api/v1/record')).body.total).toBe(2);
    expect((await totals(ben)).completed).toBe(1); // only your own calendar

    // The next day you record shows up again.
    await track(agent, walk.id, '2026-12-03', 'missed');
    expect(await totals(agent)).toMatchObject({ completed: 0, missed: 1 });

    const undo = await agent
      .delete('/api/v1/calendar/reset')
      .set('Content-Type', 'application/json');
    expect(undo.status).toBe(204);
    expect(await totals(agent)).toMatchObject({ completed: 2, missed: 1 });
  });

  it('requires authentication', async () => {
    expect((await request(app).post('/api/v1/calendar/reset').send({})).status).toBe(401);
  });
});

describe('GET /record', () => {
  it('lists everything recorded, newest first, by page and status', async () => {
    const { agent } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const walk = await createHabit(agent, { name: 'Walk' });
    for (let d = 1; d <= 17; d += 1) {
      const day = String(d).padStart(2, '0');
      await track(agent, walk.id, `2026-12-${day}`, d === 17 ? 'missed' : 'completed');
      await track(agent, walk.id, `2026-11-${day}`, 'completed');
    }
    const first = (await agent.get('/api/v1/record')).body;
    expect(first.total).toBe(34);
    expect(first.entries).toHaveLength(30);
    expect(first.entries[0]).toMatchObject({
      date: '2026-12-17',
      status: 'missed',
      habitName: 'Walk',
      kind: 'habit',
      amount: null,
    });
    const second = (await agent.get('/api/v1/record?offset=30')).body;
    expect(second.entries.map((e) => e.date)).toEqual([
      '2026-11-04',
      '2026-11-03',
      '2026-11-02',
      '2026-11-01',
    ]);
    expect((await agent.get('/api/v1/record?status=missed')).body.total).toBe(1);
    expect((await ben.get('/api/v1/record')).body).toEqual({ total: 0, entries: [] });
    expect((await agent.get('/api/v1/record?status=x&offset=-1')).status).toBe(400);
    expect((await request(app).get('/api/v1/record')).status).toBe(401);
  });
});

describe('GET /missed', () => {
  it('lists habits whose last marked day was missed, with the reason and solution', async () => {
    const { agent } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const missed = async (who = agent) => (await who.get('/api/v1/missed')).body.missed;
    const walk = await createHabit(agent, { name: 'Walk' });
    const read = await createHabit(agent, { name: 'Read' });
    const gym = await createHabit(agent, { name: 'Gym' });
    await track(agent, walk.id, '2026-12-01', 'completed');
    await agent.put(`/api/v1/habits/${walk.id}/entries/2026-12-02`).send({
      status: 'missed',
      failureCategory: 'forgot',
      failureReason: 'Busy evening',
    });
    await track(agent, read.id, '2026-12-01', 'missed');
    await track(agent, gym.id, '2026-12-01', 'missed');
    await track(agent, gym.id, '2026-12-02', 'completed'); // overcome

    expect((await missed()).map((m) => m.habit.name)).toEqual(['Read', 'Walk']);
    expect((await missed())[1]).toMatchObject({
      entry: { date: '2026-12-02', failureCategory: 'forgot', failureReason: 'Busy evening' },
      solution: null,
    });
    expect(await missed(ben)).toEqual([]);

    // Doing the solution as often as planned takes the habit off the list.
    const names = async () => (await missed()).map((m) => m.habit.name);
    const solution = { name: 'Set an alarm', solutionFor: walk.id, targetDays: 2 };
    const alarm = await createHabit(agent, solution);
    expect((await missed())[1].solution).toMatchObject({ name: 'Set an alarm' });
    await track(agent, alarm.id, '2026-12-03', 'completed');
    expect(await names()).toEqual(['Read', 'Walk']);
    await track(agent, alarm.id, '2026-12-04', 'completed');
    expect(await names()).toEqual(['Read']);
    // Undoing it brings the habit back, and so does a new miss.
    await track(agent, alarm.id, '2026-12-04', 'missed');
    expect(await names()).toEqual(['Set an alarm', 'Read', 'Walk']); // the solution was missed too
    await track(agent, alarm.id, '2026-12-05', 'completed');
    await track(agent, alarm.id, '2026-12-06', 'completed');
    expect(await names()).toEqual(['Read']);
    await track(agent, walk.id, '2026-12-07', 'missed');
    expect(await names()).toEqual(['Walk', 'Read']);

    await track(agent, walk.id, '2026-12-08', 'completed');
    expect(await names()).toEqual(['Read']);
    expect((await request(app).get('/api/v1/missed')).status).toBe(401);
  });
});
