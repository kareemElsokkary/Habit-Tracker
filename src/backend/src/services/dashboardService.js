import { datesInMonth, isValidMonthString, validateDateRange } from '@move/shared';
import { validationError } from '../lib/httpError.js';
import {
  countEntriesByDay,
  countEntriesByHabit,
  listMissed,
  listRecord,
} from '../repositories/entries.js';
import { getCalendarReset, setCalendarReset } from '../repositories/users.js';

const RECORD_PAGE = 30;
const MISSED_SHOWN = 5;

const rate = (completed, missed) =>
  completed + missed === 0 ? null : Math.round((completed / (completed + missed)) * 1000) / 10;

export function createDashboardService({ db }) {
  return {
    async summary(userId, { from, to }) {
      const { errors } = validateDateRange(from, to);
      if (errors) throw validationError(errors);
      const perHabit = await countEntriesByHabit(db, userId, from, to);
      const completed = perHabit.reduce((sum, h) => sum + h.completed, 0);
      const missed = perHabit.reduce((sum, h) => sum + h.missed, 0);
      return {
        from,
        to,
        totals: {
          completed,
          missed,
          tracked: completed + missed,
          completionRate: rate(completed, missed),
        },
        habits: perHabit.map((h) => ({ ...h, completionRate: rate(h.completed, h.missed) })),
      };
    },

    /** Everything the user recorded, newest first, a page at a time. */
    async record(userId, { status, offset = '0' }) {
      const errors = {};
      if (status !== undefined && !['completed', 'missed'].includes(status))
        errors.status = 'Use completed or missed.';
      if (typeof offset !== 'string' || !/^\d{1,7}$/.test(offset))
        errors.offset = 'Use a whole number from 0.';
      if (Object.keys(errors).length > 0) throw validationError(errors);
      return listRecord(db, userId, { status, limit: RECORD_PAGE, offset: Number(offset) });
    },

    /** Habits to overcome: their last marked day was missed. */
    missed: (userId) => listMissed(db, userId, MISSED_SHOWN),

    resetCalendar: (userId) => setCalendarReset(db, userId, true),
    undoCalendarReset: (userId) => setCalendarReset(db, userId, false),

    /** One entry per day of the month with completed/missed counts, plus month totals. */
    async calendarMonth(userId, month) {
      if (!isValidMonthString(month)) {
        throw validationError({ month: 'Use a valid month (YYYY-MM).' });
      }
      const dates = datesInMonth(month);
      const counts = await countEntriesByDay(db, userId, dates[0], dates.at(-1));
      const byDate = new Map(counts.map((c) => [c.date, c]));
      const days = dates.map((date) => ({
        date,
        completed: byDate.get(date)?.completed ?? 0,
        missed: byDate.get(date)?.missed ?? 0,
      }));
      const completed = counts.reduce((sum, d) => sum + d.completed, 0);
      const missed = counts.reduce((sum, d) => sum + d.missed, 0);
      return {
        month,
        resetAt: await getCalendarReset(db, userId),
        days,
        totals: {
          completed,
          missed,
          tracked: completed + missed,
          completionRate: rate(completed, missed),
        },
      };
    },
  };
}
