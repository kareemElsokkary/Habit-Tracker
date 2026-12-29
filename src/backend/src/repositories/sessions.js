export async function createSession(db, { tokenHash, userId, expiresAt }) {
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    tokenHash,
    userId,
    expiresAt,
  ]);
}

/** Returns the session's user if the session exists and has not expired. */
export async function findSessionUser(db, tokenHash) {
  const { rows } = await db.query(
    `SELECT u.id, u.email, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  );
  const row = rows[0];
  return row ? { id: row.id, email: row.email, createdAt: row.created_at } : null;
}

export async function deleteSession(db, tokenHash) {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

export async function deleteExpiredSessions(db) {
  await db.query('DELETE FROM sessions WHERE expires_at <= now()');
}
