import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createHabit, NOW, resetData, setupDatabase, signedInAgent } from './helpers.js';

// The AI is always faked here: tests never call it.
let pool;
beforeAll(async () => {
  pool = await setupDatabase();
});
beforeEach(() => resetData(pool));
afterEach(() => vi.restoreAllMocks());
afterAll(() => pool.end());

const appWith = (fetchImpl, config = {}) =>
  createApp({
    db: pool,
    now: () => NOW,
    fetchImpl,
    config: {
      sessionTtlDays: 14,
      cookieSecure: false,
      authRateLimit: 1000,
      staticDir: null,
      anthropicApiKey: 'test-key',
      aiModel: 'test-model',
      ...config,
    },
  });
const answer = (output, extra = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({
    stop_reason: 'end_turn',
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: JSON.stringify(output) },
    ],
    ...extra,
  }),
});
const ask = (agent, id, body = { category: 'no_time', trigger: 'Work ran late' }) =>
  agent.post(`/api/v1/habits/${id}/ideas`).send(body);

describe('AI ideas in the mind coach', () => {
  it('sends only what it needs and returns tidy ideas', async () => {
    const fetchImpl = vi.fn(async () =>
      answer({
        ideas: [
          { title: '  Walk at\nlunch ', why: 'Late work can’t reach it.' },
          { title: 'x'.repeat(300), why: 'y' },
          { title: '', why: 'dropped' },
        ],
        note: '',
      }),
    );
    const { agent, user } = await signedInAgent(appWith(fetchImpl));
    const habit = await createHabit(agent, {
      description: 'Private words',
      details: { goals: ['Have more energy'] },
    });
    await agent.put(`/api/v1/habits/${habit.id}/entries/2026-12-16`).send({
      status: 'missed',
      failureCategory: 'no_time',
      recoveryStrategy: 'Get up earlier',
    });
    const res = await ask(agent, habit.id);
    expect(res.status).toBe(200);
    expect(res.body.ideas[0]).toEqual({ title: 'Walk at lunch', why: 'Late work can’t reach it.' });
    expect(res.body.ideas).toHaveLength(2);
    expect(res.body.ideas[1].title).toHaveLength(100);
    expect(res.body.note).toBeNull();

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(options.headers.Authorization).toBe('Bearer test-key');
    const sent = JSON.parse(options.body);
    expect(sent.model).toBe('test-model');
    expect(JSON.parse(sent.messages[0].content)).toEqual({
      habit: 'Morning walk',
      their_goals: ['Have more energy'],
      main_reason: 'No time',
      what_triggered_it: 'Work ran late',
      missed_for_this_reason_in_30_days: 1,
      plans_already_tried: ['Get up earlier'],
    });
    expect(options.body).not.toContain('Private words');
    expect(options.body).not.toContain(user.email);
  });

  it('passes on a caring note without ideas', async () => {
    const fetchImpl = async () => answer({ ideas: [], note: 'Please talk to someone you trust.' });
    const { agent } = await signedInAgent(appWith(fetchImpl));
    const habit = await createHabit(agent);
    expect((await ask(agent, habit.id)).body).toEqual({
      ideas: [],
      note: 'Please talk to someone you trust.',
    });
  });

  it('says so when no key is set, without calling anything', async () => {
    const fetchImpl = vi.fn();
    const { agent } = await signedInAgent(appWith(fetchImpl, { anthropicApiKey: null }));
    const habit = await createHabit(agent);
    const res = await ask(agent, habit.id);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_NOT_CONFIGURED');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('handles errors, refusals, cut-off and broken answers, and never logs what was written', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = [
      async () => ({ ok: false, status: 401 }),
      async () => {
        throw new TypeError('network down: Work ran late');
      },
      async () => answer({ ideas: [], note: '' }, { stop_reason: 'refusal' }),
      async () => answer({ ideas: [{ title: 'A', why: 'b' }] }, { stop_reason: 'max_tokens' }),
      async () => answer('not an object'),
    ];
    for (const fetchImpl of bad) {
      const { agent } = await signedInAgent(appWith(fetchImpl));
      const habit = await createHabit(agent);
      const res = await ask(agent, habit.id);
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain('Work ran late');
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-key');
  });

  it('is only for your own habits, checks the answers and limits how often', async () => {
    const fetchImpl = vi.fn(async () => answer({ ideas: [{ title: 'A', why: 'b' }], note: '' }));
    const app = appWith(fetchImpl, { aiRateLimit: 3 });
    const { agent } = await signedInAgent(app);
    const habit = await createHabit(agent);
    const other = await signedInAgent(app);
    expect((await ask(other.agent, habit.id)).status).toBe(404);
    expect((await ask(agent, habit.id, { category: 'nope' })).status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await ask(agent, habit.id)).status).toBe(200);
    expect((await ask(agent, habit.id)).status).toBe(200);
    expect((await ask(agent, habit.id)).status).toBe(429);
    expect((await ask(other.agent, (await createHabit(other.agent)).id)).status).toBe(200);
  });
});

describe('solutions for a habit', () => {
  it('remember the habit they are for', async () => {
    const app = appWith();
    const { agent } = await signedInAgent(app);
    const walk = await createHabit(agent);
    expect(walk.solutionFor).toBeNull();
    const shoes = await createHabit(agent, { name: 'Lay out my shoes', solutionFor: walk.id });
    const link = { id: walk.id, name: 'Morning walk' };
    expect(shoes.solutionFor).toEqual(link);
    const { climbs } = (await agent.get('/api/v1/climb')).body;
    expect(climbs.find((c) => c.habitId === shoes.id).solutionFor).toEqual(link);

    // Not for someone else's habit.
    const other = await signedInAgent(app);
    const res = await other.agent
      .post('/api/v1/habits')
      .send({ name: 'Peek', schedule: { type: 'daily' }, solutionFor: walk.id });
    expect(res.status).toBe(404);
  });

  it('are linked by the migration when the coach made them earlier', async () => {
    const { agent } = await signedInAgent(appWith());
    const walk = await createHabit(agent);
    const old = await createHabit(agent, {
      name: 'Set an alarm',
      description: 'My plan after missing “Morning walk”.',
    });
    const own = await createHabit(agent, { name: 'Read', description: 'My own words' });
    const file = new URL('../../../database/migrations/011_solution_for.sql', import.meta.url);
    await pool.query(await readFile(file, 'utf8'));
    const get = async (id) => (await agent.get(`/api/v1/habits/${id}`)).body.habit.solutionFor;
    expect(await get(old.id)).toEqual({ id: walk.id, name: 'Morning walk' });
    expect(await get(own.id)).toBeNull();
  });
});
