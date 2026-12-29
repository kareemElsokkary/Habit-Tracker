// Amounts logged per day for reduce goals. Callers verify habit ownership first.

export async function upsertAmount(db, habitId, date, amount) {
  await db.query(
    `INSERT INTO reduce_logs (habit_id, log_date, amount) VALUES ($1, $2, $3)
     ON CONFLICT (habit_id, log_date) DO UPDATE SET amount = EXCLUDED.amount, updated_at = now()`,
    [habitId, date, amount],
  );
}

/** Amounts for several habits between two dates: Map habitId → Map date → amount. */
export async function listAmounts(db, habitIds, from, to) {
  const map = new Map(habitIds.map((id) => [id, new Map()]));
  if (habitIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT habit_id, log_date, amount::float AS amount FROM reduce_logs
      WHERE habit_id = ANY($1::uuid[]) AND log_date BETWEEN $2::date AND $3::date`,
    [habitIds, from, to],
  );
  for (const r of rows) map.get(r.habit_id)?.set(r.log_date, r.amount);
  return map;
}
