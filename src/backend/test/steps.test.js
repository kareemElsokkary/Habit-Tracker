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

const checkUrl = (habitId, stepId, date) =>
  `/api/v1/habits/${habitId}/steps/${stepId}/checks/${date}`;
const titles = (habit) => habit.steps.map((s) => s.title);

describe('habit steps', () => {
  it('saves steps in order when creating a habit and returns them everywhere', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, {
      name: 'Run',
      steps: [{ title: 'Warm up' }, { title: '  ' }, 'Run', { title: 'Stretch' }],
    });
    expect(titles(habit)).toEqual(['Warm up', 'Run', 'Stretch']);
    expect(habit.steps.every((s) => typeof s.id === 'string')).toBe(true);

    expect(titles((await agent.get(`/api/v1/habits/${habit.id}`)).body.habit)).toEqual(
      titles(habit),
    );
    expect(titles((await agent.get('/api/v1/habits')).body.habits[0])).toEqual(titles(habit));
    const plain = await createHabit(agent, { name: 'No steps' });
    expect(plain.steps).toEqual([]);
  });

  it('replaces steps on edit, keeping ids (and ticks) of steps that stay', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { steps: ['A', 'B', 'C'] });
    const [a, b, c] = habit.steps;
    await agent.put(checkUrl(habit.id, a.id, '2026-12-18')).send({});
    await agent.put(checkUrl(habit.id, c.id, '2026-12-18')).send({});

    const res = await agent.patch(`/api/v1/habits/${habit.id}`).send({
      steps: [{ id: c.id, title: 'C renamed' }, { id: a.id, title: 'A' }, { title: 'D' }],
    });
    expect(res.status).toBe(200);
    expect(titles(res.body.habit)).toEqual(['C renamed', 'A', 'D']);
    expect(res.body.habit.steps[0].id).toBe(c.id);
    expect(res.body.habit.steps.some((s) => s.id === b.id)).toBe(false);

    const tracking = await agent.get('/api/v1/tracking/2026-12-18');
    expect(tracking.body.habits[0].checkedStepIds.sort()).toEqual([a.id, c.id].sort());
  });

  it('leaves steps alone when an edit does not mention them, and can clear them', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { steps: ['A', 'B'] });
    const renamed = await agent.patch(`/api/v1/habits/${habit.id}`).send({ name: 'New name' });
    expect(titles(renamed.body.habit)).toEqual(['A', 'B']);
    const onlySteps = await agent.patch(`/api/v1/habits/${habit.id}`).send({ steps: ['Z'] });
    expect(onlySteps.status).toBe(200);
    expect(titles(onlySteps.body.habit)).toEqual(['Z']);
    const cleared = await agent.patch(`/api/v1/habits/${habit.id}`).send({ steps: [] });
    expect(cleared.body.habit.steps).toEqual([]);
  });

  it('rejects invalid steps without saving anything', async () => {
    const { agent } = await signedInAgent(app);
    const tooMany = await agent.post('/api/v1/habits').send({
      name: 'X',
      schedule: { type: 'daily' },
      steps: Array.from({ length: 11 }, (_, i) => `Step ${i}`),
    });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.fields).toHaveProperty('steps');
    const tooLong = await agent
      .post('/api/v1/habits')
      .send({ name: 'X', schedule: { type: 'daily' }, steps: ['x'.repeat(101)] });
    expect(tooLong.status).toBe(400);
    expect((await pool.query('SELECT count(*)::int AS n FROM habits')).rows[0].n).toBe(0);
  });

  it('cannot take over another habit’s step by sending its id', async () => {
    const { agent } = await signedInAgent(app);
    const one = await createHabit(agent, { name: 'One', steps: ['Mine'] });
    const two = await createHabit(agent, { name: 'Two', steps: ['Other'] });
    const res = await agent
      .patch(`/api/v1/habits/${two.id}`)
      .send({ steps: [{ id: one.steps[0].id, title: 'Stolen' }] });
    expect(titles(res.body.habit)).toEqual(['Stolen']);
    expect(res.body.habit.steps[0].id).not.toBe(one.steps[0].id);
    expect(titles((await agent.get(`/api/v1/habits/${one.id}`)).body.habit)).toEqual(['Mine']);
  });
});

describe('ticking steps', () => {
  it('ticks and unticks a step for a day and shows it in tracking', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, { steps: ['A', 'B'] });
    const [a] = habit.steps;

    const tick = await agent.put(checkUrl(habit.id, a.id, '2026-12-18')).send({});
    expect(tick.status).toBe(200);
    expect(tick.body).toEqual({ stepId: a.id, date: '2026-12-18', checked: true });
    expect((await agent.put(checkUrl(habit.id, a.id, '2026-12-18')).send({})).status).toBe(200); // idempotent

    let tracking = await agent.get('/api/v1/tracking/2026-12-18');
    expect(tracking.body.habits[0].checkedStepIds).toEqual([a.id]);
    expect((await agent.get('/api/v1/tracking/2026-12-17')).body.habits[0].checkedStepIds).toEqual(
      [],
    );

    const untick = await agent
      .delete(checkUrl(habit.id, a.id, '2026-12-18'))
      .set('Content-Type', 'application/json');
    expect(untick.body.checked).toBe(false);
    tracking = await agent.get('/api/v1/tracking/2026-12-18');
    expect(tracking.body.habits[0].checkedStepIds).toEqual([]);
  });

  it('applies the same date rules as tracking the habit', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent, {
      schedule: { type: 'weekdays', days: [1, 3, 5] },
      steps: ['A'],
    });
    const [a] = habit.steps;
    expect((await agent.put(checkUrl(habit.id, a.id, '2026-12-25')).send({})).body.error.code).toBe(
      'FUTURE',
    );
    expect((await agent.put(checkUrl(habit.id, a.id, '2026-12-17')).send({})).body.error.code).toBe(
      'NOT_SCHEDULED',
    );
    await agent.post(`/api/v1/habits/${habit.id}/archive`).send({});
    expect((await agent.put(checkUrl(habit.id, a.id, '2026-12-18')).send({})).status).toBe(409);
  });

  it('keeps steps private and rejects steps of another habit', async () => {
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app);
    const habit = await createHabit(owner, { steps: ['Secret step'] });
    const other = await createHabit(owner, { name: 'Other', steps: ['X'] });
    const [step] = habit.steps;

    const res = await intruder.put(checkUrl(habit.id, step.id, '2026-12-18')).send({});
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('Secret step');
    expect((await owner.put(checkUrl(other.id, step.id, '2026-12-18')).send({})).status).toBe(404);
    expect((await owner.put(checkUrl(habit.id, 'not-a-uuid', '2026-12-18')).send({})).status).toBe(
      404,
    );
    expect((await pool.query('SELECT count(*)::int AS n FROM step_checks')).rows[0].n).toBe(0);
  });
});
