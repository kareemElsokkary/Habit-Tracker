// REDUCE: lower something step by step. The daily limit starts at `start`
// on `from` and drops by `step` every `every` days until it reaches `target`.
// A day is good ("done") when the amount stays at or under that day's limit.
import { addDays, daysBetween } from './dates.js';

export const REDUCE_EVERY_OPTIONS = Object.freeze([1, 2, 3, 7, 14]);

export const REDUCE_PACES = Object.freeze([
  { key: 'fast', label: 'Fast', every: 1, why: 'drops every day: quick, but you will feel it' },
  { key: 'steady', label: 'Steady', every: 3, why: 'drops every 3 days: time to adjust' },
  { key: 'gentle', label: 'Gentle', every: 7, why: 'drops once a week: slow and very doable' },
]);

export const round1 = (n) => Math.round(n * 10) / 10;

export const everyText = (n) =>
  n === 1 ? 'every day' : n === 7 ? 'every week' : n === 14 ? 'every 2 weeks' : `every ${n} days`;

/** The daily limit on a date. */
export function limitOn(plan, date) {
  if (daysBetween(plan.from, date) < 0) return plan.start;
  const steps = Math.floor(daysBetween(plan.from, date) / plan.every);
  return Math.max(plan.target, round1(plan.start - steps * plan.step));
}

/** Days from `from` until the limit first equals the target. */
export function daysToTarget(plan) {
  if (!(plan.step > 0) || plan.start <= plan.target) return 0;
  return Math.ceil(round1(plan.start - plan.target) / plan.step) * plan.every;
}

/**
 * A reduce goal's target days: enough good days to bring the limit down to the
 * goal and spend a first day there.
 */
export const reduceTargetDays = (plan) =>
  plan?.step > 0 && plan.every > 0 ? Math.min(1000, daysToTarget(plan) + 1) : null;

export const reachDate = (plan) => addDays(plan.from, daysToTarget(plan));

/** When the limit drops next after `date`, and to what. Null once the target is reached. */
export function nextChange(plan, date) {
  const now = limitOn(plan, date);
  if (now <= plan.target) return null;
  const since = daysBetween(plan.from, date);
  const next = since < 0 ? plan.from : addDays(date, plan.every - (since % plan.every));
  return { date: next, limit: limitOn(plan, next) };
}

/** The coming limits from `date`: [{ date, limit }], at most `max` entries. */
export function limitPreview(plan, date, max = 6) {
  const out = [{ date, limit: limitOn(plan, date) }];
  let next = nextChange(plan, date);
  while (next && out.length < max) {
    out.push(next);
    next = nextChange(plan, next.date);
  }
  return out;
}

/** A round step size for the amount: 1 for small counts, round numbers for bigger ones. */
export function niceStep(start) {
  const raw = start / 20;
  if (raw <= 1) return 1;
  for (const s of [2, 5, 10, 15, 20, 30, 50, 100]) if (raw <= s) return s;
  return 100;
}

/** Step and pace for a preset: { step, every }. */
export function suggestReducePlan(start, target, paceKey) {
  const pace = REDUCE_PACES.find((p) => p.key === paceKey) ?? REDUCE_PACES[1];
  const step = Math.max(0.1, Math.min(niceStep(start), round1(start - target))) || 1;
  return { step, every: pace.every };
}

export const reduceDayStatus = (amount, limit) => (amount <= limit ? 'completed' : 'missed');
