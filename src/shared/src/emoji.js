// A picture for every habit to give up or reduce, as in the reference app.
// People can pick one; without a pick it follows from what the habit is called.

/** [emoji, label, words that suggest it]. The first match wins. */
const LIST = [
  ['🚬', 'Smoking', /smok|cigar|vap|nicotin|tobacco/i],
  ['🍺', 'Alcohol', /alcohol|beer|wine|liquor|drunk/i],
  ['⚡', 'Energy drinks', /energy drink/i],
  ['🥤', 'Soft drinks', /soft drink|soda|cola|lemonade/i],
  ['☕', 'Coffee', /coffee|caffeine|espresso/i],
  ['🍬', 'Sugar and sweets', /sugar|sweet|cand(y|ies)|chocolate/i],
  ['🍪', 'Snacks', /snack|cookie|biscuit|crisps|chips/i],
  ['🍔', 'Junk food', /junk|fast food|burger|pizza|overeat/i],
  ['📱', 'Phone and social media', /phone|scroll|social media|instagram|tiktok|facebook|screen/i],
  ['📺', 'TV and videos', /\btv\b|television|netflix|youtube|series|binge/i],
  ['🎮', 'Gaming', /gam(e|es|ing)\b/i],
  ['🎰', 'Gambling', /gambl|\bbet(s|ting)?\b|casino/i],
  ['🛍️', 'Shopping', /shop|spend|buy/i],
  ['⏰', 'Snoozing', /snooz|oversleep|alarm/i],
  ['🌙', 'Staying up late', /\blate\b|stay.* up|bedtime/i],
  ['🛋️', 'Putting things off', /procrastinat|laz(y|iness)|delay|putting .*off/i],
  ['💅', 'Nail biting', /nail|biting|picking/i],
  ['😤', 'Anger and complaining', /complain|negativ|swear|gossip|anger|angry|shout/i],
  ['💸', 'Wasting money', /money|debt/i],
];
const DEFAULTS = { giveup: ['🛡️', 'Something else'], reduce: ['📉', 'Something else'] };

export const BAD_HABIT_EMOJIS = Object.freeze([
  ...LIST.map(([emoji, label]) => ({ emoji, label })),
  { emoji: '🛡️', label: 'Shield' },
  { emoji: '📉', label: 'Going down' },
]);

/** The emoji that fits a text such as "Sweets at night". */
export const suggestEmoji = (kind, text = '') =>
  LIST.find(([, , match]) => match.test(text))?.[0] ?? DEFAULTS[kind]?.[0] ?? null;

/**
 * The emoji next to a habit's name. A give-up habit is named after the good
 * habit that replaces the bad one, so it gets the good habit's emoji.
 */
export function habitEmoji({ kind, name, details }) {
  if (kind === 'giveup') return ideaEmoji(name ?? '');
  if (kind === 'reduce') return details?.emoji ?? suggestEmoji(kind, name);
  return null;
}

/** The emoji of the bad habit behind a give-up habit. */
export const badHabitEmoji = ({ name, details }) =>
  details?.emoji ?? suggestEmoji('giveup', details?.badHabit || name);

export const FEELING_EMOJI = Object.freeze({
  Bored: '🥱',
  Stressed: '😫',
  Tired: '😴',
  Lonely: '😔',
  Anxious: '😰',
  Sad: '😢',
  Angry: '😠',
  Happy: '🥳',
});
export const WHEN_EMOJI = Object.freeze({
  morning: '🌅',
  afternoon: '☀️',
  evening: '🌆',
  night: '🌙',
  anytime: '🕒',
});
export const MILESTONE_EMOJI = Object.freeze({
  1: '🌱',
  3: '💪',
  7: '🔥',
  14: '⚡',
  30: '💎',
  60: '🦁',
  90: '👑',
});

/** For a replacement such as "Walk 5 minutes instead". */
const IDEAS = [
  ['🍬', /\bgum\b/i],
  ['🌬️', /breath/i],
  ['📵', /phone in another|screens off/i],
  ['📖', /\bread/i],
  ['🧘', /stretch/i],
  ['🍎', /fruit/i],
  ['🍋', /lemon/i],
  ['🍵', /\btea\b/i],
  ['💧', /water/i],
  ['🚶', /\bwalk/i],
  ['⏱️', /2 minutes|mini task/i],
  ['🟡', /stress ball/i],
  ['🧴', /hand cream/i],
  ['🙏', /grateful/i],
  ['🐷', /savings/i],
  ['⏳', /24 hours/i],
  ['✍️', /\bwrit/i],
  ['👀', /5 things/i],
  ['💬', /message/i],
  ['🎵', /song|music/i],
  ['⏰', /alarm|get up|wake up/i],
  ['📞', /\bcall\b/i],
  ['🏃', /\brun|jog|sport|exercise|workout/i],
  ['😴', /\bsleep|\bbed\b/i],
];
export const ideaEmoji = (idea) => IDEAS.find(([, match]) => match.test(idea))?.[0] ?? '✨';
