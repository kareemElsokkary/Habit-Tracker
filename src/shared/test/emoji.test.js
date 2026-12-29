import { describe, expect, it } from 'vitest';
import {
  BAD_HABIT_EMOJIS,
  badHabitEmoji,
  GIVEUP_TEMPLATES,
  habitEmoji,
  REDUCE_TEMPLATES,
  validateDetails,
} from '../src/index.js';

describe('emojis for bad habits', () => {
  it('fit the ready-made habits', () => {
    const of = (list, kind) => list.map((t) => habitEmoji({ ...t, kind }));
    // Giving up: the bad habit has its emoji, and the good habit that replaces it too.
    expect(GIVEUP_TEMPLATES.map(badHabitEmoji)).toEqual(['📱', '📱', '🍬', '🚬', '⏰']);
    expect(of(GIVEUP_TEMPLATES, 'giveup')).toEqual(['📖', '📖', '🍵', '🚶', '⏰']);
    expect(of(REDUCE_TEMPLATES, 'reduce')).toEqual(['🚬', '☕', '🍬', '📱', '🍺', '🥤']);
  });

  it('fall back to a shield or a falling line, and leave other habits alone', () => {
    const zzz = { kind: 'giveup', name: 'X', details: { badHabit: 'Zzz' } };
    expect(badHabitEmoji(zzz)).toBe('🛡️');
    expect(habitEmoji(zzz)).toBe('✨');
    expect(habitEmoji({ ...zzz, name: 'Smile instead' })).toBe('✨'); // no tea in “instead”
    expect(habitEmoji({ kind: 'reduce', name: 'Zzz', details: {} })).toBe('📉');
    expect(habitEmoji({ kind: 'habit', name: 'Coffee break', details: {} })).toBeNull();
  });

  it('can be picked from the list only', () => {
    const plan = { unit: 'cups', start: 5, target: 1, step: 1, every: 3, from: '2026-12-01' };
    const picked = validateDetails('reduce', { ...plan, emoji: '🎮' });
    expect(picked.value.emoji).toBe('🎮');
    expect(habitEmoji({ kind: 'reduce', name: 'Coffee', details: picked.value })).toBe('🎮');
    expect(validateDetails('reduce', plan).value).toEqual(plan);
    expect(validateDetails('reduce', { ...plan, emoji: '<b>' }).errors).toHaveProperty([
      'details.emoji',
    ]);
    expect(new Set(BAD_HABIT_EMOJIS.map((e) => e.emoji)).size).toBe(BAD_HABIT_EMOJIS.length);
  });
});
