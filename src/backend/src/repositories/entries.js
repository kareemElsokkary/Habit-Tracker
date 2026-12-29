import { habitEmoji } from '@move/shared';

// Entry queries always join through habits.user_id so ownership is enforced
// in SQL, not just in application code.

export const toEntry = (row) =>
  row && {
    id: row.id,
    habitId: row.habit_id,
    date: row.entry_date,
    status: row.status,
    round: row.round,
    failureCategory: row.failure_category,
    failureReason: row.failure_reason,
    recoveryStrategy: row.recovery_strategy,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

const COLUMNS = `e.id, e.habit_id, e.entry_date, e.status, e.round, e.failure_category, e.failure_reason, e.recovery_strategy, e.created_at, e.updated_at`;

/**
 * Create or update the single entry for (habit, date). The unique constraint
 * plus ON CONFLICT makes concurrent or repeated submissions idempotent.
 * A new entry joins `entry.round`; an existing one stays in its round.
 * The caller must already have verified the habit belongs to the user.
 */
export async function upsertEntry(db, habitId, date, entry) {
  const { rows } = await db.query(
    `INSERT INTO habit_entries AS e
       (habit_id, entry_date, status, failure_category, failure_reason, recovery_strategy, round)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (habit_id, entry_date) DO UPDATE
       SET status = EXCLUDED.status,
           failure_category = EXCLUDED.failure_category,
           failure_reason = EXCLUDED.failure_reason,
           recovery_strategy = EXCLUDED.recovery_strategy,
           -- The score counts in the order days were marked; a reflection doesn't move one.
           marked_at = CASE WHEN e.status = EXCLUDED.status THEN e.marked_at ELSE now() END,
           updated_at = now()
     RETURNING ${COLUMNS}, (xmax = 0) AS inserted`,
    [
      habitId,
      date,
      entry.status,
      entry.failureCategory,
      entry.failureReason,
      entry.recoveryStrategy,
      entry.round,
    ],
  );
  return { entry: toEntry(rows[0]), created: rows[0].inserted };
}

export async function deleteEntry(db, userId, habitId, date) {
  const { rowCount } = await db.query(
    `DELETE FROM habit_entries e USING habits h
      WHERE e.habit_id = h.id AND h.user_id = $1 AND e.habit_id = $2 AND e.entry_date = $3`,
    [userId, habitId, date],
  );
  return rowCount > 0;
}

export async function listEntriesForHabit(db, userId, habitId, { from, to } = {}) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM habit_entries e JOIN habits h ON h.id = e.habit_id
      WHERE h.user_id = $1 AND e.habit_id = $2
        AND ($3::date IS NULL OR e.entry_date >= $3::date)
        AND ($4::date IS NULL OR e.entry_date <= $4::date)
      ORDER BY e.entry_date DESC`,
    [userId, habitId, from ?? null, to ?? null],
  );
  return rows.map(toEntry);
}

/** All entries of a habit in the order they were marked, for its score and rounds. */
export async function listEntriesAsMarked(db, userId, habitId) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM habit_entries e JOIN habits h ON h.id = e.habit_id
      WHERE h.user_id = $1 AND e.habit_id = $2
      ORDER BY e.marked_at, e.entry_date`,
    [userId, habitId],
  );
  return rows.map(toEntry);
}

/** All of a user's entries between two dates (inclusive). */
export async function listEntriesForUser(db, userId, from, to) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM habit_entries e JOIN habits h ON h.id = e.habit_id
      WHERE h.user_id = $1 AND e.entry_date BETWEEN $2::date AND $3::date
      ORDER BY e.entry_date`,
    [userId, from, to],
  );
  return rows.map(toEntry);
}

/** Completed/missed counts per habit for the user within a date range. */
export async function countEntriesByHabit(db, userId, from, to) {
  const { rows } = await db.query(
    `SELECT h.id, h.name, h.is_archived,
            count(*) FILTER (WHERE e.status = 'completed')::int AS completed,
            count(*) FILTER (WHERE e.status = 'missed')::int    AS missed
       FROM habits h
       LEFT JOIN habit_entries e
         ON e.habit_id = h.id AND e.entry_date BETWEEN $2::date AND $3::date
      WHERE h.user_id = $1
      GROUP BY h.id
     HAVING NOT h.is_archived OR count(e.id) > 0
      ORDER BY h.is_archived, h.created_at, h.id`,
    [userId, from, to],
  );
  return rows.map((r) => ({
    habitId: r.id,
    name: r.name,
    isArchived: r.is_archived,
    completed: r.completed,
    missed: r.missed,
  }));
}

/**
 * Completed/missed counts per date for the user's habits within a date range.
 * Only rounds still going count: completing a habit clears it from the calendar.
 * After "Reset calendar" only days recorded (or changed) since then count.
 */
export async function countEntriesByDay(db, userId, from, to) {
  const { rows } = await db.query(
    `SELECT e.entry_date,
            count(*) FILTER (WHERE e.status = 'completed')::int AS completed,
            count(*) FILTER (WHERE e.status = 'missed')::int    AS missed
       FROM habit_entries e
       JOIN habits h ON h.id = e.habit_id
       JOIN users u ON u.id = h.user_id
      WHERE h.user_id = $1 AND e.entry_date BETWEEN $2::date AND $3::date
        AND (u.calendar_reset_at IS NULL OR e.updated_at > u.calendar_reset_at)
        AND e.round > jsonb_array_length(h.completions)
      GROUP BY e.entry_date
      ORDER BY e.entry_date`,
    [userId, from, to],
  );
  return rows.map((r) => ({ date: r.entry_date, completed: r.completed, missed: r.missed }));
}

/**
 * Active habits whose last marked day was missed, the latest miss first, each
 * with that day's reflection and the solution still being worked on, if any.
 * Completing a solution after the miss counts as having overcome it.
 */
export async function listMissed(db, userId, limit) {
  const { rows } = await db.query(
    `SELECT h.id AS habit_id, h.name, h.kind, h.details, h.solution_for,
            p.name AS solution_for_name, last.*, s.id AS solution_id, s.name AS solution_name
       FROM habits h
       JOIN LATERAL (
              SELECT e.id, e.entry_date, e.status, e.failure_category, e.failure_reason,
                     e.recovery_strategy, e.marked_at
                FROM habit_entries e WHERE e.habit_id = h.id
               ORDER BY e.marked_at DESC, e.entry_date DESC LIMIT 1
            ) last ON last.status = 'missed'
       LEFT JOIN habits p ON p.id = h.solution_for
       LEFT JOIN LATERAL (
              SELECT x.id, x.name FROM habits x
               WHERE x.solution_for = h.id AND NOT x.is_archived AND NOT x.achieved
               ORDER BY x.created_at DESC LIMIT 1
            ) s ON true
      WHERE h.user_id = $1 AND NOT h.is_archived AND NOT h.achieved
        AND h.kind IN ('habit', 'giveup')
        -- Overcome: a solution was completed after the miss.
        AND NOT EXISTS (
              SELECT 1 FROM habits x JOIN habit_entries d ON d.habit_id = x.id
               WHERE x.solution_for = h.id AND d.status = 'completed'
                 AND x.completions ? to_char(d.entry_date, 'YYYY-MM-DD')
                 AND d.marked_at > last.marked_at)
      ORDER BY last.marked_at DESC, last.entry_date DESC
      LIMIT $2`,
    [userId, limit],
  );
  return rows.map((r) => ({
    habit: {
      id: r.habit_id,
      name: r.name,
      kind: r.kind,
      details: r.details,
      solutionFor: r.solution_for ? { id: r.solution_for, name: r.solution_for_name } : null,
    },
    entry: {
      id: r.id,
      date: r.entry_date,
      status: r.status,
      failureCategory: r.failure_category,
      failureReason: r.failure_reason,
      recoveryStrategy: r.recovery_strategy,
    },
    solution: r.solution_id ? { id: r.solution_id, name: r.solution_name } : null,
  }));
}

// What the record shows: every marked day, and each completed plan on the day
// its last task was done.
const RECORD = `
  WITH record AS (
    SELECT e.id, e.habit_id, e.entry_date, e.status, e.round, e.failure_category
      FROM habit_entries e JOIN habits h ON h.id = e.habit_id
     WHERE h.user_id = $1
    UNION ALL
    SELECT h.id, h.id, max(i.done_on), 'completed', 1, NULL
      FROM habits h JOIN plan_items i ON i.habit_id = h.id
     WHERE h.user_id = $1 AND h.kind = 'plan'
     GROUP BY h.id HAVING bool_and(i.done_on IS NOT NULL)
  )`;

/** A page of everything the user recorded, newest day first, and how much there is. */
export async function listRecord(db, userId, { status, limit, offset }) {
  const { rows } = await db.query(
    `${RECORD}
     SELECT e.id, e.entry_date, e.status, e.round, e.failure_category,
            h.id AS habit_id, h.name, h.kind, h.is_archived, h.details,
            r.amount::float AS amount
       FROM record e
       JOIN habits h ON h.id = e.habit_id
       LEFT JOIN reduce_logs r
         ON h.kind = 'reduce' AND r.habit_id = e.habit_id AND r.log_date = e.entry_date
      WHERE $2::text IS NULL OR e.status = $2
      ORDER BY e.entry_date DESC, h.created_at, e.id
      LIMIT $3 OFFSET $4`,
    [userId, status ?? null, limit, offset],
  );
  const { rows: counted } = await db.query(
    `${RECORD} SELECT count(*)::int AS total FROM record WHERE $2::text IS NULL OR status = $2`,
    [userId, status ?? null],
  );
  return {
    total: counted[0].total,
    entries: rows.map((r) => ({
      id: r.id,
      date: r.entry_date,
      status: r.status,
      round: r.round,
      failureCategory: r.failure_category,
      habitId: r.habit_id,
      habitName: r.name,
      kind: r.kind,
      emoji: habitEmoji(r),
      isArchived: r.is_archived,
      amount: r.amount,
      unit: r.amount === null ? null : r.details.unit,
    })),
  };
}

/** Every entry of the given habits up to a date (for streaks and "tried" checks). */
export async function listEntriesForHabits(db, habitIds, toDate) {
  if (habitIds.length === 0) return [];
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM habit_entries e
      WHERE e.habit_id = ANY($1::uuid[]) AND e.entry_date <= $2::date
      ORDER BY e.entry_date DESC`,
    [habitIds, toDate],
  );
  return rows.map(toEntry);
}
