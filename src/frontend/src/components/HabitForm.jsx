import { HABIT_GOAL_IDEAS, LIMITS, validateHabitInput, WEEKDAY_NAMES } from '@move/shared';
import { useState } from 'react';
import { GoalsEditor } from './GoalsEditor.jsx';
import { stepRow, StepsEditor } from './StepsEditor.jsx';
import { Field, FormError } from './ui.jsx';

const DEFAULT_TARGET_DAYS = 30;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

function initialValues(habit) {
  const schedule = habit?.schedule ?? { type: 'daily' };
  return {
    name: habit?.name ?? '',
    description: habit?.description ?? '',
    goals: habit?.details?.goals ?? [],
    scheduleType: schedule.type,
    days: schedule.type === 'weekdays' ? schedule.days : [1, 2, 3, 4, 5],
    count: schedule.type === 'times_per_week' ? schedule.count : 3,
    targetDays: habit?.targetDays ?? DEFAULT_TARGET_DAYS,
    noEnd: habit?.targetDays === null, // an existing habit that just keeps going
    steps: (habit?.steps ?? []).map(stepRow),
  };
}

function toPayload(values) {
  const schedule =
    values.scheduleType === 'weekdays'
      ? { type: 'weekdays', days: values.days }
      : values.scheduleType === 'times_per_week'
        ? { type: 'times_per_week', count: Number(values.count) }
        : { type: 'daily' };
  return {
    name: values.name,
    description: values.description,
    details: { goals: values.goals.filter((g) => g.trim()) },
    schedule,
    targetDays: values.noEnd || values.targetDays === '' ? null : Number(values.targetDays),
    steps: values.steps.map(({ id, title }) => ({ id, title })),
  };
}

/** Create/edit form. `onSubmit(payload)` may throw an ApiError with field errors. */
export function HabitForm({
  habit,
  template,
  submitLabel,
  submittingLabel,
  onSubmit,
  onCancel,
  className = 'stack surface',
}) {
  const [values, setValues] = useState(() =>
    initialValues(
      habit ??
        (template && {
          ...template,
          steps: (template.steps ?? []).map((title) => ({ title })),
        }),
    ),
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));
  const toggleDay = (day) =>
    set(
      'days',
      values.days.includes(day) ? values.days.filter((d) => d !== day) : [...values.days, day],
    );

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);
    const payload = toPayload(values);
    const check = validateHabitInput(payload);
    if (check.errors) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (error) {
      setErrors(error.fields || {});
      setFormError(error.message);
      setSubmitting(false);
    }
  };

  return (
    <form className={className} onSubmit={handleSubmit} noValidate>
      <FormError error={formError} />
      <Field label="Name" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={values.name}
            maxLength={LIMITS.habitName}
            placeholder="e.g. Walk for 20 minutes"
            onChange={(e) => set('name', e.target.value)}
          />
        )}
      </Field>
      <fieldset className="field">
        <legend>Your goal: why do you want this habit?</legend>
        <p className="field__hint">If you miss a day, we’ll remind you of it.</p>
        <GoalsEditor
          goals={values.goals}
          onChange={(goals) => set('goals', goals)}
          ideas={HABIT_GOAL_IDEAS}
          error={errors['details.goals']}
        />
      </fieldset>
      <Field label="Description" optional error={errors.description}>
        {(props) => (
          <textarea
            {...props}
            rows={3}
            value={values.description}
            maxLength={LIMITS.habitDescription}
            placeholder="e.g. what counts as done"
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>

      <fieldset className={`field${errors.schedule ? ' field--invalid' : ''}`}>
        <legend>How often</legend>
        <div className="choice-list">
          {[
            ['daily', 'Every day'],
            ['weekdays', 'On specific days'],
            ['times_per_week', 'A number of times each week'],
          ].map(([type, label]) => (
            <label key={type} className="choice">
              <input
                type="radio"
                name="scheduleType"
                value={type}
                checked={values.scheduleType === type}
                onChange={() => set('scheduleType', type)}
              />
              {label}
            </label>
          ))}
        </div>
        {values.scheduleType === 'weekdays' && (
          <div className="day-picker" role="group" aria-label="Days of the week">
            {WEEKDAYS.map((day) => (
              <label key={day} className="day-picker__day">
                <input
                  type="checkbox"
                  checked={values.days.includes(day)}
                  onChange={() => toggleDay(day)}
                />
                <span>{WEEKDAY_NAMES[day]}</span>
              </label>
            ))}
          </div>
        )}
        {values.scheduleType === 'times_per_week' && (
          <label className="inline-number">
            <input
              type="number"
              min={1}
              max={7}
              value={values.count}
              onChange={(e) => set('count', e.target.value)}
            />
            times per week, on any days
          </label>
        )}
        {errors.schedule && <p className="field__error">{errors.schedule}</p>}
      </fieldset>

      <fieldset className={`field${errors.targetDays ? ' field--invalid' : ''}`}>
        <legend>
          Target days <span className="muted">(optional)</span>
        </legend>
        <p className="field__hint">How many days you want to complete it.</p>
        <div className="choice-list">
          <label className="choice">
            <input
              type="radio"
              name="targetType"
              checked={!values.noEnd}
              onChange={() => set('noEnd', false)}
            />
            A number of days
          </label>
          {!values.noEnd && (
            <div className="inline-number inline-number--field choice__detail">
              <input
                type="number"
                inputMode="numeric"
                aria-label="Target days"
                aria-invalid={errors.targetDays ? true : undefined}
                aria-describedby={errors.targetDays ? 'target-days-error' : undefined}
                min={1}
                max={LIMITS.targetDaysMax}
                step={1}
                value={values.targetDays}
                onChange={(e) => set('targetDays', e.target.value)}
              />
              <span aria-hidden="true">days</span>
            </div>
          )}
          <label className="choice">
            <input
              type="radio"
              name="targetType"
              checked={values.noEnd}
              onChange={() => set('noEnd', true)}
            />
            Every day, no end date
          </label>
        </div>
        {errors.targetDays && (
          <p className="field__error" id="target-days-error">
            {errors.targetDays}
          </p>
        )}
      </fieldset>

      <StepsEditor
        steps={values.steps}
        onChange={(steps) => set('steps', steps)}
        habitName={values.name}
        error={errors.steps}
      />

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
