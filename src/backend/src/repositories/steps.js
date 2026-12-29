// Steps inside a habit and their daily ticks. Callers verify that the habit
// belongs to the user first; step queries are always scoped by habit_id, and
// the per-user listing joins through habits.user_id.

/** Steps for several habits, as a Map of habitId → [{ id, title }] in order. */
export async function listStepsForHabits(db, habitIds) {
  const map = new Map(habitIds.map((id) => [id, []]));
  if (habitIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT id, habit_id, title FROM habit_steps
      WHERE habit_id = ANY($1::uuid[])
      ORDER BY habit_id, position, created_at`,
    [habitIds],
  );
  for (const r of rows) map.get(r.habit_id)?.push({ id: r.id, title: r.title });
  return map;
}

/**
 * Make the habit's steps exactly `steps` ([{ id|null, title }], in order).
 * Steps keep their id (and their ticks) when the id is sent back; steps that
 * are left out are deleted together with their ticks. Run inside a transaction.
 */
export async function replaceSteps(db, habitId, steps) {
  const keepIds = steps.map((s) => s.id).filter(Boolean);
  await db.query(`DELETE FROM habit_steps WHERE habit_id = $1 AND NOT (id = ANY($2::uuid[]))`, [
    habitId,
    keepIds,
  ]);
  for (const [position, step] of steps.entries()) {
    if (step.id) {
      const { rowCount } = await db.query(
        `UPDATE habit_steps SET title = $3, position = $4 WHERE id = $1 AND habit_id = $2`,
        [step.id, habitId, step.title, position],
      );
      if (rowCount > 0) continue; // unknown or foreign id: add it as a new step instead
    }
    await db.query(`INSERT INTO habit_steps (habit_id, position, title) VALUES ($1, $2, $3)`, [
      habitId,
      position,
      step.title,
    ]);
  }
}

export async function stepBelongsToHabit(db, habitId, stepId) {
  const { rowCount } = await db.query(`SELECT 1 FROM habit_steps WHERE id = $1 AND habit_id = $2`, [
    stepId,
    habitId,
  ]);
  return rowCount > 0;
}

export async function checkStep(db, stepId, date) {
  await db.query(
    `INSERT INTO step_checks (step_id, check_date) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [stepId, date],
  );
}

export async function uncheckStep(db, stepId, date) {
  await db.query(`DELETE FROM step_checks WHERE step_id = $1 AND check_date = $2`, [stepId, date]);
}

/** Ids of the user's steps ticked on a date. */
export async function listCheckedStepIds(db, userId, date) {
  const { rows } = await db.query(
    `SELECT c.step_id FROM step_checks c
       JOIN habit_steps s ON s.id = c.step_id
       JOIN habits h ON h.id = s.habit_id
      WHERE h.user_id = $1 AND c.check_date = $2`,
    [userId, date],
  );
  return rows.map((r) => r.step_id);
}
