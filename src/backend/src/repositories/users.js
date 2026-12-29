const toUser = (row) => row && { id: row.id, email: row.email, createdAt: row.created_at };

export async function createUser(db, { email, passwordHash }) {
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, created_at`,
    [email, passwordHash],
  );
  return toUser(rows[0]) ?? null; // null => email already registered
}

/** Includes password_hash; only for authentication. */
export async function findUserCredentialsByEmail(db, email) {
  const { rows } = await db.query(
    'SELECT id, email, password_hash, created_at FROM users WHERE email = $1',
    [email],
  );
  const row = rows[0];
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}

/** When the user last emptied the calendar, or null. */
export async function getCalendarReset(db, userId) {
  const { rows } = await db.query('SELECT calendar_reset_at FROM users WHERE id = $1', [userId]);
  return rows[0]?.calendar_reset_at ?? null;
}

/** Empty the calendar from now on, or show all days again. No entry is changed. */
export async function setCalendarReset(db, userId, reset) {
  await db.query(
    'UPDATE users SET calendar_reset_at = CASE WHEN $2::boolean THEN now() END WHERE id = $1',
    [userId, reset],
  );
}
