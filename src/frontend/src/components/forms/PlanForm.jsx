import { LIMITS, localDateString, PLAN_CATEGORIES, planFromTemplate } from '@move/shared';
import { useState } from 'react';
import { Field, FormError } from '../ui.jsx';
import { useSubmit } from './useSubmit.js';

let nextKey = 0;
const row = (item = {}) => ({
  key: `t${nextKey++}`,
  id: item.id ?? null,
  title: item.title ?? '',
  dueDate: item.dueDate ?? '',
});

/** A plan: name, category, dates and a list of dated tasks. */
export function PlanForm({ habit, template, onSubmit, onCancel, submitLabel, submittingLabel }) {
  const today = localDateString();
  const fromTemplate = template ? planFromTemplate(template, today) : null;
  const start = habit ?? fromTemplate;
  const d = start?.details ?? {};
  const [name, setName] = useState(start?.name ?? '');
  const [category, setCategory] = useState(d.category ?? 'personal');
  const [startDate, setStartDate] = useState(d.startDate ?? today);
  const [endDate, setEndDate] = useState(d.endDate ?? '');
  const [items, setItems] = useState(() => (start?.items?.length ? start.items : [{}]).map(row));
  const { errors, formError, submitting, submit } = useSubmit({
    kind: 'plan',
    editing: Boolean(habit),
    onSubmit,
  });

  const update = (key, field, value) =>
    setItems(items.map((i) => (i.key === key ? { ...i, [field]: value } : i)));

  const handleSubmit = (e) => {
    e.preventDefault();
    submit({
      name,
      details: { category, startDate, endDate: endDate || null },
      items: items.map(({ id, title, dueDate }) => ({ id, title, dueDate: dueDate || null })),
    });
  };

  return (
    <form className="stack" noValidate onSubmit={handleSubmit}>
      <FormError error={formError} />
      <Field label="Plan name" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            maxLength={LIMITS.habitName}
            placeholder="e.g. Exam preparation"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="field">
        <legend>Category</legend>
        <div className="coach__chips">
          {PLAN_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              className="chip"
              aria-pressed={category === c.key}
              onClick={() => setCategory(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
        {errors['details.category'] && <p className="field__error">{errors['details.category']}</p>}
      </fieldset>
      <div className="form-row">
        <Field label="Start" error={errors['details.startDate']}>
          {(props) => (
            <input
              {...props}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          )}
        </Field>
        <Field label="Finish by" optional error={errors['details.endDate']}>
          {(props) => (
            <input
              {...props}
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          )}
        </Field>
      </div>

      <fieldset className={`field${errors.items ? ' field--invalid' : ''}`}>
        <legend>Tasks</legend>
        <ol className="steps-editor">
          {items.map((item, i) => (
            <li key={item.key} className="steps-editor__row">
              <span className="steps-editor__num" aria-hidden="true">
                {i + 1}
              </span>
              <input
                aria-label={`Task ${i + 1}`}
                value={item.title}
                maxLength={LIMITS.planItemTitle}
                placeholder={`Task ${i + 1}`}
                onChange={(e) => update(item.key, 'title', e.target.value)}
              />
              <input
                type="date"
                className="steps-editor__date"
                aria-label={`Task ${i + 1} due date`}
                value={item.dueDate}
                onChange={(e) => update(item.key, 'dueDate', e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove task ${i + 1}`}
                onClick={() => setItems(items.filter((x) => x.key !== item.key))}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="actions">
          <button
            type="button"
            className="button button--quiet"
            disabled={items.length >= LIMITS.planItemsMax}
            onClick={() => setItems([...items, row()])}
          >
            + Add task
          </button>
        </div>
        {errors.items && <p className="field__error">{errors.items}</p>}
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
