import './config/loadEnv.js';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createPool } from './db/pool.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
const app = createApp({ db, config });

const server = app.listen(config.port, () => {
  console.log(`move API listening on http://localhost:${config.port} (${config.nodeEnv})`);
});

function shutdown() {
  server.close(() => db.end().finally(() => process.exit(0)));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
