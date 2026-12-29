import { normalizeTheme } from '@move/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { applyTheme, cachedTheme, cacheTheme } from './applyTheme.js';

const ThemeContext = createContext(null);

/**
 * Holds the user's saved theme and an optional preview (the Appearance page
 * shows changes live before they're saved). Whichever is active is applied to <html>.
 */
export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(cachedTheme);
  const [preview, setPreview] = useState(null);
  const active = preview ?? saved;

  // Load the signed-in user's theme from their account.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api
      .getTheme()
      .then(({ theme }) => {
        if (cancelled) return;
        setSaved(normalizeTheme(theme));
        cacheTheme(theme);
      })
      .catch(() => {}); // keep the cached theme
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Apply the active theme, and follow the device when the mode is "system".
  useEffect(() => {
    applyTheme(active);
    if (active.mode !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(active);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [active]);

  const save = useCallback(async (theme) => {
    const result = await api.saveTheme(theme);
    setSaved(result.theme);
    setPreview(null);
    cacheTheme(result.theme);
    return result.theme;
  }, []);

  const value = useMemo(() => ({ theme: saved, active, setPreview, save }), [saved, active, save]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
