// Plan tasks. Callers verify that the plan belongs to the user first; every
// query is scoped by habit_id.

const toItem = (r) => ({ id: r.id, title: r.title, dueDate: r.due_date, doneOn: r.done_on });

/** Tasks for several plans: Map habitId → [{ id, title, dueDate, doneOn }] in order. */
export async function listItemsForHabits(db, habitIds) {
  const map = new Map(habitIds.map((id) => [id, []]));
  if (habitIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT id, habit_id, title, due_date, done_on FROM plan_items
      WHERE habit_id = ANY($1::uuid[])
      ORDER BY habit_id, position, created_at`,
    [habitIds],
  );
  for (const r of rows) map.get(r.habit_id)?.push(toItem(r));
  return map;
}

/**
 * Make the plan's tasks exactly `items` ([{ id|null, title, dueDate }], in
 * order). Tasks sent back with their id keep it (and whether they're done);
 * tasks left out are deleted. Run inside a transaction.
 */
export async function replaceItems(db, habitId, items) {
  const keepIds = items.map((i) => i.id).filter(Boolean);
  await db.query(`DELETE FROM plan_items WHERE habit_id = $1 AND NOT (id = ANY($2::uuid[]))`, [
    habitId,
    keepIds,
  ]);
  for (const [position, item] of items.entries()) {
    if (item.id) {
      const { rowCount } = await db.query(
        `UPDATE plan_items SET title = $3, due_date = $4, position = $5
          WHERE id = $1 AND habit_id = $2`,
        [item.id, habitId, item.title, item.dueDate, position],
      );
      if (rowCount > 0) continue; // unknown or foreign id: add as a new task instead
    }
    await db.query(
      `INSERT INTO plan_items (habit_id, position, title, due_date) VALUES ($1, $2, $3, $4)`,
      [habitId, position, item.title, item.dueDate],
    );
  }
}

/** Tick (doneOn = date) or untick (doneOn = null) a task. Returns the task or null. */
export async function setItemDone(db, habitId, itemId, doneOn) {
  const { rows } = await db.query(
    `UPDATE plan_items SET done_on = $3 WHERE id = $1 AND habit_id = $2
     RETURNING id, title, due_date, done_on`,
    [itemId, habitId, doneOn],
  );
  return rows[0] ? toItem(rows[0]) : null;
}
