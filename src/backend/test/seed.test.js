import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedDemo } from '../src/db/seed.js';
import { seedTestAccounts } from '../src/db/seedTestAccounts.js';
import { buildApp, createHabit, resetData, setupDatabase, signedInAgent } from './helpers.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool);
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const signIn = async (email, password) => {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  return { agent, res };
};

describe('demo account (npm run db:seed)', () => {
  it('creates a demo account you can sign in to, with data in every category', async () => {
    const today = '2026-12-18'; // the test server's clock
    const result = await seedDemo(pool, { password: 'demo-password-1', today });
    expect(result).toMatchObject({ email: 'demo@move.test', generated: false });

    const { agent, res } = await signIn('demo@move.test', 'demo-password-1');
    expect(res.status).toBe(200);
    const habits = (await agent.get('/api/v1/habits')).body.habits;
    expect(new Set(habits.map((h) => h.kind))).toEqual(
      new Set(['habit', 'giveup', 'reduce', 'plan']),
    );
    expect(habits.find((h) => h.name === 'Morning walk').completedDays).toBeGreaterThan(20);

    const climbs = (await agent.get('/api/v1/climb')).body.climbs;
    expect(climbs.length).toBeGreaterThanOrEqual(6);
    expect(new Set(climbs.map((c) => c.score)).size).toBeGreaterThan(2); // different heights
    expect(climbs.some((c) => c.achieved)).toBe(true); // at least one achievement
  });

  it('works on every day of the week', async () => {
    for (let d = 12; d <= 18; d += 1) {
      const result = await seedDemo(pool, { password: 'demo-password-1', today: `2026-12-${d}` });
      expect(result.habits).toBe(8);
    }
  });

  it('resets only the demo account and generates a password when none is given', async () => {
    const other = await signedInAgent(app, 'someone@example.com');
    await createHabit(other.agent, { name: 'Mine' });

    await seedDemo(pool, { password: 'demo-password-1', today: '2026-12-18' });
    const again = await seedDemo(pool, { today: '2026-12-18' });
    expect(again.generated).toBe(true);
    expect(again.password.length).toBeGreaterThanOrEqual(12);

    // The old password no longer works; the new one does; nothing is duplicated.
    expect((await signIn('demo@move.test', 'demo-password-1')).res.status).toBe(401);
    const { agent } = await signIn('demo@move.test', again.password);
    expect((await agent.get('/api/v1/habits')).body.habits).toHaveLength(8);

    // Other accounts are untouched.
    const mine = (await other.agent.get('/api/v1/habits')).body.habits;
    expect(mine.map((h) => h.name)).toEqual(['Mine']);
  });
});

describe('test accounts (npm run db:seed:test)', () => {
  it('creates five accounts, each in its own situation, and leaves others alone', async () => {
    const other = await signedInAgent(app, 'someone@example.com');
    await createHabit(other.agent, { name: 'Mine' });
    const options = { password: 'test-password-1', today: '2026-12-18' };
    await seedTestAccounts(pool, options);
    const { accounts } = await seedTestAccounts(pool, options); // again: a reset, no doubles
    expect(accounts).toHaveLength(5);

    const climbs = [];
    for (const { email } of accounts) {
      const { agent, res } = await signIn(email, 'test-password-1');
      expect(res.status).toBe(200);
      climbs.push((await agent.get('/api/v1/climb')).body.climbs);
    }
    const [fresh, great, hard, bad, expert] = climbs;
    const find = (list, name) => list.find((c) => c.name === name);
    expect(fresh).toEqual([]);
    expect(find(great, 'Drink 2 litres of water')).toMatchObject({ score: 9, targetDays: 10 });
    expect(find(hard, 'Run 5 km')).toMatchObject({ score: 0, heat: 0 });
    expect(hard.some((c) => c.solutionFor?.name === 'Run 5 km')).toBe(true);
    expect(bad.filter((c) => c.kind === 'giveup')).toHaveLength(5);
    expect(bad.filter((c) => c.kind === 'reduce')).toHaveLength(5);
    expect(find(bad, 'Read 10 pages instead')).toMatchObject({ score: 9, targetDays: 10 });
    expect(find(bad, 'Get up with the first alarm').achieved).toBe(true);
    expect(find(bad, 'Sugar in my drinks').achieved).toBe(true);
    expect(find(bad, 'Drinking alcohol')).toMatchObject({ score: 0 });
    expect(find(expert, 'Yoga')).toMatchObject({ round: 2, score: 3 });
    expect(find(expert, 'Learn Spanish').achieved).toBe(true);
    expect((await other.agent.get('/api/v1/habits')).body.habits).toHaveLength(1);
  });

  it('resets only the named account', async () => {
    const options = { password: 'test-password-1', today: '2026-12-18' };
    await seedTestAccounts(pool, options);
    const { agent } = await signIn('test2@move.test', 'test-password-1');
    await createHabit(agent, { name: 'My own' });

    const { accounts } = await seedTestAccounts(pool, { ...options, only: ['test4'] });
    expect(accounts.map((a) => a.email)).toEqual(['test4@move.test']);
    const { habits } = (await agent.get('/api/v1/habits')).body;
    expect(habits.some((h) => h.name === 'My own')).toBe(true);
    await expect(seedTestAccounts(pool, { ...options, only: ['demo'] })).rejects.toThrow(
      'Unknown test account: demo',
    );
  });
});
