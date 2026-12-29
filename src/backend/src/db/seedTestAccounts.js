// Five test accounts, each in a different situation: `npm run db:seed:test`.
//
// Creates (or resets) test1@move.test to test5@move.test and touches no other
// account. `npm run db:seed:test -- test4` resets only the named ones. All five share one password: DEMO_PASSWORD from .env, or a random
// one that is shown once. Refuses to run when NODE_ENV=production.
import '../config/loadEnv.js';
import { addDays, GIVEUP_TEMPLATES, localDateString, REDUCE_TEMPLATES } from '@move/shared';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEntryService } from '../services/entryService.js';
import { createHabitService } from '../services/habitService.js';
import { createPool } from './pool.js';
import { resetAccount } from './seed.js';

const daily = { type: 'daily' };
const missed = (failureCategory, failureReason, recoveryStrategy = null) => ({
  status: 'missed',
  failureCategory,
  failureReason,
  recoveryStrategy,
});
const DONE = { status: 'completed' };

/**
 * fill(tools) gets { create, mark, amount, craving, tick, startRound, ago, today }.
 * mark(habit, 'ddmd', last) records one day per letter (d = done, m = missed);
 * the last letter is `last` days ago (default: yesterday).
 */
export const TEST_ACCOUNTS = [
  {
    email: 'test1@move.test',
    about: 'New user: nothing yet (first-habit hint, empty pages)',
    fill: async () => {},
  },
  {
    email: 'test2@move.test',
    about: 'Doing great: green scores, one Done away from finishing a habit',
    async fill({ create, mark }) {
      const water = await create({
        name: 'Drink 2 litres of water',
        schedule: daily,
        targetDays: 10,
        details: { goals: ['Have more energy'] },
      });
      await mark(water, 'ddddddddd');
      const walk = await create({
        name: 'Walk 30 minutes',
        schedule: daily,
        targetDays: 30,
        details: { goals: ['Be healthier', 'Clear my head'] },
      });
      await mark(walk, 'dddddddmdddddddd');
      const journal = await create({
        name: 'Write in my journal',
        schedule: daily,
        steps: [{ title: 'Open the journal' }, { title: 'Write 3 good things' }],
      });
      await mark(journal, 'dddddd');
    },
  },
  {
    email: 'test3@move.test',
    about: 'Having a hard time: red and orange scores, reflections, an open solution',
    async fill({ create, mark }) {
      const run = await create({
        name: 'Run 5 km',
        schedule: daily,
        targetDays: 30,
        details: { goals: ['Be healthier', 'Run a race in spring'] },
      });
      await mark(run, 'ddmdmmmm');
      const read = await create({
        name: 'Read 20 pages',
        schedule: daily,
        targetDays: 30,
        details: { goals: ['Learn something new'] },
      });
      await mark(read, 'mdddmm');
      const early = await create({ name: 'In bed by 23:00', schedule: daily, targetDays: 21 });
      await mark(early, 'mmdd');
      await create({
        name: 'Put my running shoes by the door',
        description: 'My plan after missing “Run 5 km”.',
        schedule: daily,
        targetDays: 3,
        solutionFor: run.id,
      });
    },
  },
  {
    email: 'test4@move.test',
    about: 'Bad habits: five to give up and five to reduce, each in its own situation',
    async fill({ create, mark, amount, craving, ago }) {
      const giveUp = (key, targetDays) => {
        const { name, details, ...idea } = GIVEUP_TEMPLATES.find((t) => t.key === key);
        return create({
          kind: 'giveup',
          name,
          details,
          schedule: daily,
          targetDays: targetDays ?? idea.targetDays,
        });
      };
      // amounts: one a day, the last one for yesterday.
      const reduce = async (key, plan, amounts) => {
        const { name, unit } = REDUCE_TEMPLATES.find((t) => t.key === key);
        const habit = await create({
          kind: 'reduce',
          name,
          schedule: daily,
          details: { unit, ...plan, from: ago(amounts.length) },
        });
        for (const [i, value] of amounts.entries()) await amount(habit, amounts.length - i, value);
      };

      // Give up: going well, with one slip and three cravings resisted.
      const smoking = await giveUp('smoking');
      await mark(smoking, 'dddmddddd');
      for (const [n, intensity] of [
        [6, 5],
        [4, 4],
        [2, 2],
      ])
        await craving(smoking, n, { intensity, trigger: 'Stressed' });
      // One day away from its goal.
      await mark(await giveUp('scrolling', 10), 'ddddddddd');
      // Struggling: missed yesterday, so it is on the Missed list.
      const sweets = await giveUp('sweets');
      await mark(sweets, 'dmmdm');
      await craving(sweets, 1, { intensity: 5, trigger: 'Bored' });
      // Just started: nothing recorded.
      await giveUp('social');
      // Reached its goal: an achievement.
      await mark(await giveUp('snooze', 7), 'ddddddd');

      // Reduce: going well, over the limit once.
      await reduce(
        'coffee',
        { start: 5, target: 1, step: 1, every: 7 },
        [5, 4, 5, 6, 5, 4, 5, 4, 4, 3],
      );
      // Over the limit yesterday (reduce goals are not on the Missed list).
      await reduce(
        'screen',
        { start: 240, target: 90, step: 30, every: 7 },
        [230, 260, 220, 200, 255],
      );
      // Over the limit most days: the score is at 0.
      await reduce('alcohol', { start: 4, target: 0, step: 1, every: 3 }, [4, 6, 5, 5, 4]);
      // Just started: nothing recorded.
      await reduce('cigarettes', { start: 20, target: 0, step: 1, every: 1 }, []);
      // Went from 3 to 0: an achievement.
      await reduce('sugar', { start: 3, target: 0, step: 1, every: 1 }, [3, 2, 1, 0]);
    },
  },
  {
    email: 'test5@move.test',
    about: 'Experienced user: achievements, a second round, a plan, dark mode',
    theme: { preset: 'fresh', mode: 'dark', colors: {} },
    async fill({ create, mark, tick, startRound, today }) {
      const yoga = await create({
        name: 'Yoga',
        schedule: daily,
        targetDays: 7,
        details: { goals: ['Feel calmer'] },
      });
      await mark(yoga, 'ddddddd', 8);
      await startRound(yoga);
      await mark(yoga, 'dmddd');
      const spanish = await create({ name: 'Learn Spanish', schedule: daily, targetDays: 5 });
      await mark(spanish, 'ddddd', 3); // finished: waits in Achievements
      const gym = await create({
        name: 'Gym',
        schedule: { type: 'times_per_week', count: 3 },
        targetDays: 20,
      });
      await mark(gym, 'ddmddd');
      const solution = await create({
        name: 'Pack my gym bag the evening before',
        description: 'My plan after missing “Gym”.',
        schedule: daily,
        targetDays: 1,
        solutionFor: gym.id,
      });
      await mark(solution, 'd');
      const plan = await create({
        kind: 'plan',
        name: 'Summer holiday',
        schedule: { type: 'once' },
        details: { category: 'holiday', startDate: today, endDate: addDays(today, 30) },
        items: [
          { title: 'Choose where to go', dueDate: today },
          { title: 'Book the train', dueDate: addDays(today, 7) },
          { title: 'Make a packing list', dueDate: addDays(today, 25) },
        ],
      });
      await tick(plan, 0);
    },
  },
];

/** Create or reset the five accounts. Returns { password, generated, accounts }. */
/** `only`: names such as ['test4']; empty means all five. */
export async function seedTestAccounts(
  pool,
  { password, today = localDateString(), only = [] } = {},
) {
  const nameOf = ({ email }) => email.split('@')[0];
  const unknown = only.filter((name) => !TEST_ACCOUNTS.some((a) => nameOf(a) === name));
  if (unknown.length) {
    throw new Error(`Unknown test account: ${unknown.join(', ')}. Use test1 to test5.`);
  }
  const chosen = TEST_ACCOUNTS.filter((a) => !only.length || only.includes(nameOf(a)));
  const generated = !password;
  const shared = password || randomBytes(9).toString('base64url');
  const habits = createHabitService({ db: pool });
  const entries = createEntryService({ db: pool, habitService: habits });
  const ago = (n) => addDays(today, -n);

  for (const { email, theme, fill } of chosen) {
    const userId = await resetAccount(pool, email, shared);
    if (theme) {
      await pool.query('UPDATE users SET theme = $2 WHERE id = $1', [
        userId,
        JSON.stringify(theme),
      ]);
    }
    await fill({
      today,
      ago,
      create: (input) => habits.create(userId, input),
      startRound: (habit) => habits.startRound(userId, habit.id),
      async mark(habit, days, last = 1) {
        for (const [i, day] of [...days].entries()) {
          await entries.upsert(
            userId,
            habit.id,
            ago(last + days.length - 1 - i),
            day === 'd'
              ? DONE
              : missed(
                  i % 2 ? 'tired' : 'no_time',
                  i % 2 ? 'I had no energy left.' : 'Too many plans that day.',
                  i % 2 ? 'Do it first thing in the morning.' : null,
                ),
          );
        }
      },
      amount: (habit, n, value) =>
        entries.setReduceAmount(userId, habit.id, ago(n), { amount: value }),
      craving: (habit, n, input) => entries.logCraving(userId, habit.id, ago(n), input),
      tick: (plan, i) =>
        entries.setPlanItem(userId, plan.id, plan.items[i].id, { done: true, date: today }),
    });
  }
  return {
    password: shared,
    generated,
    accounts: chosen.map(({ email, about }) => ({ email, about })),
  };
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isCli) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Test accounts are for testing only; refusing to run with NODE_ENV=production.');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  const pool = createPool(process.env.DATABASE_URL);
  seedTestAccounts(pool, { password: process.env.DEMO_PASSWORD, only: process.argv.slice(2) })
    .then(({ password, generated, accounts }) => {
      console.log('Test accounts ready:');
      for (const { email, about } of accounts) console.log(`  ${email}  ${about}`);
      console.log(
        generated
          ? `  Password for all: ${password}  (generated; set DEMO_PASSWORD in .env to choose your own)`
          : '  Password for all: the DEMO_PASSWORD from your .env',
      );
    })
    .catch((error) => {
      console.error('Creating the test accounts failed:', error.message);
      if (error.fields) console.error(error.fields);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
