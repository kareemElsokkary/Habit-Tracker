import { reduceTargetDays } from '@move/shared';

// Every query is scoped by user_id so a habit can only be read or changed
// by its owner.

// Entries recorded in the current round.
const IN_ROUND = `e.round = jsonb_array_length(habits.completions) + 1`;

// completed_days / missed_days count all the habit's entries. round_score is
// the progress towards target_days in this round: in the order the days were marked,
// +1 for done and -1 for missed, never below 0 (the same rule as climbFromEntries). With a floor at
// 0, that is the running total minus its lowest point below 0.
const COLUMNS = `id, kind, name, description, schedule, details, target_days, is_archived, completions, achieved, created_at, updated_at, solution_for,
  (SELECT p.name FROM habits p WHERE p.id = habits.solution_for) AS solution_for_name,
  (SELECT count(*) FROM habit_entries e
    WHERE e.habit_id = habits.id AND e.status = 'completed')::int AS completed_days,
  (SELECT count(*) FROM habit_entries e
    WHERE e.habit_id = habits.id AND e.status = 'missed')::int AS missed_days,
  (SELECT coalesce((array_agg(t.total ORDER BY t.marked_at DESC, t.entry_date DESC))[1] - least(0, min(t.total)), 0)
     FROM (SELECT e.marked_at, e.entry_date,
                  sum(CASE e.status WHEN 'completed' THEN 1 ELSE -1 END)
                    OVER (ORDER BY e.marked_at, e.entry_date) AS total
             FROM habit_entries e
            WHERE e.habit_id = habits.id AND e.status IN ('completed', 'missed') AND ${IN_ROUND}
          ) t)::int AS round_score`;

/** Reduce goals work their target days out from the plan; other habits store them. */
export const targetDaysOf = (row) =>
  row.kind === 'reduce' ? reduceTargetDays(row.details) : row.target_days;

export const solutionForOf = (row) =>
  row.solution_for ? { id: row.solution_for, name: row.solution_for_name } : null;

export const toHabit = (row) =>
  row && {
    id: row.id,
    kind: row.kind,
    name: row.name,
    description: row.description,
    schedule: row.schedule,
    details: row.details,
    targetDays: targetDaysOf(row),
    completedDays: row.completed_days,
    missedDays: row.missed_days,
    // Progress in the current round; an achieved habit stays at its target.
    score: row.achieved && targetDaysOf(row) ? targetDaysOf(row) : row.round_score,
    completions: row.completions,
    achieved: row.achieved,
    round: row.completions.length + (row.achieved ? 0 : 1),
    // The habit whose miss led to this one in the mind coach.
    solutionFor: solutionForOf(row),
    isArchived: row.is_archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

export async function listHabits(db, userId, { includeArchived = false } = {}) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM habits
      WHERE user_id = $1 AND ($2::boolean OR NOT is_archived)
      ORDER BY is_archived, created_at, id`,
    [userId, includeArchived],
  );
  return rows.map(toHabit);
}

export async function findHabit(db, userId, habitId) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM habits WHERE id = $1 AND user_id = $2`, [
    habitId,
    userId,
  ]);
  return toHabit(rows[0]) ?? null;
}

export async function insertHabit(db, userId, habit) {
  const { rows } = await db.query(
    `INSERT INTO habits (user_id, kind, name, description, schedule, details, target_days, solution_for)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${COLUMNS}`,
    [
      userId,
      habit.kind ?? 'habit',
      habit.name,
      habit.description,
      JSON.stringify(habit.schedule),
      JSON.stringify(habit.details ?? {}),
      habit.targetDays,
      habit.solutionFor ?? null,
    ],
  );
  return toHabit(rows[0]);
}

const UPDATABLE = {
  name: 'name',
  description: 'description',
  schedule: 'schedule',
  details: 'details',
  targetDays: 'target_days',
};

export async function updateHabit(db, userId, habitId, changes) {
  const sets = [];
  const values = [habitId, userId];
  for (const [key, column] of Object.entries(UPDATABLE)) {
    if (changes[key] === undefined) continue;
    values.push(
      key === 'schedule' || key === 'details' ? JSON.stringify(changes[key]) : changes[key],
    );
    sets.push(`${column} = $${values.length}`);
  }
  const { rows } = await db.query(
    `UPDATE habits SET ${[...sets, 'updated_at = now()'].join(', ')}
      WHERE id = $1 AND user_id = $2
      RETURNING ${COLUMNS}`,
    values,
  );
  return toHabit(rows[0]) ?? null;
}

/** Locks the habit's row until the transaction ends, so changes to it queue up. */
export async function lockHabit(db, habitId) {
  await db.query('SELECT 1 FROM habits WHERE id = $1 FOR UPDATE', [habitId]);
}

/** Queues up a user's habit creations and renames, so two can't take the same name. */
export async function lockHabitNames(db, userId) {
  await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
}

/** The user's active habit with this name (ignoring case and extra spaces), if any. */
export async function findActiveByName(db, userId, name, exceptId = null) {
  const { rows } = await db.query(
    `SELECT id, name, achieved, solution_for FROM habits
      WHERE user_id = $1 AND NOT is_archived AND ($3::uuid IS NULL OR id <> $3::uuid)
        AND lower(regexp_replace(btrim(name), '\\s+', ' ', 'g'))
          = lower(regexp_replace(btrim($2::text), '\\s+', ' ', 'g'))
      ORDER BY achieved LIMIT 1`,
    [userId, name, exceptId],
  );
  return rows[0] ?? null;
}

/** Delete a habit for good; its entries, steps, logs and tasks go with it (cascade). */
export async function deleteHabit(db, userId, habitId) {
  const { rowCount } = await db.query('DELETE FROM habits WHERE id = $1 AND user_id = $2', [
    habitId,
    userId,
  ]);
  return rowCount > 0;
}

/** Save the days rounds were completed, and whether the habit is achieved now. */
export async function saveRounds(db, habitId, { completions, achieved }) {
  await db.query('UPDATE habits SET completions = $2, achieved = $3 WHERE id = $1', [
    habitId,
    JSON.stringify(completions),
    achieved,
  ]);
}

export async function archiveHabit(db, userId, habitId) {
  const { rows } = await db.query(
    `UPDATE habits SET is_archived = true, updated_at = now()
      WHERE id = $1 AND user_id = $2
      RETURNING ${COLUMNS}`,
    [habitId, userId],
  );
  return toHabit(rows[0]) ?? null;
}
