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

describe('authentication is required', () => {
  it.each([
    ['get', '/api/v1/habits'],
    ['post', '/api/v1/habits'],
    ['get', '/api/v1/habits/00000000-0000-4000-8000-000000000000'],
    ['patch', '/api/v1/habits/00000000-0000-4000-8000-000000000000'],
    ['post', '/api/v1/habits/00000000-0000-4000-8000-000000000000/archive'],
  ])('%s %s returns 401', async (method, url) => {
    const client = request(app);
    const res = await client[method](url).send({ name: 'x', schedule: { type: 'daily' } });
    expect(res.status).toBe(401);
  });

  it('does not create a habit for an unauthenticated request', async () => {
    await request(app)
      .post('/api/v1/habits')
      .send({ name: 'x', schedule: { type: 'daily' } });
    expect((await pool.query('SELECT count(*)::int AS n FROM habits')).rows[0].n).toBe(0);
  });
});

describe('habit CRUD', () => {
  it('creates a habit that appears in the list (US-01)', async () => {
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/v1/habits').send({
      name: '  Read 10 pages ',
      description: 'Before bed',
      schedule: { type: 'weekdays', days: [5, 1, 3] },
      targetDays: 66,
    });
    expect(res.status).toBe(201);
    expect(res.body.habit).toMatchObject({
      name: 'Read 10 pages',
      description: 'Before bed',
      schedule: { type: 'weekdays', days: [1, 3, 5] },
      targetDays: 66,
      isArchived: false,
      completedDays: 0,
    });

    const list = await agent.get('/api/v1/habits');
    expect(list.body.habits.map((h) => h.id)).toEqual([res.body.habit.id]);
  });

  it('rejects an invalid habit and creates nothing (US-01)', async () => {
    const { agent } = await signedInAgent(app);
    const res = await agent.post('/api/v1/habits').send({ name: '', schedule: { type: 'hourly' } });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('name');
    expect(res.body.error.fields).toHaveProperty('schedule');
    expect((await agent.get('/api/v1/habits')).body.habits).toHaveLength(0);
  });

  it('views and updates an owned habit (US-02)', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    expect((await agent.get(`/api/v1/habits/${habit.id}`)).body.habit.name).toBe('Morning walk');

    const res = await agent.patch(`/api/v1/habits/${habit.id}`).send({
      name: 'Evening walk',
      schedule: { type: 'times_per_week', count: 3 },
      description: '',
    });
    expect(res.status).toBe(200);
    expect(res.body.habit).toMatchObject({
      name: 'Evening walk',
      description: null,
      schedule: { type: 'times_per_week', count: 3 },
    });
    expect((await agent.get(`/api/v1/habits/${habit.id}`)).body.habit.name).toBe('Evening walk');
  });

  it('sets, changes and clears the target number of days', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    expect(habit.targetDays).toBeNull();

    const set = await agent.patch(`/api/v1/habits/${habit.id}`).send({ targetDays: 30 });
    expect(set.body.habit.targetDays).toBe(30);
    const bad = await agent.patch(`/api/v1/habits/${habit.id}`).send({ targetDays: 0 });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toHaveProperty('targetDays');
    const cleared = await agent.patch(`/api/v1/habits/${habit.id}`).send({ targetDays: null });
    expect(cleared.body.habit.targetDays).toBeNull();
  });

  it('counts completed days towards the target', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { targetDays: 5 });
    const mark = (date, status) =>
      agent.put(`/api/v1/habits/${habit.id}/entries/${date}`).send({ status });
    await mark('2026-12-15', 'completed');
    await mark('2026-12-16', 'completed');
    await mark('2026-12-17', 'missed');

    const res = await agent.get(`/api/v1/habits/${habit.id}`);
    expect(res.body.habit).toMatchObject({
      targetDays: 5,
      completedDays: 2,
      missedDays: 1,
      score: 1, // 2 done − 1 missed
    });
    const tracking = await agent.get('/api/v1/tracking/2026-12-18');
    expect(tracking.body.habits[0].habit.score).toBe(1);
  });

  it('takes 1 off the score per missed day and never goes below 0', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { targetDays: 5 });
    const mark = (date, status) =>
      agent.put(`/api/v1/habits/${habit.id}/entries/${date}`).send({ status });
    await mark('2026-12-15', 'completed');
    await mark('2026-12-16', 'missed');
    await mark('2026-12-17', 'missed');
    await mark('2026-12-18', 'missed');
    const res = await agent.get(`/api/v1/habits/${habit.id}`);
    expect(res.body.habit).toMatchObject({ completedDays: 1, missedDays: 3, score: 0 });

    // At 0 more misses change nothing, so the next done day counts in full.
    await mark('2026-12-18', 'completed');
    const after = await agent.get(`/api/v1/habits/${habit.id}`);
    expect(after.body.habit.score).toBe(1);
  });

  it('takes 1 off for a miss on an earlier day too', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { targetDays: 9 });
    const url = `/api/v1/habits/${habit.id}`;
    const mark = async (date, body) => {
      await agent.put(`${url}/entries/${date}`).send(body);
      const { score } = (await agent.get(url)).body.habit;
      const climbs = (await agent.get('/api/v1/climb')).body.climbs;
      expect(climbs[0].score).toBe(score); // the climb agrees
      return score;
    };
    expect(await mark('2026-12-17', { status: 'completed' })).toBe(1);
    expect(await mark('2026-12-18', { status: 'completed' })).toBe(2);
    expect(await mark('2026-12-14', { status: 'missed' })).toBe(1);
    expect(await mark('2026-12-13', { status: 'missed' })).toBe(0);
    expect(await mark('2026-12-12', { status: 'missed' })).toBe(0);
    expect(await mark('2026-12-11', { status: 'completed' })).toBe(1);
    // Writing a reflection doesn't move the day in the count.
    expect(await mark('2026-12-14', { status: 'missed', failureReason: 'Rain' })).toBe(1);
  });

  it('rejects invalid updates without changing the habit', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent.patch(`/api/v1/habits/${habit.id}`).send({ name: ' ' });
    expect(res.status).toBe(400);
    expect((await agent.get(`/api/v1/habits/${habit.id}`)).body.habit.name).toBe('Morning walk');
  });

  it('archives a habit and hides it from the default list', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const res = await agent.post(`/api/v1/habits/${habit.id}/archive`).send({});
    expect(res.status).toBe(200);
    expect(res.body.habit.isArchived).toBe(true);
    expect((await agent.get('/api/v1/habits')).body.habits).toHaveLength(0);
    const all = await agent.get('/api/v1/habits?includeArchived=true');
    expect(all.body.habits).toHaveLength(1);
  });

  it('does not allow two active habits with the same name', async () => {
    const { agent } = await signedInAgent(app);
    const create = (name) =>
      agent.post('/api/v1/habits').send({ name, schedule: { type: 'daily' }, targetDays: 1 });
    const walk = (await create('Morning walk')).body.habit;
    const dup = await create('  morning   WALK ');
    expect(dup.status).toBe(409);
    expect(dup.body.error.fields.name).toMatch(/already have “Morning walk”/);

    // Two at the same moment: only one is created.
    const both = await Promise.all([create('Read'), create('Read')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);

    // Renaming follows the same rule; keeping or re-casing its own name is fine.
    const url = `/api/v1/habits/${walk.id}`;
    expect((await agent.patch(url).send({ name: 'read' })).status).toBe(409);
    expect((await agent.patch(url).send({ name: 'Morning Walk' })).status).toBe(200);

    // An achieved habit keeps its name; an archived one frees it.
    await agent.put(`${url}/entries/2026-12-18`).send({ status: 'completed' });
    expect((await create('Morning walk')).body.error.fields.name).toMatch(/another round/);
    await agent.post(`${url}/archive`).send({});
    expect((await create('Morning walk')).status).toBe(201);

    // Other people can use the same names.
    const other = await signedInAgent(app);
    await createHabit(other.agent, { name: 'Read' });
  });

  it('keeps the goals of a habit until they are changed', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { details: { goals: ['Be healthier'] } });
    expect(habit.details).toEqual({ goals: ['Be healthier'] });
    const url = `/api/v1/habits/${habit.id}`;
    const renamed = await agent.patch(url).send({ name: 'Evening walk' });
    expect(renamed.body.habit.details).toEqual({ goals: ['Be healthier'] });
    const changed = await agent.patch(url).send({ details: { goals: ['Sleep better'] } });
    expect(changed.body.habit.details).toEqual({ goals: ['Sleep better'] });
  });

  it('deletes a habit for good, with its days, but never someone else’s', async () => {
    const { agent } = await signedInAgent(app);
    const { agent: ben } = await signedInAgent(app);
    const habit = await createHabit(agent, { name: 'Walk' });
    const kept = await createHabit(agent, { name: 'Read' });
    const solution = await createHabit(agent, { name: 'Shoes ready', solutionFor: habit.id });
    const url = `/api/v1/habits/${habit.id}`;
    const del = (who, path) => who.delete(path).set('Content-Type', 'application/json');
    await agent.put(`${url}/entries/2026-12-17`).send({ status: 'completed' });
    await agent.put(`/api/v1/habits/${kept.id}/entries/2026-12-17`).send({ status: 'completed' });

    expect((await del(ben, url)).status).toBe(404);
    expect((await agent.get(url)).status).toBe(200);

    expect((await del(agent, url)).status).toBe(204);
    expect((await agent.get(url)).status).toBe(404);
    expect((await del(agent, url)).status).toBe(404);
    expect((await del(agent, '/api/v1/habits/nope')).status).toBe(404);
    const record = (await agent.get('/api/v1/record')).body;
    expect(record.entries.map((e) => e.habitName)).toEqual(['Read']);
    // Its solution stays as a habit of its own, and the name is free again.
    const left = (await agent.get(`/api/v1/habits/${solution.id}`)).body.habit;
    expect(left.solutionFor).toBeNull();
    await createHabit(agent, { name: 'Walk' });
  });

  it('returns 404 for malformed habit ids', async () => {
    const { agent } = await signedInAgent(app);
    expect((await agent.get('/api/v1/habits/not-a-uuid')).status).toBe(404);
  });
});

describe('ownership (US-02)', () => {
  it('denies access to another user’s habit without revealing it', async () => {
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app);
    const habit = await createHabit(owner, { name: 'Private habit' });

    const responses = [
      await intruder.get(`/api/v1/habits/${habit.id}`),
      await intruder.patch(`/api/v1/habits/${habit.id}`).send({ name: 'Hacked' }),
      await intruder.post(`/api/v1/habits/${habit.id}/archive`).send({}),
    ];
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('Private habit');
    }
    // A random id produces the identical response, so existence is not leaked.
    const missing = await intruder.get('/api/v1/habits/00000000-0000-4000-8000-000000000000');
    expect(missing.body).toEqual(responses[0].body);

    expect((await intruder.get('/api/v1/habits')).body.habits).toHaveLength(0);
    const unchanged = await owner.get(`/api/v1/habits/${habit.id}`);
    expect(unchanged.body.habit).toMatchObject({ name: 'Private habit', isArchived: false });
  });
});
