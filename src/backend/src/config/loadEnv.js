// Loads KEY=value pairs from the project-root .env file into process.env.
// Variables already set in the shell take priority. Works on any Node version
// (no reliance on --env-file flags or process.loadEnvFile).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT_ENV_PATH = fileURLToPath(new URL('../../../../.env', import.meta.url));

export function parseEnv(text) {
  const values = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2];
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, '').trim(); // strip trailing comments
    }
    values[match[1]] = value;
  }
  return values;
}

export function loadEnv(path = ROOT_ENV_PATH) {
  if (!existsSync(path)) return false;
  // Strip a UTF-8 BOM that Windows Notepad may add.
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  for (const [key, value] of Object.entries(parseEnv(text))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return true;
}

loadEnv();
