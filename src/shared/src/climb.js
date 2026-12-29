// The climber: every habit has its own mountain climb.
//
// Position = the habit's progress score (the same as the target bar):
// in the order the days were marked, a done day adds 1 step and a missed day
// takes 1 step off. At 0 a miss changes nothing, so the next done day counts.
//
// With target days, the whole climb is the target: it's split into levels
// (mountains) of up to 10 steps, and the top of the last one is the target
// reached. Without a target, the climb goes on in levels of 10 steps.
//
// Rounds: when the target is reached, the habit is achieved. It leaves the
// challenges and can't be recorded until its owner takes another round, which
// starts at the foot of the mountain, one level higher. Raising the target of
// an achieved habit goes on with the same round instead: its days still count.
//
// Awards are earned within the current round (kept once earned in it):
//   first spark - the first done day
//   halfway     - the score reached 50% of the target
//   eighty      - the score reached 80% of the target
//   completed   - the score reached the target (the habit's achievement)

export const STEPS_PER_LEVEL = 10;

export const AWARDS = Object.freeze([
  { key: 'firstSpark', label: 'First spark', hint: 'Your first done day', share: 0 },
  { key: 'halfway', label: 'Halfway', hint: 'Half of your target days', share: 0.5 },
  { key: 'eighty', label: '80% there', hint: '80% of your target days', share: 0.8 },
  { key: 'completed', label: 'Completed', hint: 'All your target days', share: 1 },
]);

/** The score after one more day. */
const nextScore = (score, status) => (status === 'completed' ? score + 1 : Math.max(0, score - 1));

/**
 * The colour of a habit's score, from 0 (red) to HEAT_MAX (green). A round
 * starts at 2 (yellow); a done day goes one shade greener, a missed day one
 * shade redder. A miss that leaves the score at 0 is always full red.
 */
export const HEAT_MAX = 5;
const HEAT_START = 2;
const nextHeat = (heat, status, score) => {
  if (status === 'completed') return Math.min(HEAT_MAX, heat + 1);
  return score === 0 ? 0 : Math.max(0, heat - 1);
};

/** Where the climber stands for a score: level, step within it, steps in it. */
export function climbPosition(score, targetDays = null) {
  if (targetDays) {
    const levels = Math.ceil(targetDays / STEPS_PER_LEVEL);
    const p = Math.min(score, targetDays);
    const level = Math.min(levels, Math.floor(p / STEPS_PER_LEVEL) + 1);
    const start = (level - 1) * STEPS_PER_LEVEL;
    return {
      level,
      levels,
      stepInLevel: p - start,
      stepsInLevel: Math.min(STEPS_PER_LEVEL, targetDays - start),
      atTop: score >= targetDays,
    };
  }
  return {
    level: Math.floor(score / STEPS_PER_LEVEL) + 1,
    levels: null,
    stepInLevel: score % STEPS_PER_LEVEL,
    stepsInLevel: STEPS_PER_LEVEL,
    atTop: false,
  };
}

/**
 * Mountain levels climbed in finished rounds. The next round goes on from
 * there: after a round that ended on level 1, the climb starts on level 2.
 */
function finishedLevels(entries, completions, round) {
  let levels = 0;
  for (let r = 1; r < round; r += 1) {
    const own = entries.filter((e) => (e.round ?? 1) === r);
    const score = untilCompleted(own, completions[r - 1]).reduce(
      (sum, e) => nextScore(sum, e.status),
      0,
    );
    levels += Math.max(1, Math.ceil(score / STEPS_PER_LEVEL));
  }
  return levels;
}

/** A round's entries up to and including the day that completed it. */
function untilCompleted(entries, date) {
  const top = entries.findIndex((e) => e.date === date);
  return top === -1 ? entries : entries.slice(0, top + 1);
}

const emptyAwards = () => ({ firstSpark: null, halfway: null, eighty: null, completed: null });

/**
 * Walk a habit's entries in the order they were marked.
 *
 * The days on which rounds were completed are saved with the habit, so past
 * rounds stay completed when the target changes. Reaching the target makes the
 * habit achieved: the climb stops at the top until a new round is started.
 * Each entry carries the round it was recorded in, so a new round counts every
 * day recorded since it started, whatever its date.
 * @param {Array<{status: 'completed'|'missed', date: string, round?: number}>} entries first marked first
 * @param {number|null} targetDays
 * @param {{completions?: string[], achieved?: boolean}} [saved]
 */
export function climbFromEntries(entries, targetDays = null, saved = {}) {
  const completions = [...(saved.completions ?? [])];
  let achieved = Boolean(saved.achieved && completions.length > 0);
  const round = achieved ? completions.length : completions.length + 1;
  const until = achieved ? completions.at(-1) : null;
  let atTop = false;

  let totalDone = 0;
  let totalMissed = 0;
  let done = 0; // in this round
  let missed = 0;
  let points = 0;
  let lastMissed = false;
  let heat = HEAT_START;
  const awards = emptyAwards();
  for (const { status, date, round: entryRound = 1 } of entries) {
    if (status === 'completed') totalDone += 1;
    else if (status === 'missed') totalMissed += 1;
    else continue;
    if (entryRound !== round || atTop) continue; // nothing counts after the top

    if (status === 'completed') done += 1;
    else missed += 1;
    points = nextScore(points, status);
    lastMissed = status === 'missed';
    heat = nextHeat(heat, status, points);
    if (status === 'completed' && !awards.firstSpark) awards.firstSpark = date;
    if (date === until) atTop = true;
    if (!targetDays) continue;
    for (const award of AWARDS.slice(1)) {
      if (!awards[award.key] && points >= targetDays * award.share) awards[award.key] = date;
    }
    if (!achieved && points >= targetDays) {
      completions.push(date);
      achieved = true;
      atTop = true;
    }
  }
  const before = finishedLevels(entries, completions, round);
  const score = achieved && targetDays ? targetDays : points;
  const position = climbPosition(score, targetDays);
  return {
    score, // in this round
    lastMissed: lastMissed && !achieved, // the last day marked in this round was a miss
    heat: done + missed > 0 ? heat : null, // no colour before the first marked day
    roundDone: done,
    roundMissed: missed,
    done: totalDone, // in all rounds
    missed: totalMissed,
    targetDays: targetDays ?? null,
    achieved, // at the top, waiting for a new round
    round,
    completions, // the day each round was completed
    ...position,
    level: before + position.level, // goes on from the finished rounds
    levels: position.levels && before + position.levels,
    stepsPerLevel: STEPS_PER_LEVEL,
    achievedOn: completions.at(-1) ?? null, // the latest completion
    awards, // in this round
  };
}

/** "4", "4.5" */
export const formatSteps = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
