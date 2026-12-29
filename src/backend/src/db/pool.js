import pg from 'pg';

// Return DATE columns as 'YYYY-MM-DD' strings instead of JS Dates, which
// node-postgres would otherwise shift into the server's local time zone.
pg.types.setTypeParser(1082, (value) => value);

export function createPool(databaseUrl) {
  return new pg.Pool({ connectionString: databaseUrl, max: 10 });
}

/** Run `fn(client)` inside a transaction. */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
