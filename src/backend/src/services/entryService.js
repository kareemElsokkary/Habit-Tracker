import {
  addDays,
  checkTrackable,
  countSameReason,
  cravingSummary,
  daysBetween,
  limitOn,
  nextChange,
  nextMilestone,
  reachDate,
  reduceDayStatus,
  round1,
  isValidDateString,
  startOfIsoWeek,
  utcDateString,
  validateCraving,
  validateDateRange,
  validateEntryInput,
} from '@move/shared';
import { withTransaction } from '../db/pool.js';
import { HttpError, notFound, validationError } from '../lib/httpError.js';
import * as cravings from '../repositories/cravings.js';
import * as entries from '../repositories/entries.js';
import * as habits from '../repositories/habits.js';
import * as planItems from '../repositories/planItems.js';
import * as reduceLogs from '../repositories/reduceLogs.js';
import * as steps from '../repositories/steps.js';
import { UUID_PATTERN } from './habitService.js';

/**
 * Dates are the user's local calendar dates, sent by the browser. The server
 * cannot know the user's "today", so it accepts dates up to one day past the
 * current UTC date (covering every time zone up to UTC+14) and rejects anything
 * later as being in the future.
 */
export function latestAllowedDate(now = new Date()) {
  return addDays(utcDateString(now), 1);
}

const REASON_STATUS = { archived: 409, achieved: 409 };

function assertTrackable(habit, date, latest) {
  const trackable = checkTrackable(habit, date, latest);
  if (!trackable.ok) {
    const status = REASON_STATUS[trackable.reason] ?? 400;
    throw new HttpError(status, trackable.reason.toUpperCase(), trackable.message, {
      date: trackable.message,
    });
  }
}

/** Days counted in a finished round are history: the new round can't change them. */
function assertNotPastRound(habit, entry) {
  if (entry && entry.round < habit.round) {
    const message = `This day was already counted in round ${entry.round}. Round ${habit.round} counts the other days you record.`;
    throw new HttpError(409, 'PAST_ROUND', message, { date: message });
  }
}

/**
 * Give-up progress up to `date` from the habit's entries (newest first):
 * days free in a row (today counts once answered), total free days, setbacks.
 */
export function giveUpStats(entriesDesc, date) {
  const byDate = new Map(entriesDesc.map((e) => [e.date, e.status]));
  let day = byDate.has(date) ? date : addDays(date, -1);
  let daysFree = 0;
  while (byDate.get(day) === 'completed') {
    daysFree += 1;
    day = addDays(day, -1);
  }
  return {
    daysFree,
    totalFree: entriesDesc.filter((e) => e.status === 'completed').length,
    setbacks: entriesDesc.filter((e) => e.status === 'missed').length,
    nextMilestone: nextMilestone(daysFree),
  };
}

/** The day before `date` if a running give-up habit has no answer for it yet, else null. */
function unansweredYesterday(habit, entriesDesc, date) {
  const day = addDays(date, -1);
  // It started when it was created, or earlier if days were filled in afterwards.
  const created = utcDateString(new Date(habit.createdAt));
  const started = [created, entriesDesc.at(-1)?.date ?? created].sort()[0];
  if (habit.achieved || started > day) return null;
  return entriesDesc.some((e) => e.date === day) ? null : day;
}

/** Reduce progress for a date: today's limit and amount, next step down, last 7 days. */
export function reduceInfo(details, amounts, date) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(date, i - 6);
    return {
      date: day,
      amount: amounts.has(day) ? amounts.get(day) : null,
      limit: limitOn(details, day),
    };
  });
  const limit = limitOn(details, date);
  const amount = amounts.get(date) ?? 0;
  return {
    unit: details.unit,
    first: details.start,
    target: details.target,
    limit,
    amount,
    logged: amounts.has(date),
    left: Math.max(0, round1(limit - amount)),
    next: nextChange(details, date),
    reachDate: reachDate(details),
    week,
  };
}

async function entryOn(db, userId, habitId, date) {
  const [entry] = await entries.listEntriesForHabit(db, userId, habitId, { from: date, to: date });
  return entry ?? null;
}

export function createEntryService({ db, habitService, now = () => new Date() }) {
  return {
    async upsert(userId, habitId, date, input) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      const { value, errors } = validateEntryInput(input);
      if (errors) throw validationError(errors);
      if (habit.kind === 'reduce') {
        throw new HttpError(
          400,
          'USE_AMOUNT',
          'Reduce goals are tracked by logging an amount for the day.',
        );
      }
      assertTrackable(habit, date, latestAllowedDate(now()));
      return withTransaction(db, async (client) => {
        await habits.lockHabit(client, habit.id);
        const existing = await entryOn(client, userId, habit.id, date);
        // Writing a reflection for a past round's miss is still fine.
        if (existing?.status !== value.status) assertNotPastRound(habit, existing);
        const result = await entries.upsertEntry(client, habit.id, date, {
          ...value,
          round: habit.round,
        });
        await habitService.syncRounds(client, userId, habit.id);
        return result;
      });
    },

    /** Log a reduce goal's amount for a day; the day counts as done at or under the limit. */
    async setReduceAmount(userId, habitId, date, input) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      if (habit.kind !== 'reduce') {
        throw new HttpError(400, 'NOT_REDUCE', 'Only reduce goals have amounts.');
      }
      const amount = input?.amount;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 100000) {
        throw validationError({ amount: 'Enter an amount of 0 or more.' });
      }
      assertTrackable(habit, date, latestAllowedDate(now()));
      const rounded = round1(amount);
      const limit = limitOn(habit.details, date);
      const status = reduceDayStatus(rounded, limit);
      const existing = await entryOn(db, userId, habit.id, date);
      assertNotPastRound(habit, existing);
      // Keep a reflection written for a day that stays over the limit.
      const keep = status === 'missed' && existing?.status === 'missed';
      const result = await withTransaction(db, async (client) => {
        await habits.lockHabit(client, habit.id);
        await reduceLogs.upsertAmount(client, habit.id, date, rounded);
        const saved = await entries.upsertEntry(client, habit.id, date, {
          status,
          failureCategory: keep ? existing.failureCategory : null,
          failureReason: keep ? existing.failureReason : null,
          recoveryStrategy: keep ? existing.recoveryStrategy : null,
          round: habit.round,
        });
        await habitService.syncRounds(client, userId, habit.id);
        return saved;
      });
      return { amount: rounded, limit, status, entry: result.entry };
    },

    /** What the AI needs to know about a miss: the answers so far and earlier plans. */
    async missFacts(userId, habitId, input) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      const { value, errors } = validateEntryInput({
        status: 'missed',
        failureCategory: input?.category,
        failureReason: input?.trigger,
      });
      if (errors) throw validationError(errors);
      const recent = await entries.listEntriesForHabit(db, userId, habit.id, {
        from: addDays(utcDateString(now()), -30),
        to: latestAllowedDate(now()),
      });
      return {
        habit: habit.name,
        goals: habit.details?.goals ?? [],
        badHabit: habit.kind === 'giveup' ? habit.details.badHabit : null,
        category: value.failureCategory,
        trigger: value.failureReason,
        missedBefore: countSameReason(recent, value.failureCategory),
        triedPlans: [...new Set(recent.map((e) => e.recoveryStrategy).filter(Boolean))].slice(0, 5),
      };
    },

    /** Log a craving the user resisted on a give-up habit. */
    async logCraving(userId, habitId, date, input) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      if (habit.kind !== 'giveup') {
        throw new HttpError(400, 'NOT_GIVEUP', 'Only give-up habits have cravings.');
      }
      if (habit.isArchived) {
        throw new HttpError(409, 'ARCHIVED', 'Archived habits cannot be changed.');
      }
      if (!isValidDateString(date)) {
        throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
      }
      if (daysBetween(latestAllowedDate(now()), date) > 0) {
        throw new HttpError(400, 'FUTURE', 'You cannot track a date in the future.');
      }
      const { value, errors } = validateCraving(input);
      if (errors) throw validationError(errors);
      return cravings.insertCraving(db, habit.id, date, value);
    },

    /** Tick (`done: true`, on `date`) or untick a plan task. */
    async setPlanItem(userId, habitId, itemId, input) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      if (habit.kind !== 'plan') throw new HttpError(400, 'NOT_PLAN', 'Only plans have tasks.');
      if (!UUID_PATTERN.test(itemId) || !habit.items.some((i) => i.id === itemId)) {
        throw notFound('Task');
      }
      if (habit.isArchived) {
        throw new HttpError(409, 'ARCHIVED', 'Archived plans cannot be changed.');
      }
      if (typeof input?.done !== 'boolean') {
        throw validationError({ done: 'Say whether the task is done.' });
      }
      let doneOn = null;
      if (input.done) {
        if (!isValidDateString(input.date)) {
          throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
        }
        if (daysBetween(latestAllowedDate(now()), input.date) > 0) {
          throw new HttpError(400, 'FUTURE', 'You cannot tick a task off in the future.');
        }
        doneOn = input.date;
      }
      return planItems.setItemDone(db, habit.id, itemId, doneOn);
    },

    async remove(userId, habitId, date) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      if (!isValidDateString(date))
        throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
      if (habit.isArchived) {
        throw new HttpError(409, 'ARCHIVED', 'Archived habits cannot be changed.');
      }
      if (habit.achieved && date !== habit.completions.at(-1)) {
        throw new HttpError(
          409,
          'ACHIEVED',
          'Goal reached. Only the day that reached it can be undone.',
        );
      }
      return withTransaction(db, async (client) => {
        await habits.lockHabit(client, habit.id);
        assertNotPastRound(habit, await entryOn(client, userId, habit.id, date));
        const deleted = await entries.deleteEntry(client, userId, habit.id, date);
        if (deleted) await habitService.syncRounds(client, userId, habit.id);
        return deleted;
      });
    },

    async listForHabit(userId, habitId, { from, to }) {
      await habitService.getOwnedHabit(userId, habitId);
      if (from !== undefined || to !== undefined) {
        const { errors } = validateDateRange(from, to);
        if (errors) throw validationError(errors);
      }
      return entries.listEntriesForHabit(db, userId, habitId, { from, to });
    },

    /**
     * Everything the daily tracking screen needs for one date: each active
     * habit, whether it can be tracked that day, its entry, and weekly
     * progress for times-per-week habits.
     */
    /** Tick (`checked: true`) or untick a step of a habit for a date. */
    async setStepCheck(userId, habitId, stepId, date, checked) {
      const habit = await habitService.getOwnedHabit(userId, habitId);
      if (!UUID_PATTERN.test(stepId) || !habit.steps.some((st) => st.id === stepId)) {
        throw notFound('Step');
      }
      if (checked) {
        const trackable = checkTrackable(habit, date, latestAllowedDate(now()));
        if (!trackable.ok) {
          const status = REASON_STATUS[trackable.reason] ?? 400;
          throw new HttpError(status, trackable.reason.toUpperCase(), trackable.message, {
            date: trackable.message,
          });
        }
        await steps.checkStep(db, stepId, date);
      } else {
        if (!isValidDateString(date)) {
          throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
        }
        if (habit.isArchived) {
          throw new HttpError(409, 'ARCHIVED', 'Archived habits cannot be changed.');
        }
        await steps.uncheckStep(db, stepId, date);
      }
      return { stepId, date, checked };
    },

    async trackingDay(userId, date) {
      if (!isValidDateString(date))
        throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
      const weekStart = startOfIsoWeek(date);
      const weekEnd = addDays(weekStart, 6);
      const [activeHabits, weekEntries, checked] = await Promise.all([
        habits.listHabits(db, userId).then(habitService.withSteps),
        entries.listEntriesForUser(db, userId, weekStart, weekEnd),
        steps.listCheckedStepIds(db, userId, date),
      ]);
      const checkedSet = new Set(checked);
      const latest = latestAllowedDate(now());
      const idsOf = (kind) => activeHabits.filter((h) => h.kind === kind).map((h) => h.id);
      const [historyEntries, amounts, cravingLogs] = await Promise.all([
        entries.listEntriesForHabits(db, idsOf('giveup'), date),
        reduceLogs.listAmounts(db, idsOf('reduce'), addDays(date, -6), date),
        cravings.listCravings(db, idsOf('giveup'), addDays(weekStart, -7), date),
      ]);
      const historyOf = (habitId) => historyEntries.filter((e) => e.habitId === habitId);
      const visible = activeHabits.filter((habit) => {
        // An achieved habit is no longer a daily task; it shows only on days it was recorded.
        if (habit.achieved) {
          return weekEntries.some((e) => e.habitId === habit.id && e.date === date);
        }
        // A completed plan is in the record; it shows only on the day it was completed.
        if (habit.completedOn) return habit.completedOn === date;
        return habit.kind !== 'new'; // a category that was removed
      });
      return {
        date,
        weekStart,
        weekEnd,
        habits: visible.map((habit) => {
          const own = weekEntries.filter((e) => e.habitId === habit.id);
          const trackable = checkTrackable(habit, date, latest);
          return {
            habit,
            entry: own.find((e) => e.date === date) ?? null,
            checkedStepIds: habit.steps.filter((st) => checkedSet.has(st.id)).map((st) => st.id),
            trackable: trackable.ok ? { ok: true } : trackable,
            ...(habit.kind === 'giveup' && {
              giveUp: {
                ...giveUpStats(historyOf(habit.id), date),
                cravings: cravingSummary(
                  cravingLogs.filter((c) => c.habitId === habit.id),
                  date,
                ),
                yesterday: unansweredYesterday(habit, historyOf(habit.id), date),
              },
            }),
            ...(habit.kind === 'reduce' && {
              reduce: reduceInfo(habit.details, amounts.get(habit.id) ?? new Map(), date),
            }),
            week:
              habit.schedule.type === 'times_per_week'
                ? {
                    completed: own.filter((e) => e.status === 'completed').length,
                    target: habit.schedule.count,
                  }
                : null,
          };
        }),
      };
    },
  };
}
