import { normalizeTheme, resolveMode, themeTokens } from '@move/shared';

const STORAGE_KEY = 'move:theme';

const prefersDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Sets the theme's colours on <html>; returns the mode drawn ('light' or 'dark'). */
export function applyTheme(theme) {
  const mode = resolveMode(normalizeTheme(theme).mode, prefersDark());
  const root = document.documentElement;
  for (const [name, value] of Object.entries(themeTokens(theme, mode))) {
    root.style.setProperty(name, value);
  }
  root.dataset.mode = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', themeTokens(theme, mode)['--topbar']);
  return mode;
}

/** The last theme used on this device, so the page opens in it before the API answers. */
export function cachedTheme() {
  try {
    return normalizeTheme(JSON.parse(window.localStorage.getItem(STORAGE_KEY)));
  } catch {
    return normalizeTheme(null);
  }
}

export function cacheTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // storage can be full or blocked; the theme still applies for this visit
  }
}
