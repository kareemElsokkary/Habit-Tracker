// Habit categories ("kinds") and their fixed option lists.
//   habit  – a habit you build (any schedule)
//   giveup – replace a bad habit; each day you stayed free or slipped
//   reduce – cut something down step by step under a daily limit
//   plan   – a one-time goal with dated tasks

export const KINDS = Object.freeze([
  { key: 'habit', label: 'Habits', noun: 'habit', newLabel: 'New habit' },
  { key: 'giveup', label: 'Give up', noun: 'give-up habit', newLabel: 'Give up a habit' },
  { key: 'reduce', label: 'Reduce', noun: 'reduce goal', newLabel: 'New reduce goal' },
  { key: 'plan', label: 'Plans', noun: 'plan', newLabel: 'New plan' },
]);
export const KIND_KEYS = Object.freeze(KINDS.map((k) => k.key));
/** Removed from the app: existing ones only show on the Habits page. */
const RETIRED = { key: 'new', label: 'Try something new', noun: 'new thing', newLabel: '' };
export const kindInfo = (key) =>
  key === RETIRED.key ? RETIRED : (KINDS.find((k) => k.key === key) ?? KINDS[0]);

export const PLAN_CATEGORIES = Object.freeze([
  { key: 'study', label: 'Study' },
  { key: 'work', label: 'Work' },
  { key: 'holiday', label: 'Holiday' },
  { key: 'home', label: 'Home' },
  { key: 'event', label: 'Event' },
  { key: 'personal', label: 'Personal' },
]);
export const PLAN_CATEGORY_KEYS = Object.freeze(PLAN_CATEGORIES.map((c) => c.key));

export const GIVEUP_WHEN = Object.freeze([
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'night', label: 'Night' },
  { key: 'anytime', label: 'Any time' },
]);
export const GIVEUP_EMOTIONS = Object.freeze([
  'Bored',
  'Stressed',
  'Tired',
  'Lonely',
  'Anxious',
  'Sad',
  'Angry',
  'Happy',
]);
export const GIVEUP_SITUATIONS = Object.freeze([
  'After meals',
  'Before bed',
  'Alone at home',
  'With friends',
  'At work',
  'Commuting',
  'Phone in hand',
  'Watching TV',
  'Waiting',
]);
/** Why someone builds a habit: shown again when they miss a day. */
export const HABIT_GOAL_IDEAS = Object.freeze([
  'Be healthier',
  'Have more energy',
  'Feel calmer',
  'Learn something new',
  'Feel proud of myself',
  'Have more time for my family',
]);
export const GIVEUP_GOAL_IDEAS = Object.freeze([
  'Be healthier',
  'Have more energy',
  'Save money',
  'Sleep better',
  'Feel more in control',
  'Be a good example for my family',
]);
/** Days free in a row worth celebrating. */
export const GIVEUP_MILESTONES = Object.freeze([1, 3, 7, 14, 30, 60, 90]);

export const milestoneLabel = (n) =>
  n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 1 ? '1 day' : `${n} days`;

/** The next milestone above `daysFree` (or null after the last one). */
export const nextMilestone = (daysFree) => GIVEUP_MILESTONES.find((n) => n > daysFree) ?? null;
