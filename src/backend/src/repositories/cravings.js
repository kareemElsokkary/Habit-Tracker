// Cravings resisted on give-up habits. Callers verify habit ownership first.

const toCraving = (row) => ({
  id: row.id,
  habitId: row.habit_id,
  date: row.craving_date,
  intensity: row.intensity,
  trigger: row.trigger,
  note: row.note,
});

export async function insertCraving(db, habitId, date, { intensity, trigger, note }) {
  const { rows } = await db.query(
    `INSERT INTO cravings (habit_id, craving_date, intensity, trigger, note)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [habitId, date, intensity, trigger, note],
  );
  return toCraving(rows[0]);
}

export async function listCravings(db, habitIds, from, to) {
  if (habitIds.length === 0) return [];
  const { rows } = await db.query(
    `SELECT * FROM cravings
      WHERE habit_id = ANY($1::uuid[]) AND craving_date BETWEEN $2::date AND $3::date`,
    [habitIds, from, to],
  );
  return rows.map(toCraving);
}
