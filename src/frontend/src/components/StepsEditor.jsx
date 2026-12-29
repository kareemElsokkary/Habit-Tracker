import { LIMITS, suggestSteps } from '@move/shared';
import { useEffect, useRef, useState } from 'react';

let nextKey = 0;
export const stepRow = (step = {}) => ({
  key: `s${nextKey++}`,
  id: step.id ?? null,
  title: step.title ?? '',
});

/**
 * Editable list of a habit's steps: add, remove, reorder, and "Suggest steps"
 * from the habit's name. `steps` is [{ key, id, title }].
 */
export function StepsEditor({ steps, onChange, habitName, error }) {
  const [note, setNote] = useState(null);
  const listRef = useRef(null);
  const pendingFocus = useRef(null); // key of a newly added row to focus

  useEffect(() => {
    if (!pendingFocus.current) return;
    listRef.current?.querySelector(`[data-key="${pendingFocus.current}"]`)?.focus();
    pendingFocus.current = null;
  }, [steps]);

  const full = steps.length >= LIMITS.stepsMax;

  const add = () => {
    const row = stepRow();
    onChange([...steps, row]);
    pendingFocus.current = row.key;
    setNote(null);
  };

  const update = (key, title) => onChange(steps.map((s) => (s.key === key ? { ...s, title } : s)));
  const remove = (index) => onChange(steps.filter((_, i) => i !== index));
  const move = (index, delta) => {
    const next = [...steps];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    onChange(next);
  };

  const suggest = () => {
    const filled = steps.filter((s) => s.title.trim());
    const room = LIMITS.stepsMax - filled.length;
    const ideas = suggestSteps(
      habitName,
      filled.map((s) => s.title),
    ).slice(0, Math.max(room, 0));
    if (ideas.length === 0) {
      setNote(
        full
          ? 'This habit already has the maximum number of steps.'
          : 'No new suggestions for this habit.',
      );
      return;
    }
    onChange([...filled, ...ideas.map((title) => stepRow({ title }))]);
    setNote(
      `Added ${ideas.length} suggested step${ideas.length === 1 ? '' : 's'} based on the name. Change or remove any of them.`,
    );
  };

  return (
    <fieldset className={`field steps-field${error ? ' field--invalid' : ''}`}>
      <legend>
        Steps <span className="field__optional">(optional)</span>
      </legend>
      <p className="field__hint">
        Break the habit into small steps. You’ll tick them off on the Today screen.
      </p>
      {steps.length > 0 && (
        <ol className="steps-editor" ref={listRef}>
          {steps.map((step, i) => (
            <li key={step.key} className="steps-editor__row">
              <span className="steps-editor__num" aria-hidden="true">
                {i + 1}
              </span>
              <input
                data-key={step.key}
                aria-label={`Step ${i + 1}`}
                value={step.title}
                maxLength={LIMITS.stepTitle}
                placeholder={`Step ${i + 1}`}
                onChange={(e) => update(step.key, e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Move step ${i + 1} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <span aria-hidden="true">↑</span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move step ${i + 1} down`}
                disabled={i === steps.length - 1}
                onClick={() => move(i, 1)}
              >
                <span aria-hidden="true">↓</span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove step ${i + 1}`}
                onClick={() => remove(i)}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="actions">
        <button type="button" className="button button--quiet" onClick={add} disabled={full}>
          + Add step
        </button>
        <button
          type="button"
          className="button button--quiet"
          onClick={suggest}
          disabled={!habitName.trim()}
          title={habitName.trim() ? undefined : 'Type the habit name first'}
        >
          Suggest steps
        </button>
      </div>
      {note && (
        <p className="field__hint" role="status">
          {note}
        </p>
      )}
      {error && <p className="field__error">{error}</p>}
    </fieldset>
  );
}
