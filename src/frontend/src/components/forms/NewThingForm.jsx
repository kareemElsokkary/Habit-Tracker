import { LIMITS, localDateString } from '@move/shared';
import { useState } from 'react';
import { Field, FormError } from '../ui.jsx';
import { useSubmit } from './useSubmit.js';

/** "Try something new": something to do once, on a chosen day or "not planned yet". */
export function NewThingForm({
  habit,
  template,
  onSubmit,
  onCancel,
  submitLabel,
  submittingLabel,
}) {
  const today = localDateString();
  const [name, setName] = useState(habit?.name ?? template?.name ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [planned, setPlanned] = useState(Boolean(habit?.details?.tryDate));
  const [tryDate, setTryDate] = useState(habit?.details?.tryDate ?? today);
  const { errors, formError, submitting, submit } = useSubmit({
    kind: 'new',
    editing: Boolean(habit),
    onSubmit,
  });

  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit({ name, description, details: { tryDate: planned ? tryDate : null } });
      }}
    >
      <FormError error={formError} />
      <Field label="What do you want to try?" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            maxLength={LIMITS.habitName}
            placeholder="e.g. Cook a dish from another country"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <Field label="Notes" optional error={errors.description}>
        {(props) => (
          <textarea
            {...props}
            rows={2}
            value={description}
            maxLength={LIMITS.habitDescription}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="field">
        <legend>When will you try it?</legend>
        <div className="choice-list">
          <label className="choice">
            <input type="radio" name="when" checked={planned} onChange={() => setPlanned(true)} />
            Pick a day
          </label>
          <label className="choice">
            <input type="radio" name="when" checked={!planned} onChange={() => setPlanned(false)} />
            Not planned yet
          </label>
        </div>
        {planned ? (
          <input
            type="date"
            aria-label="Day to try it"
            className="inline-date"
            min={habit ? undefined : today}
            value={tryDate}
            onChange={(e) => setTryDate(e.target.value)}
          />
        ) : (
          <p className="field__hint">
            It waits on your Today screen. Press “I tried it” whenever you do it.
          </p>
        )}
        {errors['details.tryDate'] && <p className="field__error">{errors['details.tryDate']}</p>}
      </fieldset>
      <div className="actions">
        <button type="submit" className="button button--primary" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
        <button
          type="button"
          className="button button--quiet"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
