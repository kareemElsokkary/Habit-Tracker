import { useState } from 'react';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { api } from '../api/client.js';

/**
 * The habit's steps for one day as checkboxes. Ticks save straight away;
 * when the last step is ticked, `onAllDone` is called so the habit can be
 * marked done.
 */
export function StepChecklist({ habit, date, checkedStepIds, disabled, onAllDone }) {
  const [checked, setChecked] = useState(() => new Set(checkedStepIds));
  const [synced, setSynced] = useState(checkedStepIds);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  // Take the server's view again after the day's data reloads.
  if (synced !== checkedStepIds) {
    setSynced(checkedStepIds);
    setChecked(new Set(checkedStepIds));
  }

  const toggle = async (stepId) => {
    const nowChecked = !checked.has(stepId);
    const next = new Set(checked);
    if (nowChecked) next.add(stepId);
    else next.delete(stepId);
    setChecked(next); // optimistic
    setBusyId(stepId);
    setError(null);
    try {
      if (nowChecked) await api.checkStep(habit.id, stepId, date);
      else await api.uncheckStep(habit.id, stepId, date);
      if (nowChecked && habit.steps.every((s) => next.has(s.id))) onAllDone();
    } catch (e) {
      setChecked(checked); // undo the optimistic change
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const doneCount = habit.steps.filter((s) => checked.has(s.id)).length;

  return (
    <div className="steps">
      <p className="steps__count" id={`steps-${habit.id}`}>
        {doneCount}/{habit.steps.length} steps
      </p>
      <ul className="steps__list" aria-labelledby={`steps-${habit.id}`}>
        {habit.steps.map((step) => (
          <li key={step.id}>
            <label className={`steps__item${checked.has(step.id) ? ' is-done' : ''}`}>
              <input
                type="checkbox"
                checked={checked.has(step.id)}
                disabled={disabled || busyId === step.id}
                onChange={() => toggle(step.id)}
              />
              <span>{step.title}</span>
            </label>
          </li>
        ))}
      </ul>
      <ErrorToast message={error} />
    </div>
  );
}
