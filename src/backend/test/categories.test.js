import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, resetData, setupDatabase, signedInAgent } from './helpers.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool); // server clock: 2026-12-18
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const create = async (agent, body) => {
  const res = await agent.post('/api/v1/habits').send(body);
  if (res.status !== 201) throw new Error(`${res.status} ${JSON.stringify(res.body)}`);
  return res.body.habit;
};
const day = (agent, date) => agent.get(`/api/v1/tracking/${date}`);
const itemFor = (res, id) => res.body.habits.find((h) => h.habit.id === id);
const mark = (agent, id, date, status) =>
  agent.put(`/api/v1/habits/${id}/entries/${date}`).send({ status });

describe('categories', () => {
  it('defaults to a plain habit and keeps the category fixed', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, { name: 'Walk', schedule: { type: 'daily' } });
    expect(habit).toMatchObject({ kind: 'habit', details: {} });
    const res = await agent.patch(`/api/v1/habits/${habit.id}`).send({ kind: 'plan' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('kind');
  });

  it('rejects invalid category details', async () => {
    const { agent } = await signedInAgent(app);
    const res = await agent
      .post('/api/v1/habits')
      .send({ kind: 'reduce', name: 'Coffee', details: { unit: 'cups', start: 3, target: 5 } });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty(['details.target']);
  });
});

describe('try something new (removed)', () => {
  it('cannot be created; existing ones are kept but leave Today and the climbs', async () => {
    const { agent, user } = await signedInAgent(app);
    const res = await agent
      .post('/api/v1/habits')
      .send({ kind: 'new', name: 'Padel', details: {} });
    expect(res.status).toBe(400);
    await pool.query(
      `INSERT INTO habits (user_id, kind, name, schedule, details)
       VALUES ($1, 'new', 'Museum', '{"type":"once"}', '{"tryDate":null}')`,
      [user.id],
    );
    expect((await day(agent, '2026-12-18')).body.habits).toEqual([]);
    expect((await agent.get('/api/v1/climb')).body.climbs).toEqual([]);
    const all = (await agent.get('/api/v1/habits')).body.habits;
    expect(all.map((h) => h.name)).toEqual(['Museum']);
    expect((await agent.post(`/api/v1/habits/${all[0].id}/archive`).send({})).status).toBe(200);
  });
});

describe('give up', () => {
  const giveUp = {
    kind: 'giveup',
    name: 'Read 10 pages instead',
    targetDays: 30,
    details: {
      badHabit: 'Scrolling in bed',
      goals: ['Sleep better'],
      triggers: {
        when: 'night',
        why: 'Can’t sleep',
        emotions: ['Bored'],
        situations: ['Before bed'],
      },
      place: 'Bed',
    },
  };

  it('stores the steps of the programme and counts free days, streaks and setbacks', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, giveUp);
    expect(habit).toMatchObject({ kind: 'giveup', schedule: { type: 'daily' }, targetDays: 30 });
    expect(habit.details.triggers.situations).toEqual(['Before bed']);

    for (const d of ['2026-12-12', '2026-12-13']) await mark(agent, habit.id, d, 'completed');
    await mark(agent, habit.id, '2026-12-14', 'missed');
    for (const d of ['2026-12-15', '2026-12-16', '2026-12-17']) {
      await mark(agent, habit.id, d, 'completed');
    }

    // Today (18th) not answered yet: the streak runs up to yesterday.
    let item = itemFor(await day(agent, '2026-12-18'), habit.id);
    expect(item.giveUp).toMatchObject({
      daysFree: 3,
      totalFree: 5,
      setbacks: 1,
      nextMilestone: 7,
      yesterday: null,
    });

    await mark(agent, habit.id, '2026-12-18', 'missed');
    item = itemFor(await day(agent, '2026-12-18'), habit.id);
    expect(item.giveUp).toMatchObject({ daysFree: 0, setbacks: 2 });
  });

  it('logs cravings and sums them up for the week', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, giveUp);
    const log = (date, body, who = agent) =>
      who.post(`/api/v1/habits/${habit.id}/cravings/${date}`).send(body);
    // 2026-12-18 is a Friday; last week ends on the 13th.
    await log('2026-12-13', { intensity: 5, trigger: 'Bored' });
    const res = await log('2026-12-18', {
      intensity: 2,
      trigger: 'Tired',
      note: 'Went for a walk',
    });
    expect(res.status).toBe(201);
    expect(res.body.craving).toMatchObject({ date: '2026-12-18', intensity: 2, trigger: 'Tired' });
    const item = itemFor(await day(agent, '2026-12-18'), habit.id);
    expect(item.giveUp.cravings).toEqual({ today: 1, thisWeek: 1, lastWeek: 1, weaker: true });

    expect((await log('2026-12-18', { intensity: 9 })).status).toBe(400);
    expect((await log('2026-12-25', { intensity: 3 })).status).toBe(400);
    const other = await signedInAgent(app);
    expect((await log('2026-12-18', { intensity: 3 }, other.agent)).status).toBe(404);
    const plain = await create(agent, { name: 'Walk', schedule: { type: 'daily' } });
    const wrong = await agent
      .post(`/api/v1/habits/${plain.id}/cravings/2026-12-18`)
      .send({ intensity: 3 });
    expect(wrong.body.error.code).toBe('NOT_GIVEUP');
  });

  it('asks about yesterday only while it has no answer', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, giveUp);
    const yesterday = async () =>
      itemFor(await day(agent, '2026-12-18'), habit.id).giveUp.yesterday;
    await pool.query(`UPDATE habits SET created_at = '2026-12-18T08:00:00Z'`);
    expect(await yesterday()).toBeNull(); // it didn't exist yesterday
    await mark(agent, habit.id, '2026-12-15', 'completed');
    expect(await yesterday()).toBe('2026-12-17'); // earlier days were filled in
    await pool.query(`UPDATE habits SET created_at = '2026-12-10T08:00:00Z'`);
    expect(await yesterday()).toBe('2026-12-17');
    await mark(agent, habit.id, '2026-12-17', 'missed');
    expect(await yesterday()).toBeNull();
  });
});

describe('reduce', () => {
  const coffee = {
    kind: 'reduce',
    name: 'Coffee',
    details: { unit: 'cups', start: 5, target: 1, step: 1, every: 3, from: '2026-12-10' },
  };

  it('logs amounts against a dropping daily limit', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, coffee);

    // 18th is 8 days after the start: two steps down → limit 3.
    const under = await agent
      .put(`/api/v1/habits/${habit.id}/amounts/2026-12-18`)
      .send({ amount: 2 });
    expect(under.status).toBe(200);
    expect(under.body).toMatchObject({ amount: 2, limit: 3, status: 'completed' });
    const over = await agent
      .put(`/api/v1/habits/${habit.id}/amounts/2026-12-17`)
      .send({ amount: 4.5 });
    expect(over.body).toMatchObject({ amount: 4.5, limit: 3, status: 'missed' });

    const item = itemFor(await day(agent, '2026-12-18'), habit.id);
    expect(item.entry.status).toBe('completed');
    expect(item.reduce).toMatchObject({
      unit: 'cups',
      first: 5,
      target: 1,
      limit: 3,
      amount: 2,
      logged: true,
      left: 1,
      next: { date: '2026-12-19', limit: 2 },
      reachDate: '2026-12-22',
    });
    expect(item.reduce.week).toHaveLength(7);
    expect(item.reduce.week.at(-2)).toEqual({ date: '2026-12-17', amount: 4.5, limit: 3 });
    expect(item.reduce.week[0]).toEqual({ date: '2026-12-12', amount: null, limit: 5 });

    // Changing the amount updates the same day's status.
    await agent.put(`/api/v1/habits/${habit.id}/amounts/2026-12-17`).send({ amount: 1 });
    const fixed = itemFor(await day(agent, '2026-12-17'), habit.id);
    expect(fixed.entry.status).toBe('completed');
    expect((await pool.query('SELECT count(*)::int AS n FROM reduce_logs')).rows[0].n).toBe(2);
  });

  it('counts good days towards the goal, then moves to the achievements', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, coffee);
    expect(habit.targetDays).toBe(13); // 4 steps down, 3 days each, and a day at the goal
    // From 3 to 2 cups with a step every day: 2 good days.
    const details = { unit: 'cups', start: 3, target: 2, step: 1, every: 1, from: '2026-12-15' };
    const tea = await create(agent, { ...coffee, name: 'Tea', details });
    const log = (date, amount) =>
      agent.put(`/api/v1/habits/${tea.id}/amounts/${date}`).send({ amount });
    const climb = async () =>
      (await agent.get('/api/v1/climb')).body.climbs.find((c) => c.habitId === tea.id);
    expect(await climb()).toMatchObject({ score: 0, targetDays: 2, reduce: details });
    const amountOn = async (date) =>
      (await agent.get(`/api/v1/climb?date=${date}`)).body.climbs.find((c) => c.habitId === tea.id)
        .reduce.today;

    await log('2026-12-15', 3);
    await log('2026-12-16', 5); // over: a day off
    expect(await amountOn('2026-12-15')).toBe(3);
    expect(await amountOn('2026-12-16')).toBe(5);
    expect(await amountOn('2026-12-17')).toBe(0);
    expect((await agent.get('/api/v1/climb?date=nope')).status).toBe(400);
    expect(await climb()).toMatchObject({ score: 0, achieved: false });
    await log('2026-12-16', 2);
    expect(await climb()).toMatchObject({ achieved: true, completions: ['2026-12-16'] });
    expect((await log('2026-12-17', 1)).status).toBe(409);
    // One more cup on that day goes over the limit after all.
    await log('2026-12-16', 4);
    expect(await climb()).toMatchObject({ achieved: false, score: 0 });
    await log('2026-12-16', 2);

    // A longer plan goes on from the days already counted.
    const longer = await agent
      .patch(`/api/v1/habits/${tea.id}`)
      .send({ details: { ...details, target: 0 } });
    expect(longer.body.habit).toMatchObject({ targetDays: 4, score: 2, achieved: false });
  });

  it('validates amounts and refuses marking a reduce goal directly', async () => {
    const { agent } = await signedInAgent(app);
    const habit = await create(agent, coffee);
    const url = `/api/v1/habits/${habit.id}/amounts`;
    expect((await agent.put(`${url}/2026-12-18`).send({ amount: -1 })).status).toBe(400);
    expect((await agent.put(`${url}/2026-12-18`).send({ amount: '2' })).status).toBe(400);
    expect((await agent.put(`${url}/2026-12-25`).send({ amount: 1 })).body.error.code).toBe(
      'FUTURE',
    );
    expect((await mark(agent, habit.id, '2026-12-18', 'completed')).body.error.code).toBe(
      'USE_AMOUNT',
    );
  });

  it('keeps amounts private', async () => {
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app);
    const habit = await create(owner, coffee);
    const res = await intruder
      .put(`/api/v1/habits/${habit.id}/amounts/2026-12-18`)
      .send({ amount: 1 });
    expect(res.status).toBe(404);
  });
});

describe('plans', () => {
  const trip = {
    kind: 'plan',
    name: 'Trip',
    details: { category: 'holiday', startDate: '2026-12-01', endDate: '2026-12-20' },
    items: [
      { title: 'Book flights', dueDate: '2026-12-03' },
      { title: 'Pack', dueDate: '2026-12-19' },
    ],
  };

  it('creates a plan with tasks and ticks them off', async () => {
    const { agent } = await signedInAgent(app);
    const plan = await create(agent, trip);
    expect(plan).toMatchObject({ kind: 'plan', schedule: { type: 'once' }, steps: [] });
    expect(plan.items.map((i) => [i.title, i.dueDate, i.doneOn])).toEqual([
      ['Book flights', '2026-12-03', null],
      ['Pack', '2026-12-19', null],
    ]);
    const [flights] = plan.items;

    const tick = await agent
      .put(`/api/v1/habits/${plan.id}/items/${flights.id}`)
      .send({ done: true, date: '2026-12-02' });
    expect(tick.status).toBe(200);
    expect(tick.body.item).toMatchObject({ id: flights.id, doneOn: '2026-12-02' });

    const item = itemFor(await day(agent, '2026-12-18'), plan.id);
    expect(item.trackable.reason).toBe('plan');
    expect(item.habit.items[0].doneOn).toBe('2026-12-02');

    const untick = await agent
      .put(`/api/v1/habits/${plan.id}/items/${flights.id}`)
      .send({ done: false });
    expect(untick.body.item.doneOn).toBeNull();
  });

  it('edits tasks, keeping done tasks that stay', async () => {
    const { agent } = await signedInAgent(app);
    const plan = await create(agent, trip);
    const [flights] = plan.items;
    await agent
      .put(`/api/v1/habits/${plan.id}/items/${flights.id}`)
      .send({ done: true, date: '2026-12-02' });
    const res = await agent.patch(`/api/v1/habits/${plan.id}`).send({
      items: [
        { id: flights.id, title: 'Book train', dueDate: '2026-12-04' },
        { title: 'Buy guidebook' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.habit.items.map((i) => [i.title, i.doneOn])).toEqual([
      ['Book train', '2026-12-02'],
      ['Buy guidebook', null],
    ]);
  });

  it('leaves the daily list for the record when its last task is done', async () => {
    const { agent } = await signedInAgent(app);
    const plan = await create(agent, trip);
    const tick = (item, done, date) =>
      agent.put(`/api/v1/habits/${plan.id}/items/${item.id}`).send({ done, date });
    const shown = async (date) => Boolean(itemFor(await day(agent, date), plan.id));
    const record = async () => (await agent.get('/api/v1/record')).body;

    const [last, ...others] = plan.items;
    for (const item of others) await tick(item, true, '2026-12-16');
    expect(await shown('2026-12-18')).toBe(true);
    expect((await record()).total).toBe(0);

    await tick(last, true, '2026-12-17');
    expect(await shown('2026-12-18')).toBe(false);
    expect(await shown('2026-12-17')).toBe(true); // the day itself, to undo a mistake
    expect(await record()).toMatchObject({
      total: 1,
      entries: [{ habitId: plan.id, kind: 'plan', status: 'completed', date: '2026-12-17' }],
    });
    expect((await agent.get('/api/v1/record?status=missed')).body.total).toBe(0);

    await tick(last, false);
    expect(await shown('2026-12-18')).toBe(true);
    expect((await record()).total).toBe(0);
  });

  it('validates task ticks and keeps plans private', async () => {
    const { agent: owner } = await signedInAgent(app);
    const { agent: intruder } = await signedInAgent(app);
    const plan = await create(owner, trip);
    const url = `/api/v1/habits/${plan.id}/items/${plan.items[0].id}`;
    expect((await owner.put(url).send({ done: 'yes' })).status).toBe(400);
    expect((await owner.put(url).send({ done: true, date: '2026-12-30' })).body.error.code).toBe(
      'FUTURE',
    );
    expect((await intruder.put(url).send({ done: true, date: '2026-12-02' })).status).toBe(404);
    expect((await mark(owner, plan.id, '2026-12-18', 'completed')).body.error.code).toBe('PLAN');
  });
});
