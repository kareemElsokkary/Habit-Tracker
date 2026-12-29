// Demo account for testing: `npm run db:seed`.
//
// Creates (or resets) ONE account, demo@move.test by default, filled with
// about five weeks of sample data in every category. It only ever touches that
// account: other users' data is never read or changed.
//
// The password comes from DEMO_PASSWORD in .env. If it isn't set, a random one
// is generated and shown once in the terminal (it is not stored anywhere else).
// Refuses to run when NODE_ENV=production.
import '../config/loadEnv.js';
import { addDays, isoWeekday, localDateString } from '@move/shared';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../lib/crypto.js';
import { createEntryService } from '../services/entryService.js';
import { createHabitService } from '../services/habitService.js';
import { createPool } from './pool.js';

export const DEMO_EMAIL_DEFAULT = 'demo@move.test';

/** Small deterministic random numbers, so every reset looks the same. */
function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const REFLECTIONS = [
  {
    failureCategory: 'tired',
    failureReason: 'Long day at work and I had no energy left.',
    recoveryStrategy: 'Do a shorter version first thing in the morning.',
  },
  {
    failureCategory: 'no_time',
    failureReason: 'Back-to-back plans all evening.',
    recoveryStrategy: 'Block 20 minutes in my calendar before dinner.',
  },
  {
    failureCategory: 'forgot',
    failureReason: 'It slipped my mind.',
    recoveryStrategy: 'Set a reminder next to my keys.',
  },
  {
    failureCategory: 'motivation',
    failureReason: 'Just didn’t feel like it.',
    recoveryStrategy: 'Start with two minutes; it’s easier to keep going.',
  },
];

/**
 * Create a test account, or empty it: only its own habits (and with them
 * entries, steps, logs and tasks) and sessions are removed. Returns its id.
 */
export async function resetAccount(pool, email, password) {
  if (password.length < 8) throw new Error('DEMO_PASSWORD must be at least 8 characters.');
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, theme = NULL, calendar_reset_at = NULL,
           layout = NULL
     RETURNING id`,
    [email, await hashPassword(password)],
  );
  const userId = rows[0].id;
  await pool.query('DELETE FROM habits WHERE user_id = $1', [userId]);
  await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
  return userId;
}

/**
 * Create or reset the demo account and fill it with sample data.
 * Returns { email, password, generated, habits }.
 */
export async function seedDemo(pool, { email, password, today = localDateString() } = {}) {
  const demoEmail = (email || DEMO_EMAIL_DEFAULT).toLowerCase();
  const generated = !password;
  const demoPassword = password || randomBytes(9).toString('base64url');

  // Only the demo account is touched.
  const userId = await resetAccount(pool, demoEmail, demoPassword);

  const habits = createHabitService({ db: pool });
  const entries = createEntryService({ db: pool, habitService: habits });
  const random = seededRandom(42);
  const ago = (n) => addDays(today, -n);
  const DAYS = 34;

  const create = (input) => habits.create(userId, input);
  const mark = (habit, date, status, i = 0) =>
    entries.upsert(
      userId,
      habit.id,
      date,
      status === 'missed' ? { status, ...REFLECTIONS[i % REFLECTIONS.length] } : { status },
    );

  // Plain habits, each with a different rhythm and success rate,
  // so the climbs end up at different heights.
  const walk = await create({
    name: 'Morning walk',
    details: { goals: ['Be healthier', 'Clear my head before work'] },
    description: 'Out of the door before breakfast.',
    schedule: { type: 'daily' },
    targetDays: 45, // more than the days recorded below, so it's still going
  });
  const read = await create({
    name: 'Read 20 pages',
    details: { goals: ['Learn something new'] },
    schedule: { type: 'daily' },
    targetDays: 60,
    steps: [
      { title: 'Find a quiet spot' },
      { title: 'Phone on silent' },
      { title: 'Read 20 pages' },
    ],
  });
  const meditate = await create({
    name: 'Meditate 10 minutes',
    details: { goals: ['Feel calmer'] },
    schedule: { type: 'weekdays', days: [1, 2, 3, 4, 5] },
    targetDays: 40,
  });
  const gym = await create({
    name: 'Gym',
    description: 'Strength training.',
    schedule: { type: 'times_per_week', count: 3 },
  });

  let missIndex = 0;
  for (let n = DAYS; n >= 1; n -= 1) {
    const date = ago(n);
    const dow = isoWeekday(date);
    const r = random();
    await mark(walk, date, r < 0.85 ? 'completed' : 'missed', missIndex++);
    await mark(read, date, random() < 0.7 ? 'completed' : 'missed', missIndex++);
    if (dow <= 5) {
      await mark(meditate, date, random() < 0.6 ? 'completed' : 'missed', missIndex++);
    }
    if (dow === 1 || dow === 3 || dow === 5) {
      await mark(gym, date, random() < 0.75 ? 'completed' : 'missed', missIndex++);
    }
  }
  // Today: walk done, one reading step ticked; the rest is left for you to try.
  await mark(walk, today, 'completed');
  await entries.setStepCheck(userId, read.id, read.steps[0].id, today, true);

  // Give up a habit: a slip 12 days ago, free every day since.
  const phone = await create({
    kind: 'giveup',
    name: 'Read 10 pages instead',
    schedule: { type: 'daily' },
    targetDays: 14, // reached yesterday: waits in Achievements for another round
    details: {
      badHabit: 'Scrolling on my phone in bed',
      goals: ['Fall asleep earlier', 'Wake up rested'],
      triggers: {
        when: 'night',
        why: 'I reach for it out of habit',
        emotions: ['Bored', 'Tired'],
        situations: ['Before bed'],
      },
      place: 'Bedroom',
    },
  });
  for (let n = 17; n >= 1; n -= 1) {
    await mark(phone, ago(n), n === 12 || n === 17 ? 'missed' : 'completed', n);
  }

  // Reduce: coffee from 5 cups to 1, one cup less every week.
  const coffee = await create({
    kind: 'reduce',
    name: 'Coffee',
    schedule: { type: 'daily' },
    details: { unit: 'cups', start: 5, target: 1, step: 1, every: 7, from: ago(21) },
  });
  for (let n = 21; n >= 1; n -= 1) {
    const limit = Math.max(1, 5 - Math.floor((21 - n) / 7));
    const over = n === 9 || n === 3;
    await entries.setReduceAmount(userId, coffee.id, ago(n), {
      amount: over ? limit + 1 : Math.max(0, limit - (random() < 0.3 ? 1 : 0)),
    });
  }
  await entries.setReduceAmount(userId, coffee.id, today, { amount: 1 });

  // Quit smoking: a program in progress, with cravings that get weaker.
  const smoking = await create({
    kind: 'giveup',
    name: 'Chew gum when a craving hits',
    schedule: { type: 'daily' },
    targetDays: 90,
    details: {
      program: { key: 'smoking', perDay: 15, packPrice: 8, perPack: 20 },
      badHabit: 'Smoking',
      goals: ['Be healthier', 'Save money'],
      triggers: {
        when: 'anytime',
        why: 'A cigarette feels like a break',
        emotions: ['Stressed'],
        situations: ['After meals', 'At work'],
      },
      place: '',
    },
  });
  for (let n = 9; n >= 2; n -= 1) {
    await mark(smoking, ago(n), n === 8 ? 'missed' : 'completed', n);
    await entries.logCraving(userId, smoking.id, ago(n), {
      intensity: n > 5 ? 4 : 2,
      trigger: n % 2 ? 'Stressed' : 'After meals',
    });
  }

  // A plan with dated tasks, some ticked off, one overdue.
  const plan = await create({
    kind: 'plan',
    name: 'Move to a new flat',
    schedule: { type: 'once' },
    details: { category: 'home', startDate: ago(10), endDate: addDays(today, 20) },
    items: [
      { title: 'Give notice to the landlord', dueDate: ago(9) },
      { title: 'Book the moving van', dueDate: ago(4) },
      { title: 'Declutter and donate', dueDate: ago(1) },
      { title: 'Pack the books', dueDate: addDays(today, 5) },
      { title: 'Change address at the bank', dueDate: addDays(today, 12) },
      { title: 'Clean the old flat', dueDate: addDays(today, 19) },
    ],
  });
  await entries.setPlanItem(userId, plan.id, plan.items[0].id, { done: true, date: ago(9) });
  await entries.setPlanItem(userId, plan.id, plan.items[1].id, { done: true, date: ago(5) });

  return { email: demoEmail, password: demoPassword, generated, habits: 8 };
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isCli) {
  if (process.env.NODE_ENV === 'production') {
    console.error(
      'The demo account is for testing only; refusing to run with NODE_ENV=production.',
    );
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  const pool = createPool(process.env.DATABASE_URL);
  seedDemo(pool, { email: process.env.DEMO_EMAIL, password: process.env.DEMO_PASSWORD })
    .then(({ email, password, generated }) => {
      console.log('Demo account is ready.');
      console.log(`  Email:    ${email}`);
      console.log(
        generated
          ? `  Password: ${password}  (generated; set DEMO_PASSWORD in .env to choose your own)`
          : '  Password: the DEMO_PASSWORD from your .env',
      );
    })
    .catch((error) => {
      console.error('Seeding failed:', error.message);
      if (error.fields) console.error(error.fields);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
