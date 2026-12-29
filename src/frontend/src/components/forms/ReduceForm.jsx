import {
  daysToTarget,
  everyText,
  LIMITS,
  limitPreview,
  localDateString,
  REDUCE_EVERY_OPTIONS,
  REDUCE_PACES,
  reachDate,
  suggestEmoji,
  suggestReducePlan,
} from '@move/shared';
import { useState } from 'react';
import { formatDayMonth } from '../../lib/format.js';
import { EmojiPicker } from '../HabitEmoji.jsx';
import { Field, FormError } from '../ui.jsx';
import { useSubmit } from './useSubmit.js';

const toNumber = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * Reduce something step by step: what, how much per day now, the goal, and
 * how fast the daily limit drops (a preset pace or your own step).
 */
export function ReduceForm({ habit, template, onSubmit, onCancel, submitLabel, submittingLabel }) {
  const today = localDateString();
  const d = habit?.details;
  const [name, setName] = useState(habit?.name ?? template?.name ?? '');
  const [emoji, setEmoji] = useState(d?.emoji ?? null); // null: follows the name
  const [unit, setUnit] = useState(d?.unit ?? template?.unit ?? '');
  const [start, setStart] = useState(d?.start ?? template?.start ?? '');
  const [target, setTarget] = useState(d?.target ?? template?.target ?? 0);
  const [pace, setPace] = useState(habit ? 'custom' : (template?.pace ?? 'steady'));
  const [step, setStep] = useState(d?.step ?? 1);
  const [every, setEvery] = useState(d?.every ?? 3);
  const from = d?.from ?? today;
  const { errors, formError, submitting, submit } = useSubmit({
    kind: 'reduce',
    editing: Boolean(habit),
    onSubmit,
  });

  const startN = toNumber(start);
  const targetN = toNumber(target);
  const ready = startN > 0 && targetN >= 0 && targetN < startN;
  // Preset paces work out the step; "My own" uses the step and pace you enter.
  const planned =
    pace === 'custom'
      ? { step: toNumber(step), every: Number(every) }
      : ready
        ? suggestReducePlan(startN, targetN, pace)
        : { step: toNumber(step), every: Number(every) };
  const plan = { start: startN, target: targetN, step: planned.step, every: planned.every, from };
  const valid = ready && plan.step > 0 && plan.step <= startN - targetN;

  const handleSubmit = (e) => {
    e.preventDefault();
    submit({
      name,
      details: {
        unit,
        start: startN,
        target: targetN,
        step: plan.step,
        every: plan.every,
        from,
        ...(emoji && { emoji }),
      },
    });
  };

  return (
    <form className="stack" noValidate onSubmit={handleSubmit}>
      <FormError error={formError} />
      <Field label="What do you want to reduce?" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            maxLength={LIMITS.habitName}
            placeholder="e.g. Coffee"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <EmojiPicker value={emoji ?? suggestEmoji('reduce', name)} onChange={setEmoji} />
      <div className="form-row">
        <Field label="Counted in" error={errors['details.unit']}>
          {(props) => (
            <input
              {...props}
              value={unit}
              maxLength={20}
              placeholder="cups, minutes…"
              onChange={(e) => setUnit(e.target.value)}
            />
          )}
        </Field>
        <Field label="Per day now" error={errors['details.start']}>
          {(props) => (
            <input
              {...props}
              type="number"
              min={0}
              step="any"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          )}
        </Field>
        <Field label="Your goal per day" error={errors['details.target']}>
          {(props) => (
            <input
              {...props}
              type="number"
              min={0}
              step="any"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          )}
        </Field>
      </div>

      <fieldset className="field">
        <legend>How fast should the limit go down?</legend>
        <div className="coach__chips">
          {REDUCE_PACES.map((p) => (
            <button
              key={p.key}
              type="button"
              className="chip"
              aria-pressed={pace === p.key}
              onClick={() => setPace(p.key)}
            >
              {p.label}: {everyText(p.every)}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            aria-pressed={pace === 'custom'}
            onClick={() => {
              setStep(planned.step || 1);
              setEvery(planned.every || 3);
              setPace('custom');
            }}
          >
            My own
          </button>
        </div>
        {pace === 'custom' && (
          <div className="form-row">
            <Field label="Lower by" error={errors['details.step']}>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min={0.1}
                  step="any"
                  value={step}
                  onChange={(e) => setStep(e.target.value)}
                />
              )}
            </Field>
            <Field label="How often" error={errors['details.every']}>
              {(props) => (
                <select {...props} value={every} onChange={(e) => setEvery(Number(e.target.value))}>
                  {REDUCE_EVERY_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {everyText(n)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        )}
        {pace !== 'custom' && errors['details.step'] && (
          <p className="field__error">{errors['details.step']}</p>
        )}
      </fieldset>

      {valid ? (
        <div className="reduce-preview" aria-live="polite">
          <p>
            <b>
              {plan.step} {unit || 'less'} less {everyText(plan.every)}.
            </b>{' '}
            You reach {plan.target} {unit} a day on <b>{formatDayMonth(reachDate(plan))}</b> (
            {daysToTarget(plan)} days).
          </p>
          <ol className="reduce-preview__steps" aria-label="Coming daily limits">
            {limitPreview(plan, from, 6).map((s) => (
              <li key={s.date}>
                <span>{s.date === today ? 'Today' : formatDayMonth(s.date)}</span>
                <b>{s.limit}</b>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="field__hint">
          Fill in how much you have now and a lower goal to see your plan.
        </p>
      )}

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
