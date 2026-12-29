import { describe, expect, it } from 'vitest';
import {
  contrast,
  ensureContrast,
  normalizeTheme,
  resolveMode,
  THEME_PRESETS,
  themeTokens,
  validateTheme,
} from '../src/index.js';

describe('validateTheme', () => {
  it('accepts a preset, a mode and custom colours', () => {
    const { value, errors } = validateTheme({
      preset: 'sunrise',
      mode: 'dark',
      colors: { primary: '#ABCDEF', done: null },
    });
    expect(errors).toBeNull();
    expect(value).toEqual({ preset: 'sunrise', mode: 'dark', colors: { primary: '#abcdef' } });
  });

  it('rejects unknown presets, modes, colour names and bad colours', () => {
    const { errors } = validateTheme({
      preset: 'neon',
      mode: 'dim',
      colors: { primary: 'red', glow: '#ffffff' },
    });
    expect(Object.keys(errors).sort()).toEqual(['colors.glow', 'colors.primary', 'mode', 'preset']);
    expect(validateTheme('fresh').errors).toHaveProperty('theme');
  });

  it('falls back to the default for missing or broken stored themes', () => {
    expect(normalizeTheme(null)).toEqual({ preset: 'fresh', mode: 'light', colors: {} });
    expect(normalizeTheme({ preset: 'nope' }).preset).toBe('fresh');
  });
});

describe('themeTokens', () => {
  const textPairs = [
    ['--ink', '--surface'],
    ['--ink-soft', '--surface'],
    ['--primary', '--surface'],
    ['--done-deep', '--surface'],
    ['--missed', '--surface'],
    ['--on-primary', '--primary'],
    ['--on-done', '--done'],
    ['--on-strong', '--strong'],
    ['--on-topbar', '--topbar'],
    ['--danger', '--surface'],
    ['--on-missed', '--missed'],
    ['--on-sun', '--sun'],
  ];

  for (const preset of THEME_PRESETS) {
    for (const mode of ['light', 'dark']) {
      it(`keeps text readable in ${preset.label}, ${mode}`, () => {
        const t = themeTokens({ preset: preset.key }, mode);
        for (const [fg, bg] of textPairs) {
          expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  it('keeps a very light custom main colour readable', () => {
    const t = themeTokens({ colors: { primary: '#fff8b0' } }, 'light');
    expect(contrast(t['--primary'], '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t['--on-primary'], t['--primary'])).toBeGreaterThanOrEqual(4.5);
  });

  it('uses custom colours instead of the preset ones', () => {
    expect(themeTokens({ colors: { done: '#ff00aa' } })['--done']).toBe('#ff00aa');
  });
});

describe('helpers', () => {
  it('resolves the device mode', () => {
    expect(resolveMode('system', true)).toBe('dark');
    expect(resolveMode('system', false)).toBe('light');
    expect(resolveMode('dark')).toBe('dark');
  });
  it('darkens until the contrast is reached', () => {
    expect(contrast(ensureContrast('#b5e550', '#ffffff'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});
