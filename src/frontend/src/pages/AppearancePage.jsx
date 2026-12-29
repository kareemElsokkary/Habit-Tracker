import {
  CUSTOM_COLORS,
  DEFAULT_THEME,
  normalizeTheme,
  THEME_MODES,
  THEME_PRESETS,
} from '@move/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotify } from '../toast/ToastContext.jsx';
import { useTheme } from '../theme/ThemeContext.jsx';

const sameTheme = (a, b) => JSON.stringify(normalizeTheme(a)) === JSON.stringify(normalizeTheme(b));

/**
 * Pick a theme, light or dark mode, and your own colours. Changes show across
 * the app straight away; Save keeps them on your account, and leaving without
 * saving goes back to the saved theme.
 */
export function AppearancePage() {
  const { theme, setPreview, save } = useTheme();
  const [draft, setDraft] = useState(theme);
  const [touched, setTouched] = useState(false);
  const [synced, setSynced] = useState(theme);
  const notify = useNotify();
  const [saving, setSaving] = useState(false);

  // The saved theme can arrive from the API after the page opens.
  if (synced !== theme) {
    setSynced(theme);
    if (!touched) setDraft(theme);
  }

  const dirty = !sameTheme(draft, theme);
  useEffect(() => {
    setPreview(dirty ? draft : null);
  }, [draft, dirty, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const update = (changes) => {
    setTouched(true);
    setDraft((d) => ({ ...d, ...changes }));
  };
  const setColor = (key, value) => update({ colors: { ...draft.colors, [key]: value } });
  const clearColor = (key) => {
    const { [key]: _removed, ...rest } = draft.colors;
    update({ colors: rest });
  };

  const preset = THEME_PRESETS.find((p) => p.key === draft.preset) ?? THEME_PRESETS[0];
  const hasCustom = Object.keys(draft.colors).length > 0;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await save(draft);
      setTouched(false);
      notify('Appearance saved.');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="stack appearance">
      <header>
        <h1>Appearance</h1>
        <p className="muted">
          Changes show straight away. Save to keep them on your account, on any device.
        </p>
      </header>

      <form className="appearance__layout" onSubmit={handleSubmit}>
        <div className="stack">
          <fieldset className="surface appearance__group">
            <legend>Theme</legend>
            <div className="theme-options">
              {THEME_PRESETS.map((p) => (
                <label
                  key={p.key}
                  className={`theme-option${draft.preset === p.key ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="preset"
                    value={p.key}
                    checked={draft.preset === p.key}
                    onChange={() => update({ preset: p.key })}
                  />
                  <span className="theme-option__swatches" aria-hidden="true">
                    {[p.ink, p.colors.primary, p.colors.done, p.colors.missed, p.colors.win].map(
                      (c) => (
                        <span key={c} style={{ background: c }} />
                      ),
                    )}
                  </span>
                  <span className="theme-option__name">{p.label}</span>
                  <small>{p.description}</small>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="surface appearance__group">
            <legend>Mode</legend>
            <div className="mode-options">
              {THEME_MODES.map((m) => (
                <label key={m.key} className="chip mode-option">
                  <input
                    type="radio"
                    name="mode"
                    value={m.key}
                    checked={draft.mode === m.key}
                    onChange={() => update({ mode: m.key })}
                  />
                  {m.label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="surface appearance__group">
            <legend>Your colours</legend>
            <p className="field__hint">
              Change any colour of the {preset.label} theme. Text on it stays easy to read: if a
              colour is too light, the app darkens it where it’s used for text.
            </p>
            <ul className="color-options">
              {CUSTOM_COLORS.map((c) => {
                const custom = draft.colors[c.key];
                const id = `color-${c.key}`;
                return (
                  <li key={c.key} className="color-option">
                    <input
                      id={id}
                      type="color"
                      value={custom ?? preset.colors[c.key]}
                      onChange={(e) => setColor(c.key, e.target.value)}
                      aria-describedby={`${id}-hint`}
                    />
                    <span className="color-option__text">
                      <label htmlFor={id}>{c.label}</label>
                      <small id={`${id}-hint`}>
                        {c.hint}
                        {custom ? ' (your colour)' : ''}
                      </small>
                    </span>
                    {custom && (
                      <button
                        type="button"
                        className="button button--link"
                        onClick={() => clearColor(c.key)}
                      >
                        Use theme colour<span className="visually-hidden"> for {c.label}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <div className="actions">
            <button type="submit" className="button button--primary" disabled={saving || !dirty}>
              {saving ? 'Saving…' : 'Save appearance'}
            </button>
            {dirty && (
              <button
                type="button"
                className="button button--quiet"
                onClick={() => {
                  setDraft(theme);
                  setTouched(false);
                }}
              >
                Undo changes
              </button>
            )}
            {(hasCustom || !sameTheme(draft, DEFAULT_THEME)) && (
              <button
                type="button"
                className="button button--quiet"
                onClick={() => update({ ...DEFAULT_THEME, colors: {} })}
              >
                Reset to default
              </button>
            )}
            <Link to="/" className="button button--link">
              Back to Today
            </Link>
          </div>
        </div>

        <aside className="appearance__preview" aria-label="Preview">
          <p className="appearance__preview-title">Preview</p>
          <ThemePreview />
        </aside>
      </form>
    </section>
  );
}

/** A small, static Today screen made from the app's own styles. */
function ThemePreview() {
  return (
    <div className="theme-preview" aria-hidden="true">
      <div className="kind-tabs">
        <span className="kind-tab" aria-pressed="true">
          All <span className="kind-tab__count">3</span>
        </span>
        <span className="kind-tab">
          Habits <span className="kind-tab__count">2</span>
        </span>
      </div>
      <ul className="track-list">
        <li className="track track--completed">
          <div className="track__info">
            <span className="track__name">Morning run</span>
            <p className="track__meta">Every day</p>
            <div className="target">
              <span className="target__bar">
                <span className="target__fill" style={{ width: '62%' }} />
              </span>
              <span className="target__text">19/30 days</span>
            </div>
          </div>
          <div className="track__controls">
            <span className="toggle toggle--done" aria-pressed="true">
              Done
            </span>
          </div>
        </li>
        <li className="track track--missed">
          <div className="track__info">
            <span className="track__name">Read 20 pages</span>
            <p className="track__meta">Missed today: try again tomorrow</p>
            <div className="target target--reached">
              <span className="target__bar">
                <span className="target__fill" style={{ width: '100%' }} />
              </span>
              <span className="target__text">Target reached!</span>
            </div>
          </div>
          <div className="track__controls">
            <span className="toggle toggle--missed" aria-pressed="true">
              Missed
            </span>
          </div>
        </li>
      </ul>
      <div className="theme-preview__footer">
        <span className="button button--primary">+ New habit</span>
        <span className="theme-preview__link">See progress</span>
      </div>
    </div>
  );
}
