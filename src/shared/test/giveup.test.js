import { describe, expect, it } from 'vitest';
import {
  cravingSummary,
  GIVEUP_TEMPLATES,
  giveUpProgram,
  programStats,
  replacementIdeas,
  validateCraving,
  validateHabitInput,
  validateProgram,
} from '../src/index.js';

const smoking = { key: 'smoking', perDay: 15, packPrice: 8, perPack: 20 };

describe('give-up programs', () => {
  it('adds up what quitting smoking brings', () => {
    expect(programStats(smoking, { totalFree: 10, daysFree: 3 })).toEqual([
      '150 cigarettes not smoked',
      '60.00 € saved',
      'Now: breathing feels easier',
      'In 11 days: your circulation improves',
    ]);
    expect(programStats(smoking, { totalFree: 0, daysFree: 0 })[2]).toMatch(/^In 1 day:/);
    expect(programStats(null, { totalFree: 1, daysFree: 1 })).toEqual([]);
  });

  it('counts the hours won back from social media', () => {
    const social = { key: 'social', minutesBefore: 180, limitMinutes: 30 };
    expect(programStats(social, { totalFree: 4, daysFree: 4 })[0]).toBe('About 10 hours won back');
  });

  it('checks the starting numbers and drops anything else', () => {
    expect(validateProgram({ ...smoking, extra: 1 }).value).toEqual(smoking);
    expect(validateProgram({ ...smoking, perDay: 0 }).error).toMatch(/Cigarettes a day/);
    expect(validateProgram({ key: 'constructor' }).error).toBeTruthy();
    expect(giveUpProgram({ key: 'toString' })).toBeNull();
    const bad = validateHabitInput({
      kind: 'giveup',
      name: 'Gum',
      details: { badHabit: 'Smoking', program: { key: 'smoking' } },
    });
    expect(bad.errors).toHaveProperty(['details.program']);
  });

  it('has valid templates', () => {
    for (const t of GIVEUP_TEMPLATES) {
      expect(validateHabitInput({ ...t, kind: 'giveup' }).errors).toBeFalsy();
    }
  });
});

describe('replacement ideas', () => {
  it('fit the bad habit and the feelings behind it', () => {
    const ideas = replacementIdeas('Smoking after lunch', ['Stressed']);
    expect(ideas[0]).toBe('Chew gum when a craving hits');
    expect(ideas).toContain('10 slow breaths, then decide');
    expect(replacementIdeas('Something odd', [])).toContain('Take a 5-minute walk instead');
  });
});

describe('cravings', () => {
  it('compares this week with last week', () => {
    // 2026-12-24 is a Thursday; its week starts on the 21st.
    const c = (date, intensity) => ({ date, intensity });
    const list = [c('2026-12-15', 5), c('2026-12-16', 4), c('2026-12-22', 2), c('2026-12-24', 3)];
    expect(cravingSummary(list, '2026-12-24')).toEqual({
      today: 1,
      thisWeek: 2,
      lastWeek: 2,
      weaker: true,
    });
    expect(cravingSummary([], '2026-12-24')).toEqual({
      today: 0,
      thisWeek: 0,
      lastWeek: 0,
      weaker: false,
    });
  });

  it('validates the strength and the texts', () => {
    expect(validateCraving({ intensity: 3, trigger: ' Bored ', note: '' }).value).toEqual({
      intensity: 3,
      trigger: 'Bored',
      note: null,
    });
    expect(validateCraving({ intensity: 6 }).errors).toHaveProperty('intensity');
    expect(validateCraving({ intensity: 1, trigger: 'x'.repeat(61) }).errors).toHaveProperty(
      'trigger',
    );
    expect(validateCraving(null).errors).toHaveProperty('intensity');
  });
});
