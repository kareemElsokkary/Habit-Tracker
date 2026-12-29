import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, createHabit, resetData, setupDatabase, signedInAgent } from './helpers.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool); // server clock: 2026-12-18
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const mark = (agent, id, date, status) =>
  agent.put(`/api/v1/habits/${id}/entries/${date}`).send({ status });
const climbOf = (res, id) => res.body.climbs.find((c) => c.habitId === id);

describe('GET /climb', () => {
  it('gives each habit its own climb: a step up per done day, a step down per miss', async () => {
    const { agent } = await signedInAgent(app);
    const walk = await createHabit(agent, { name: 'Walk' });
    const read = await createHabit(agent, { name: 'Read' });
    await mark(agent, walk.id, '2026-12-15', 'missed');
    await mark(agent, walk.id, '2026-12-16', 'completed');
    await mark(agent, walk.id, '2026-12-17', 'completed');
    await mark(agent, read.id, '2026-12-16', 'completed');
    await mark(agent, read.id, '2026-12-17', 'missed');

    const res = await agent.get('/api/v1/climb');
    expect(res.status).toBe(200);
    expect(res.body.climbs.map((c) => c.name)).toEqual(['Walk', 'Read']);
    expect(climbOf(res, walk.id)).toMatchObject({ score: 2, done: 2, missed: 1, level: 1 });
    expect(climbOf(res, read.id)).toMatchObject({ score: 0, stepInLevel: 0, lastMissed: true });
    expect(climbOf(res, read.id).awards.firstSpark).toBe('2026-12-16');

    // Undoing a miss takes that habit's climber back up.
    const undo = await agent
      .delete(`/api/v1/habits/${read.id}/entries/2026-12-17`)
      .set('Content-Type', 'application/json');
    expect(undo.status).toBe(204);
    expect(climbOf(await agent.get('/api/v1/climb'), read.id).score).toBe(1);
  });

  it('uses the target days for the levels and the top, with award dates', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { name: 'Stretch', targetDays: 4 });
    for (const date of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']) {
      await mark(agent, habit.id, date, 'completed');
    }
    const c = climbOf(await agent.get('/api/v1/climb'), habit.id);
    // The 4th day reaches the target: achieved, waiting at the top.
    expect(c).toMatchObject({
      targetDays: 4,
      levels: 1,
      stepsInLevel: 4,
      stepInLevel: 4,
      achieved: true,
      round: 1,
      completions: ['2026-12-17'],
      achievedOn: '2026-12-17',
    });
    expect(c.awards.completed).toBe('2026-12-17');

    // Half of the target in round 1 earned the halfway award on the 2nd day.
    await agent
      .delete(`/api/v1/habits/${habit.id}/entries/2026-12-17`)
      .set('Content-Type', 'application/json');
    const before = climbOf(await agent.get('/api/v1/climb'), habit.id);
    expect(before).toMatchObject({ round: 1, score: 3, achieved: false, achievedOn: null });
    expect(before.awards).toEqual({
      firstSpark: '2026-12-14',
      halfway: '2026-12-15',
      eighty: null,
      completed: null,
    });
  });

  it('includes new habits at the bottom and leaves out plans and archived habits', async () => {
    const { agent } = await signedInAgent(app);
    const fresh = await createHabit(agent, { name: 'Fresh' });
    const old = await createHabit(agent, { name: 'Old' });
    await agent.post(`/api/v1/habits/${old.id}/archive`).send({});
    await agent.post('/api/v1/habits').send({
      kind: 'plan',
      name: 'Move house',
      schedule: { type: 'once' },
      details: { category: 'home', startDate: '2026-12-18' },
      items: [{ title: 'Pack' }],
    });
    const res = await agent.get('/api/v1/climb');
    expect(res.body.climbs).toHaveLength(1);
    expect(climbOf(res, fresh.id)).toMatchObject({ score: 0, level: 1, stepInLevel: 0 });
  });

  it('only shows the signed-in user’s own habits', async () => {
    const owner = await signedInAgent(app);
    const habit = await createHabit(owner.agent);
    await mark(owner.agent, habit.id, '2026-12-17', 'completed');
    const other = await signedInAgent(app);
    expect((await other.agent.get('/api/v1/climb')).body.climbs).toEqual([]);
    expect((await request(app).get('/api/v1/climb')).status).toBe(401);
  });
});

describe('achieved habits', () => {
  const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16'];
  const achieve = async (agent, overrides = {}) => {
    const habit = await createHabit(agent, { name: 'Walk', targetDays: 3, ...overrides });
    for (const date of DAYS) await mark(agent, habit.id, date, 'completed');
    return habit;
  };
  const get = async (agent, id) => (await agent.get(`/api/v1/habits/${id}`)).body.habit;
  const tracked = async (agent, date) =>
    (await agent.get(`/api/v1/tracking/${date}`)).body.habits.map((h) => h.habit.name);

  it('cannot be recorded and leave the daily list until another round is taken', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await achieve(agent, { steps: ['Shoes on'] });
    expect(await get(agent, habit.id)).toMatchObject({ achieved: true, score: 3 });

    for (const status of ['completed', 'missed']) {
      const res = await mark(agent, habit.id, '2026-12-17', status);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ACHIEVED');
    }
    const step = await agent
      .put(`/api/v1/habits/${habit.id}/steps/${habit.steps[0].id}/checks/2026-12-17`)
      .send({});
    expect(step.status).toBe(409);
    const earlier = await agent
      .delete(`/api/v1/habits/${habit.id}/entries/2026-12-14`)
      .set('Content-Type', 'application/json');
    expect(earlier.status).toBe(409);
    expect(await tracked(agent, '2026-12-17')).toEqual([]);
    expect(await tracked(agent, '2026-12-16')).toEqual(['Walk']);

    const again = await agent.post(`/api/v1/habits/${habit.id}/rounds`).send({});
    expect(again.status).toBe(200);
    expect(again.body.habit).toMatchObject({ achieved: false, score: 0 });
    expect(await tracked(agent, '2026-12-17')).toEqual(['Walk']);
    expect((await mark(agent, habit.id, '2026-12-17', 'completed')).status).toBe(201);
    expect(climbOf(await agent.get('/api/v1/climb'), habit.id)).toMatchObject({
      round: 2,
      score: 1,
      completions: ['2026-12-16'],
    });
    expect((await get(agent, habit.id)).score).toBe(1);

    // Only an achieved habit can start a round.
    expect((await agent.post(`/api/v1/habits/${habit.id}/rounds`).send({})).status).toBe(409);
  });

  it('go back to the challenges when the day that reached the goal is undone or missed', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await achieve(agent);
    await mark(agent, habit.id, '2026-12-16', 'missed');
    expect(await get(agent, habit.id)).toMatchObject({
      achieved: false,
      score: 1,
      completions: [],
    });
  });

  it('go on from the days already done when the target is raised', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { name: 'Walk', targetDays: 2 });
    await mark(agent, habit.id, '2026-12-14', 'completed');
    await mark(agent, habit.id, '2026-12-15', 'completed');
    const url = `/api/v1/habits/${habit.id}`;
    // The new target must be bigger than the one reached.
    for (const targetDays of [1, null]) {
      const res = await agent.patch(url).send({ targetDays });
      expect(res.status).toBe(400);
      expect(res.body.error.fields.targetDays).toMatch(/bigger target/);
    }
    const same = await agent.patch(url).send({ description: 'x', targetDays: 2 });
    expect(same.body.habit).toMatchObject({ achieved: true, targetDays: 2 });

    // 10 − 2 = 8 days to go.
    const bigger = await agent.patch(url).send({ targetDays: 10 });
    expect(bigger.body.habit).toMatchObject({ achieved: false, score: 2, targetDays: 10 });
    await mark(agent, habit.id, '2026-12-16', 'completed');
    expect(climbOf(await agent.get('/api/v1/climb'), habit.id)).toMatchObject({
      targetDays: 10,
      round: 1,
      level: 1,
      score: 3,
      completions: [],
    });
  });

  it('are cleared from the calendar when completed; new rounds start it afresh', async () => {
    const { agent } = await signedInAgent(app);
    const other = await createHabit(agent, { name: 'Read' });
    await mark(agent, other.id, '2026-12-14', 'completed');
    const total = async () => (await agent.get('/api/v1/calendar/2026-12')).body.totals.completed;
    const habit = await createHabit(agent, { name: 'Walk', targetDays: 3 });
    await mark(agent, habit.id, '2026-12-14', 'completed');
    await mark(agent, habit.id, '2026-12-15', 'completed');
    expect(await total()).toBe(3);
    await mark(agent, habit.id, '2026-12-16', 'completed');
    expect(await total()).toBe(1); // only the other habit is left

    await agent.post(`/api/v1/habits/${habit.id}/rounds`).send({});
    expect(await total()).toBe(1);
    await mark(agent, habit.id, '2026-12-17', 'completed');
    expect(await total()).toBe(2);
    // Nothing is deleted: the habit's own history has every day.
    const history = await agent.get(`/api/v1/habits/${habit.id}/entries`);
    expect(history.body.entries).toHaveLength(4);
  });

  it('cannot be taken again by someone else', async () => {
    const owner = await signedInAgent(app);
    const habit = await achieve(owner.agent);
    const other = await signedInAgent(app);
    expect((await other.agent.post(`/api/v1/habits/${habit.id}/rounds`).send({})).status).toBe(404);
    expect((await get(owner.agent, habit.id)).achieved).toBe(true);
  });

  it('are found by the migration for habits recorded before this change', async () => {
    const { agent } = await signedInAgent(app);
    const old = await achieve(agent);
    const raised = await achieve(agent, { name: 'Raised' });
    const going = await createHabit(agent, { name: 'Going', targetDays: 9 });
    await mark(agent, going.id, '2026-12-16', 'completed');
    await pool.query(`UPDATE habits SET achieved = false`);
    await pool.query(`UPDATE habits SET completions = '[]' WHERE id = $1`, [old.id]);
    await pool.query(`UPDATE habits SET target_days = 8 WHERE id = $1`, [raised.id]);
    const file = new URL('../../../database/migrations/008_habit_achieved.sql', import.meta.url);
    await pool.query(await readFile(file, 'utf8'));
    expect(await get(agent, old.id)).toMatchObject({ achieved: true, completions: ['2026-12-16'] });
    expect(await get(agent, raised.id)).toMatchObject({ achieved: false, score: 0 });
    expect(await get(agent, going.id)).toMatchObject({ achieved: false, completions: [] });
  });

  it('count every day recorded in the new round, and keep the finished round', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await achieve(agent);
    const climb = async () => climbOf(await agent.get('/api/v1/climb'), habit.id);
    await agent.post(`/api/v1/habits/${habit.id}/rounds`).send({});
    expect(await climb()).toMatchObject({ round: 2, score: 0 });

    // A day before the finish counts too.
    await mark(agent, habit.id, '2026-12-12', 'completed');
    expect(await climb()).toMatchObject({ round: 2, score: 1, stepInLevel: 1 });
    expect((await get(agent, habit.id)).score).toBe(1);
    await mark(agent, habit.id, '2026-12-17', 'missed');
    expect(await climb()).toMatchObject({ score: 0 });

    // Round 1's days can't be changed or cleared any more.
    expect((await mark(agent, habit.id, '2026-12-16', 'missed')).body.error.code).toBe(
      'PAST_ROUND',
    );
    const clear = await agent
      .delete(`/api/v1/habits/${habit.id}/entries/2026-12-16`)
      .set('Content-Type', 'application/json');
    expect(clear.status).toBe(409);
    expect(await climb()).toMatchObject({ round: 2, score: 0 });

    await mark(agent, habit.id, '2026-12-17', 'completed');
    await mark(agent, habit.id, '2026-12-11', 'completed');
    expect(await climb()).toMatchObject({ achieved: true, round: 2, score: 3 });
    // The day marked last finished round 2. Undoing it reopens round 2, not round 1.
    await mark(agent, habit.id, '2026-12-11', 'missed');
    expect(await climb()).toMatchObject({ achieved: false, round: 2, score: 1 });
  });

  it('start at 0 even when more days than the target were recorded', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { name: 'Read' });
    for (const d of ['12', '13', '14', '15', '16']) {
      await mark(agent, habit.id, `2026-12-${d}`, 'completed');
    }
    const url = `/api/v1/habits/${habit.id}`;
    expect((await agent.patch(url).send({ targetDays: 3 })).body.habit.achieved).toBe(true);
    expect((await agent.post(`${url}/rounds`).send({})).body.habit).toMatchObject({
      achieved: false,
      round: 2,
      score: 0,
    });
  });

  it('get their counts repaired by the migration', async () => {
    const { agent } = await signedInAgent(app);
    const again = (h) => agent.post(`/api/v1/habits/${h.id}/rounds`).send({});
    // Taken again, then an earlier day recorded: that day was not counted.
    const missedOut = await achieve(agent, { name: 'Not counted' });
    await again(missedOut);
    await mark(agent, missedOut.id, '2026-12-12', 'completed');
    // Achieved long ago with an extra day, taken again: started at 1 instead of 0.
    const headStart = await achieve(agent, { name: 'Head start' });
    await pool.query(
      `INSERT INTO habit_entries (habit_id, entry_date, status) VALUES ($1, '2026-12-17', 'completed')`,
      [headStart.id],
    );
    await pool.query(`UPDATE habit_entries SET created_at = '2020-01-01' WHERE habit_id = $1`, [
      headStart.id,
    ]);
    await again(headStart);
    const waiting = await achieve(agent, { name: 'Waiting' });

    await pool.query('UPDATE habit_entries SET round = 1');
    const file = new URL('../../../database/migrations/009_entry_round.sql', import.meta.url);
    await pool.query(await readFile(file, 'utf8'));
    expect(await get(agent, missedOut.id)).toMatchObject({ round: 2, score: 1 });
    expect(await get(agent, headStart.id)).toMatchObject({ round: 2, score: 0 });
    expect(await get(agent, waiting.id)).toMatchObject({ round: 1, achieved: true, score: 3 });
  });
});
