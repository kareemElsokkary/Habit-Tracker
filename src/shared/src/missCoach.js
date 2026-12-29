// Rules for the "mind coach" conversation after a missed habit: the reasons a
// user can pick, common triggers, and next-time ideas for each reason.
// Plain data and pure functions. AI ideas come from the backend's ideaService.

export const MISS_REASONS = Object.freeze([
  { key: 'tired', label: 'Too tired' },
  { key: 'no_time', label: 'No time' },
  { key: 'forgot', label: 'I forgot' },
  { key: 'motivation', label: 'Not motivated' },
  { key: 'unexpected', label: 'Something unexpected' },
  { key: 'unwell', label: 'Sick or unwell' },
  { key: 'other', label: 'Something else' },
]);

export const MISS_REASON_KEYS = Object.freeze(MISS_REASONS.map((r) => r.key));

export const missReasonLabel = (key) => MISS_REASONS.find((r) => r.key === key)?.label ?? null;

export const COMMON_TRIGGERS = Object.freeze([
  'Work ran late',
  'Plans changed',
  'Phone or screens',
  'Stress',
  'Slept badly',
  'Other people',
  'Travelling',
]);

const IDEAS = {
  tired: [
    {
      title: 'Go to bed 30 minutes earlier tonight',
      why: 'More sleep is the quickest fix when tiredness keeps stopping you.',
    },
    {
      title: 'Do it right after waking up, before checking my phone',
      why: 'Energy and willpower are highest early, before the day wears you down.',
    },
    {
      title: 'Do a 2-minute version on tired days',
      why: 'A tiny version keeps the streak of showing up alive.',
    },
  ],
  no_time: [
    {
      title: 'Put it in my calendar as a fixed appointment',
      why: 'A blocked slot gets protected like a meeting instead of squeezed in.',
    },
    {
      title: 'Plan tomorrow the evening before',
      why: 'Knowing exactly when removes the “I’ll do it later” trap.',
    },
    {
      title: 'Wake up 15 minutes earlier and do it first',
      why: 'Done before the day starts, nothing can push it out.',
    },
  ],
  forgot: [
    {
      title: 'Set a phone alarm with the habit’s name',
      why: 'A named alarm is a reminder you can’t confuse with anything else.',
    },
    {
      title: 'Do it right after something I never skip, like brushing my teeth',
      why: 'Linking it to an existing routine makes it automatic.',
    },
    {
      title: 'Put a note where I’ll see it first thing',
      why: 'A visible cue triggers the habit without relying on memory.',
    },
  ],
  motivation: [
    {
      title: 'Pair it with something I enjoy, like music or a podcast',
      why: 'You start looking forward to it instead of putting it off.',
    },
    {
      title: 'Do it together with a friend this week',
      why: 'Someone waiting for you is a strong reason to show up.',
    },
    {
      title: 'Write down why this habit matters to me',
      why: 'Remembering your reason makes the first step easier.',
    },
  ],
  unexpected: [
    {
      title: 'Write a plan B: “If plans change, I will…”',
      why: 'Deciding in advance what to do when plans break keeps the habit alive.',
    },
    {
      title: 'Keep a shorter version ready for busy days',
      why: 'A smaller version still counts when the day goes sideways.',
    },
    {
      title: 'Check tomorrow’s plans tonight and pick a time',
      why: 'Spotting a busy day early leaves room to move the habit.',
    },
  ],
  unwell: [
    {
      title: 'Rest first and restart when I feel better',
      why: 'Recovery is part of the plan. Coming back is what counts.',
    },
    {
      title: 'Do a gentle 5-minute version while recovering',
      why: 'A gentle version keeps the habit going without pushing too hard.',
    },
  ],
  other: [
    {
      title: 'Pick one small change and try it tomorrow',
      why: 'One small adjustment is easier to keep than a big overhaul.',
    },
    {
      title: 'Choose a fixed time and place for it',
      why: 'A clear “when and where” makes starting much easier.',
    },
  ],
};

/** Next-time ideas for a reason (empty array for an unknown reason). */
export function nextTimeIdeas(reason) {
  return IDEAS[reason] ?? [];
}

/**
 * How often the same reason stopped this habit recently.
 * `entries`: the habit's entries in the window (status + failureCategory).
 * Returns the count including the current miss.
 */
export function countSameReason(entries, reason) {
  if (!reason) return 0;
  return entries.filter((e) => e.status === 'missed' && e.failureCategory === reason).length;
}

/** A short, encouraging line about the pattern, or null when there is none yet. */
export function patternMessage(count, reason, windowDays = 30) {
  const label = missReasonLabel(reason);
  if (!label || count < 2) return null;
  return `“${label}” has got in the way ${count} times in the last ${windowDays} days. A plan for next time is the best way to break that pattern.`;
}
