// Give-up habits: ready-made programs, replacement ideas that fit the bad
// habit, and the craving summary. Plain rules, no AI service.
import { addDays, startOfIsoWeek } from './dates.js';

const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

const SMOKING_HEALTH = [
  { days: 1, text: 'carbon monoxide in your blood is back to normal' },
  { days: 2, text: 'taste and smell start to improve' },
  { days: 3, text: 'breathing feels easier' },
  { days: 14, text: 'your circulation improves' },
  { days: 30, text: 'your lungs work noticeably better' },
  { days: 90, text: 'coughing and shortness of breath ease' },
  { days: 365, text: 'your risk of heart disease is about half a smoker’s' },
];

/**
 * Programs: the button labels, the starting numbers to ask for, and the
 * progress they add up to from the free days.
 */
export const GIVEUP_PROGRAMS = Object.freeze({
  smoking: {
    key: 'smoking',
    name: 'Quit smoking',
    labels: ['Smoke-free', 'Smoked'],
    tip: 'Cravings peak for 3 to 5 minutes. Delay first, then decide.',
    fields: [
      { key: 'perDay', label: 'Cigarettes a day before', min: 1, max: 100, value: 15 },
      { key: 'packPrice', label: 'Price of a pack (€)', min: 0.5, max: 100, value: 8 },
      { key: 'perPack', label: 'Cigarettes in a pack', min: 1, max: 50, value: 20 },
    ],
    stats(data, { totalFree, daysFree }) {
      const avoided = Math.round(totalFree * data.perDay);
      const reached = SMOKING_HEALTH.filter((m) => m.days <= daysFree).at(-1);
      const next = SMOKING_HEALTH.find((m) => m.days > daysFree);
      const inDays = next && next.days - daysFree;
      return [
        `${avoided} cigarettes not smoked`,
        `${((avoided * data.packPrice) / data.perPack).toFixed(2)} € saved`,
        ...(reached ? [`Now: ${reached.text}`] : []),
        ...(next ? [`In ${inDays} ${inDays === 1 ? 'day' : 'days'}: ${next.text}`] : []),
      ];
    },
  },
  social: {
    key: 'social',
    name: 'Social media detox',
    labels: ['Under my limit', 'Over my limit'],
    tip: 'Turn off notifications you don’t need and keep the phone out of the bedroom.',
    fields: [
      { key: 'minutesBefore', label: 'Minutes a day before', min: 5, max: 1440, value: 180 },
      { key: 'limitMinutes', label: 'Daily limit in minutes', min: 0, max: 1440, value: 30 },
    ],
    stats(data, { totalFree }) {
      const won = (totalFree * Math.max(0, data.minutesBefore - data.limitMinutes)) / 60;
      return [`About ${round(won)} hours won back`, `Limit: ${data.limitMinutes} minutes a day`];
    },
  },
});

export const giveUpProgram = (program) =>
  (Object.hasOwn(GIVEUP_PROGRAMS, program?.key ?? '') && GIVEUP_PROGRAMS[program.key]) || null;

/** The program's starting numbers. Returns { value } or { error }. */
export function validateProgram(input) {
  const program = giveUpProgram(input);
  if (!program) return { error: 'Choose one of the programs.' };
  const value = { key: program.key };
  for (const f of program.fields) {
    const n = input[f.key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < f.min || n > f.max) {
      return { error: `${f.label}: enter a number from ${f.min} to ${f.max}.` };
    }
    value[f.key] = n;
  }
  return { value };
}

/** Lines such as "45 cigarettes not smoked", or [] without a program. */
export const programStats = (program, stats) => giveUpProgram(program)?.stats(program, stats) ?? [];

const PLAYBOOKS = [
  {
    match: /smok|cigar|vap|nicotin/i,
    ideas: ['Chew gum when a craving hits', 'Walk 5 minutes instead', 'Do 10 deep breaths'],
  },
  {
    match: /phone|scroll|social|instagram|tiktok|youtube|screen/i,
    ideas: ['Read 10 pages instead', 'Leave the phone in another room', 'Stretch for 5 minutes'],
  },
  {
    match: /junk|fast food|sweet|sugar|candy|chocolate|snack|soda|cola/i,
    ideas: ['Eat a piece of fruit instead', 'Drink a glass of water first', 'Have a herbal tea'],
  },
  {
    match: /alcohol|beer|wine|drink/i,
    ideas: ['Sparkling water with lemon instead', 'Evening walk instead of a drink'],
  },
  {
    match: /procrastinat|lazy|delay|putting off/i,
    ideas: ['Start any task for just 2 minutes', 'Write down 3 tasks each morning'],
  },
  {
    match: /late|stay.* up|bedtime|snooz/i,
    ideas: ['Screens off at 22:30', 'Read in bed instead of watching'],
  },
  {
    match: /nail|bit(e|ing)|hair|picking/i,
    ideas: ['Squeeze a stress ball', 'Use hand cream when the urge comes'],
  },
  { match: /coffee|caffeine|energy/i, ideas: ['Herbal tea after 14:00', 'Short walk for energy'] },
  {
    match: /complain|negativ|swear|gossip/i,
    ideas: ['Write one thing I’m grateful for', 'Take 3 breaths before reacting'],
  },
  {
    match: /spend|shop|buy/i,
    ideas: ['Wait 24 hours before buying', 'Move the money to savings instead'],
  },
];
const GENERIC = [
  'Take a 5-minute walk instead',
  'Drink a glass of water',
  'Write down the trigger',
];
const BY_EMOTION = {
  Stressed: '10 slow breaths, then decide',
  Anxious: 'Name 5 things I can see',
  Bored: 'Do a 5-minute mini task',
  Tired: 'Water and fresh air',
  Lonely: 'Message a friend',
  Sad: 'Play one song I love',
  Angry: 'Walk it off for 5 minutes',
};

/** Up to 6 replacements that fit the bad habit and the feelings behind it. */
export function replacementIdeas(badHabit = '', emotions = []) {
  const own = PLAYBOOKS.find((p) => p.match.test(badHabit))?.ideas;
  const feelings = emotions.map((e) => BY_EMOTION[e]).filter(Boolean);
  return [...new Set([...(own ?? GENERIC), ...feelings, ...(own ? [] : GENERIC)])].slice(0, 6);
}

const average = (list) =>
  list.length ? round(list.reduce((sum, c) => sum + c.intensity, 0) / list.length) : null;

/**
 * Cravings resisted: today, this week and last week (Monday to Sunday), and
 * whether they are getting weaker.
 * @param {Array<{date: string, intensity: number}>} cravings since last week
 */
export function cravingSummary(cravings, date) {
  const weekStart = startOfIsoWeek(date);
  const lastStart = addDays(weekStart, -7);
  const thisWeek = cravings.filter((c) => c.date >= weekStart && c.date <= date);
  const lastWeek = cravings.filter((c) => c.date >= lastStart && c.date < weekStart);
  const now = average(thisWeek);
  const before = average(lastWeek);
  return {
    today: cravings.filter((c) => c.date === date).length,
    thisWeek: thisWeek.length,
    lastWeek: lastWeek.length,
    weaker: now !== null && before !== null && now < before,
  };
}

/** A logged craving. Returns { value } or { errors }. */
export function validateCraving(input) {
  const errors = {};
  const { intensity } = input ?? {};
  if (!Number.isInteger(intensity) || intensity < 1 || intensity > 5) {
    errors.intensity = 'Choose how strong it was, from 1 to 5.';
  }
  const text = (key, max) => {
    const raw = input?.[key];
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== 'string' || raw.trim().length > max) {
      errors[key] = `Use ${max} characters or fewer.`;
      return null;
    }
    return raw.trim() || null;
  };
  const value = { intensity, trigger: text('trigger', 60), note: text('note', 500) };
  return Object.keys(errors).length > 0 ? { errors } : { value };
}
