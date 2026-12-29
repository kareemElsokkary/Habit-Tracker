import { LIMITS } from '@move/shared';
import { useState } from 'react';
import { useClimb } from '../climb/ClimbContext.jsx';
import { Field } from './ui.jsx';

/** Raise an achieved habit's target: the days already done still count. */
export function BiggerTargetForm({ climb, onSaved, onCancel }) {
  const { raiseTarget } = useClimb();
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const done = climb.targetDays;
  const days = Number(value);
  const valid = Number.isInteger(days) && days > done && days <= LIMITS.targetDaysMax;

  const submit = async (event) => {
    event.preventDefault();
    if (!valid) {
      setError(`Enter a whole number from ${done + 1} to ${LIMITS.targetDaysMax}.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await raiseTarget(climb.habitId, days);
      onSaved();
    } catch (e) {
      setError(e.fields?.targetDays ?? e.message);
      setSaving(false);
    }
  };

  return (
    <form className="bigger" onSubmit={submit} noValidate>
      <Field
        label="New target days"
        hint={`More than ${done}. The ${done === 1 ? 'day' : `${done} days`} you completed still ${done === 1 ? 'counts' : 'count'}.`}
        error={error}
      >
        {(props) => (
          <input
            {...props}
            type="number"
            autoFocus
            inputMode="numeric"
            min={done + 1}
            max={LIMITS.targetDaysMax}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
      <p className="bigger__left" aria-live="polite">
        {valid && `${days} − ${done} = ${days - done} ${days - done === 1 ? 'day' : 'days'} to go`}
      </p>
      <div className="actions">
        <button type="submit" className="button button--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save new target'}
        </button>
        <button type="button" className="button button--quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
