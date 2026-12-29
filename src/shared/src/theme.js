// Themes: a ready-made palette (preset), a mode (light, dark or follow the
// device), and optional custom colours that replace the preset's.
// themeTokens() turns a theme into the CSS custom properties the app uses,
// and keeps every text colour readable (WCAG 4.5:1) whatever colour is picked.

export const THEME_MODES = Object.freeze([
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'system', label: 'Same as my device' },
]);

/** Colours the user can change, in the order the Appearance page shows them. */
export const CUSTOM_COLORS = Object.freeze([
  { key: 'primary', label: 'Main colour', hint: 'Buttons, links and selected tabs' },
  { key: 'done', label: 'Done', hint: 'Done days, ticks and progress' },
  { key: 'missed', label: 'Missed', hint: 'Missed and slipped days' },
  { key: 'win', label: 'Wins', hint: 'Targets reached and milestones' },
]);

export const THEME_PRESETS = Object.freeze([
  {
    key: 'fresh',
    label: 'Fresh growth',
    description: 'Forest, teal and lime',
    ink: '#0e3b3a',
    inkSoft: '#4b6965',
    page: '#effaf6',
    line: '#cbe7de',
    accent: '#14b8a6',
    colors: { primary: '#0f766e', done: '#b5e550', missed: '#5e7c76', win: '#ffd23f' },
  },
  {
    key: 'classic',
    label: 'Move classic',
    description: 'Navy, aqua and purple',
    ink: '#172b4d',
    inkSoft: '#4a5a78',
    page: '#f2edff',
    line: '#ddd4f5',
    accent: '#805ad5',
    colors: { primary: '#6b46c1', done: '#55e3d5', missed: '#8a7fb0', win: '#ffb23f' },
  },
  {
    key: 'sunrise',
    label: 'Sunrise energy',
    description: 'Coral, gold and mint',
    ink: '#26164d',
    inkSoft: '#5e5278',
    page: '#fff3ec',
    line: '#f5d5c8',
    accent: '#ff6b57',
    colors: { primary: '#d4402d', done: '#24c98b', missed: '#8c7b86', win: '#ffc145' },
  },
]);

export const DEFAULT_THEME = Object.freeze({ preset: 'fresh', mode: 'light', colors: {} });

const HEX = /^#[0-9a-f]{6}$/;
const presetOf = (key) => THEME_PRESETS.find((p) => p.key === key) ?? THEME_PRESETS[0];

/** Validate a theme from a request. Returns { value, errors }. */
export function validateTheme(input) {
  const errors = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { value: null, errors: { theme: 'Send a theme object.' } };
  }
  const preset = input.preset ?? DEFAULT_THEME.preset;
  if (!THEME_PRESETS.some((p) => p.key === preset)) errors.preset = 'Pick one of the themes.';
  const mode = input.mode ?? DEFAULT_THEME.mode;
  if (!THEME_MODES.some((m) => m.key === mode)) errors.mode = 'Pick light, dark or device.';

  const colors = {};
  const raw = input.colors ?? {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    errors.colors = 'Colours must be an object.';
  } else {
    for (const [key, value] of Object.entries(raw)) {
      if (!CUSTOM_COLORS.some((c) => c.key === key)) {
        errors[`colors.${key}`] = 'Unknown colour.';
      } else if (value === null || value === '') {
        // null clears a custom colour
      } else if (typeof value !== 'string' || !HEX.test(value.toLowerCase())) {
        errors[`colors.${key}`] = 'Use a colour like #14b8a6.';
      } else {
        colors[key] = value.toLowerCase();
      }
    }
  }
  if (Object.keys(errors).length) return { value: null, errors };
  return { value: { preset, mode, colors }, errors: null };
}

/** A stored theme, or the default for anything missing or invalid. */
export function normalizeTheme(theme) {
  const { value } = validateTheme(theme ?? {});
  return value ?? { ...DEFAULT_THEME, colors: {} };
}

// ---------- colour maths ----------

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Mix a with b; amount 0 = a, 1 = b. */
export function mix(a, b, amount) {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * amount));
}

function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Dark or light text, whichever reads better on the background. */
export function readableOn(bg, dark, light = '#ffffff') {
  return contrast(bg, dark) >= contrast(bg, light) ? dark : light;
}

/** Move a colour towards `towards` until it reaches the contrast ratio against `against`. */
export function ensureContrast(color, against, ratio = 4.5, towards = '#000000') {
  let out = color;
  for (let step = 0; step <= 20 && contrast(out, against) < ratio; step += 1) {
    out = mix(color, towards, step * 0.05);
  }
  return out;
}

/** The mode actually drawn: 'system' follows the device. */
export function resolveMode(mode, prefersDark = false) {
  if (mode === 'system') return prefersDark ? 'dark' : 'light';
  return mode === 'dark' ? 'dark' : 'light';
}

/**
 * CSS custom properties for a theme in a light or dark mode.
 * Every --on-* is the text colour to use on the matching background.
 */
export function themeTokens(theme, mode = 'light') {
  const t = normalizeTheme(theme);
  const p = presetOf(t.preset);
  const c = { ...p.colors, ...t.colors };
  const black = '#000000';
  const white = '#ffffff';

  if (mode === 'dark') {
    const page = mix(p.ink, black, 0.72);
    const surface = mix(p.ink, black, 0.5);
    const ink = mix(surface, white, 0.92);
    const primary = ensureContrast(c.primary, surface, 4.5, white);
    const missed = ensureContrast(c.missed, surface, 4.5, white);
    const strong = mix(surface, white, 0.85);
    return {
      '--page': page,
      '--surface': surface,
      '--ink': ink,
      '--ink-soft': mix(surface, white, 0.68),
      '--mist': mix(surface, white, 0.07),
      '--line': mix(surface, white, 0.18),
      '--topbar': mix(p.ink, black, 0.62),
      '--on-topbar': white,
      '--strong': strong,
      '--on-strong': readableOn(strong, surface),
      '--primary': primary,
      '--primary-hover': mix(primary, white, 0.15),
      '--on-primary': readableOn(primary, surface),
      '--teal': ensureContrast(p.accent, surface, 3, white),
      '--done': c.done,
      '--on-done': readableOn(c.done, surface),
      '--done-light': mix(c.done, surface, 0.78),
      '--done-deep': ensureContrast(c.done, surface, 4.5, white),
      '--missed': missed,
      '--on-missed': readableOn(missed, surface),
      '--missed-light': mix(c.missed, surface, 0.75),
      '--sun': c.win,
      '--on-sun': readableOn(c.win, surface),
      '--sun-light': mix(c.win, surface, 0.75),
      '--danger': '#ff8a80',
      '--danger-bg': mix('#b42318', surface, 0.7),
      '--color-scheme': 'dark',
    };
  }

  const primary = ensureContrast(c.primary, white);
  const missed = ensureContrast(c.missed, white);
  return {
    '--page': p.page,
    '--surface': white,
    '--ink': p.ink,
    '--ink-soft': p.inkSoft,
    '--mist': p.page,
    '--line': p.line,
    '--topbar': p.ink,
    '--on-topbar': white,
    '--strong': p.ink,
    '--on-strong': white,
    '--primary': primary,
    '--primary-hover': mix(primary, black, 0.18),
    '--on-primary': readableOn(primary, p.ink),
    '--teal': p.accent,
    '--done': c.done,
    '--on-done': readableOn(c.done, p.ink),
    '--done-light': mix(c.done, white, 0.7),
    '--done-deep': ensureContrast(c.done, white),
    '--missed': missed,
    '--on-missed': readableOn(missed, p.ink),
    '--missed-light': mix(c.missed, white, 0.82),
    '--sun': c.win,
    '--on-sun': readableOn(c.win, p.ink),
    '--sun-light': mix(c.win, white, 0.7),
    '--danger': '#b42318',
    '--danger-bg': '#fdecea',
    '--color-scheme': 'light',
  };
}
