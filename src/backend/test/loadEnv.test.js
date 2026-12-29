import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadEnv, parseEnv } from '../src/config/loadEnv.js';

describe('parseEnv', () => {
  it('parses Windows-style files with comments, quotes and blank lines', () => {
    const text = [
      '# comment',
      '',
      'NODE_ENV=development',
      'DATABASE_URL=postgresql://move:255255@localhost:5432/habit_tracker',
      'QUOTED="a value # not a comment"',
      "SINGLE='x'",
      'TRAILING=yes # comment',
      'export EXPORTED=1',
      'not a valid line',
    ].join('\r\n');
    expect(parseEnv(text)).toEqual({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://move:255255@localhost:5432/habit_tracker',
      QUOTED: 'a value # not a comment',
      SINGLE: 'x',
      TRAILING: 'yes',
      EXPORTED: '1',
    });
  });
});

describe('loadEnv', () => {
  const keys = ['MOVE_TEST_A', 'MOVE_TEST_B'];
  afterEach(() => keys.forEach((k) => delete process.env[k]));

  it('loads a file (with a Notepad BOM) without overriding shell variables', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'move-env-'));
    const file = path.join(dir, '.env');
    writeFileSync(file, '\uFEFFMOVE_TEST_A=from-file\r\nMOVE_TEST_B=from-file\r\n');
    process.env.MOVE_TEST_B = 'from-shell';

    expect(loadEnv(file)).toBe(true);
    expect(process.env.MOVE_TEST_A).toBe('from-file');
    expect(process.env.MOVE_TEST_B).toBe('from-shell');
  });

  it('returns false when the file does not exist', () => {
    expect(loadEnv(path.join(tmpdir(), 'definitely-missing.env'))).toBe(false);
  });
});
