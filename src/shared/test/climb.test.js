import { describe, expect, it } from 'vitest';
import { climbFromEntries, climbPosition, formatSteps } from '../src/index.js';

const days = (statuses) =>
  statuses.map((status, i) => ({ status, date: `2026-12-${String(i + 1).padStart(2, '0')}` }));

describe('climbFromEntries', () => {
  it('climbs a step per done day and slips a step per miss, never below 0', () => {
    const c = climbFromEntries(days(['missed', 'completed', 'completed', 'completed', 'missed']));
    expect(c).toMatchObject({ score: 2, done: 3, missed: 2, level: 1, stepInLevel: 2 });
    expect(climbFromEntries(days(['completed', 'missed'])).score).toBe(0);
    expect(climbFromEntries(days(['missed', 'missed'])).score).toBe(0);
    // Misses at 0 don't eat up the next done day.
    expect(climbFromEntries(days(['missed', 'missed', 'completed'])).score).toBe(1);
  });

  it('knows when the latest day of the round was missed', () => {
    const last = (...s) => climbFromEntries(days(s), 5).lastMissed;
    expect(last()).toBe(false);
    expect(last('completed', 'missed')).toBe(true);
    expect(last('missed')).toBe(true);
    expect(last('missed', 'completed')).toBe(false);
  });

  it('goes a shade greener per done day and a shade redder per miss', () => {
    const heat = (...s) => climbFromEntries(days(s), 20).heat;
    const done = (n) => Array(n).fill('completed');
    expect(heat()).toBeNull();
    expect([1, 2, 3, 4].map((n) => heat(...done(n)))).toEqual([3, 4, 5, 5]);
    expect(heat(...done(4), 'missed')).toBe(4);
    expect(heat(...done(4), 'missed', 'missed')).toBe(3);
    expect(heat(...done(4), 'missed', 'completed')).toBe(5);
    expect(heat('missed')).toBe(0); // the score is 0: red
    expect(heat('missed', 'completed')).toBe(1);
  });

  it('without target days, goes on in levels of 10 steps', () => {
    const c = climbFromEntries(days(Array(23).fill('completed')));
    expect(c).toMatchObject({
      level: 3,
      levels: null,
      stepInLevel: 3,
      stepsInLevel: 10,
      atTop: false,
    });
  });

  it('splits the target into levels of up to 10 steps; the top is the target', () => {
    expect(climbPosition(0, 25)).toMatchObject({ level: 1, levels: 3, stepsInLevel: 10 });
    expect(climbPosition(12, 25)).toMatchObject({ level: 2, stepInLevel: 2, stepsInLevel: 10 });
    expect(climbPosition(21.5, 25)).toMatchObject({ level: 3, stepInLevel: 1.5, stepsInLevel: 5 });
    expect(climbPosition(25, 25)).toMatchObject({ level: 3, stepInLevel: 5, atTop: true });
    // Beyond the target he stays at the top.
    expect(climbPosition(31, 25)).toMatchObject({ level: 3, stepInLevel: 5, atTop: true });
    expect(climbPosition(30, 30)).toMatchObject({ level: 3, stepInLevel: 10, stepsInLevel: 10 });
    expect(climbPosition(7, 7)).toMatchObject({
      level: 1,
      levels: 1,
      stepsInLevel: 7,
      atTop: true,
    });
  });

  it('earns awards at the first done day, 50%, 80% and the target', () => {
    // target 10; the miss on day 2 takes the first step back
    const entries = days(['completed', 'missed', ...Array(8).fill('completed')]);
    const c = climbFromEntries(entries, 10);
    expect(c.awards).toEqual({
      firstSpark: '2026-12-01',
      halfway: '2026-12-07', // score 5
      eighty: '2026-12-10', // score 8
      completed: null,
    });
    expect(c).toMatchObject({ round: 1, score: 8, achievedOn: null });
  });

  it('is achieved at the target and stays at the top until a new round', () => {
    const entries = days(Array(12).fill('completed'));
    const c = climbFromEntries(entries, 10);
    expect(c).toMatchObject({
      achieved: true,
      round: 1,
      completions: ['2026-12-10'],
      achievedOn: '2026-12-10',
      score: 10,
      atTop: true,
      done: 12, // all time
    });
    expect(c.awards).toEqual({
      firstSpark: '2026-12-01',
      halfway: '2026-12-05',
      eighty: '2026-12-08',
      completed: '2026-12-10',
    });
    // The same once it is saved.
    const saved = { completions: c.completions, achieved: true };
    expect(climbFromEntries(entries, 10, saved)).toEqual(c);
  });

  it('counts the days recorded in the new round, whatever their dates', () => {
    const inRound = (round, dates, status = 'completed') =>
      dates.map((d) => ({ status, round, date: `2026-12-${d}` }));
    const first = inRound(1, ['10', '11', '12', '13']); // one more than the target
    const saved = { completions: ['2026-12-12'], achieved: false };
    expect(climbFromEntries(first, 3, saved)).toMatchObject({ round: 2, score: 0, done: 4 });

    const second = [...inRound(2, ['08']), ...first, ...inRound(2, ['14'], 'missed')];
    expect(climbFromEntries(second, 20, saved)).toMatchObject({
      achieved: false,
      round: 2,
      completions: ['2026-12-12'],
      score: 0,
      lastMissed: true,
      done: 5,
      missed: 1,
    });

    const full = [...inRound(2, ['07', '08', '09']), ...first];
    const c = climbFromEntries(full, 3, saved);
    expect(c).toMatchObject({
      achieved: true,
      round: 2,
      score: 3,
      completions: ['2026-12-12', '2026-12-09'],
    });
    expect(climbFromEntries(full, 3, { completions: c.completions, achieved: true })).toEqual(c);
  });

  it('counts in the order days were marked, whatever their dates', () => {
    const day = (d, status = 'completed') => ({ status, date: `2026-12-${d}` });
    expect(climbFromEntries([day('20'), day('10', 'missed')], 5).score).toBe(0);
    const c = climbFromEntries([day('20'), day('21'), day('10')], 3);
    expect(c).toMatchObject({ achieved: true, score: 3, completions: ['2026-12-10'] });
    const saved = { completions: c.completions, achieved: true };
    expect(climbFromEntries([day('20'), day('21'), day('10')], 3, saved)).toEqual(c);
  });

  it('goes one level up with every round', () => {
    const inRound = (round, from, count) =>
      Array.from({ length: count }, (_, i) => ({
        status: 'completed',
        round,
        date: `2026-${from}-${String(i + 1).padStart(2, '0')}`,
      }));
    const first = inRound(1, '01', 2);
    expect(climbFromEntries(first, 2)).toMatchObject({ level: 1, levels: 1, achieved: true });
    const two = climbFromEntries(first, 2, { completions: ['2026-01-02'] });
    expect(two).toMatchObject({ level: 2, levels: 2, stepInLevel: 0 });
    const three = climbFromEntries([...first, ...inRound(2, '02', 2)], 2, {
      completions: ['2026-01-02', '2026-02-02'],
    });
    expect(three).toMatchObject({ round: 3, level: 3, levels: 3 });
    // A 25-day round ends on level 3, so the next one starts on level 4.
    const long = climbFromEntries(inRound(1, '01', 25), 25, { completions: ['2026-01-25'] });
    expect(long).toMatchObject({ round: 2, level: 4, levels: 6, stepInLevel: 0 });
  });

  it('only gives the first spark to habits without a target', () => {
    const c = climbFromEntries(days(Array(40).fill('completed')));
    expect(c.awards).toEqual({
      firstSpark: '2026-12-01',
      halfway: null,
      eighty: null,
      completed: null,
    });
  });

  it('formats steps', () => {
    expect(formatSteps(4)).toBe('4');
    expect(formatSteps(4.5)).toBe('4.5');
  });
});
