import { climbFromEntries, habitEmoji, isValidDateString, utcDateString } from '@move/shared';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { solutionForOf, targetDaysOf } from '../repositories/habits.js';
import { listAmounts } from '../repositories/reduceLogs.js';
import { validationError } from '../lib/httpError.js';

const asDate = (value) =>
  typeof value === 'string' && isValidDateString(value)
    ? value
    : value instanceof Date
      ? value.toISOString().slice(0, 10)
      : null;

/**
 * GET /climb?date=: `date` is the user's today, for a reduce goal's amount so far.
 * One climb per active habit (plans have tasks instead of days,
 * so they don't climb), with its awards and achievements. Achieved habits are
 * included with `achieved: true`; they wait in Achievements for a new round.
 */
export function climbRoutes({ db }) {
  const router = Router();
  router.get('/', requireAuth, async (req, res) => {
    const date = req.query.date ?? utcDateString(new Date());
    if (!isValidDateString(date)) throw validationError({ date: 'Use a valid date (YYYY-MM-DD).' });
    const { rows } = await db.query(
      `SELECT h.id, h.name, h.kind, h.target_days, h.details, h.completions, h.achieved,
              h.solution_for, p.name AS solution_for_name,
              e.status, e.round, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date
         FROM habits h
         LEFT JOIN habits p ON p.id = h.solution_for
         LEFT JOIN habit_entries e ON e.habit_id = h.id
        WHERE h.user_id = $1 AND NOT h.is_archived AND h.kind NOT IN ('plan', 'new')
        ORDER BY h.created_at, h.id, e.marked_at, e.entry_date`,
      [req.user.id],
    );
    const byHabit = new Map();
    for (const row of rows) {
      if (!byHabit.has(row.id)) {
        byHabit.set(row.id, {
          habitId: row.id,
          name: row.name,
          kind: row.kind,
          emoji: habitEmoji(row), // habits to give up or reduce
          // The bad habit that this good one replaces.
          ...(row.kind === 'giveup' && { badHabit: row.details.badHabit }),
          solutionFor: solutionForOf(row),
          targetDays: targetDaysOf(row),
          // The plan, to show today's limit and the goal.
          ...(row.kind === 'reduce' && { reduce: row.details }),
          saved: { completions: row.completions, achieved: row.achieved },
          entries: [],
        });
      }
      if (row.status) {
        byHabit
          .get(row.id)
          .entries.push({ status: row.status, round: row.round, date: asDate(row.entry_date) });
      }
    }
    const reduceIds = [...byHabit.values()].filter((h) => h.reduce).map((h) => h.habitId);
    const amounts = await listAmounts(db, reduceIds, date, date);
    for (const id of reduceIds) {
      const habit = byHabit.get(id);
      habit.reduce = { ...habit.reduce, today: amounts.get(id).get(date) ?? 0 };
    }
    const climbs = [...byHabit.values()].map(({ entries, targetDays, saved, ...habit }) => ({
      ...habit,
      ...climbFromEntries(entries, targetDays, saved),
    }));
    res.json({ climbs });
  });
  return router;
}
