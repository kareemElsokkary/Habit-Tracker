import { daysBetween, PLAN_CATEGORIES } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { playAward } from '../sound/sounds.js';
import { ErrorToast, useNotify } from '../toast/ToastContext.jsx';
import { formatDayMonth } from '../lib/format.js';

/** A plan on Today: progress through its tasks and a checklist with due dates. */
export function PlanCard({ item, date, onSaved, showKind = false }) {
  const { habit } = item;
  const notify = useNotify();
  const [items, setItems] = useState(habit.items ?? []);
  const [synced, setSynced] = useState(habit.items);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  if (synced !== habit.items) {
    setSynced(habit.items);
    setItems(habit.items ?? []);
  }

  const toggle = async (task) => {
    const done = !task.doneOn;
    setItems(items.map((i) => (i.id === task.id ? { ...i, doneOn: done ? date : null } : i)));
    setBusyId(task.id);
    setError(null);
    try {
      await api.setPlanItem(habit.id, task.id, done ? { done, date } : { done });
      if (done && items.every((i) => i.doneOn || i.id === task.id)) {
        playAward();
        notify(`Plan completed: “${habit.name}”. It is in your record now.`, 'win');
      }
      onSaved();
    } catch (e) {
      setItems(items);
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const doneCount = items.filter((i) => i.doneOn).length;
  const complete = items.length > 0 && doneCount === items.length;
  const percent = items.length ? Math.round((doneCount / items.length) * 100) : 0;
  const category = PLAN_CATEGORIES.find((c) => c.key === habit.details?.category)?.label;
  const { startDate, endDate } = habit.details ?? {};
  const nameId = `plan-${habit.id}`;

  return (
    <li className={`plan-card${complete ? ' plan-card--complete' : ''}`} aria-labelledby={nameId}>
      <div className="plan-card__head">
        <div>
          <Link id={nameId} to={`/habits/${habit.id}`} className="track__name">
            {habit.name}
          </Link>
          <p className="track__meta">
            {showKind && <span className="kind-badge">Plan</span>}
            {category}
            {startDate && `, ${formatDayMonth(startDate)}`}
            {endDate && ` to ${formatDayMonth(endDate)}`}
          </p>
        </div>
        <p className="plan-card__count">
          {doneCount}/{items.length} tasks
        </p>
      </div>
      <div
        className="target__bar plan-card__bar"
        role="progressbar"
        aria-label={`${habit.name}: tasks done`}
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={doneCount}
      >
        <span className="target__fill" style={{ width: `${percent}%` }} />
      </div>
      {complete && <p className="plan-card__complete">Plan complete. Well done!</p>}
      <ul className="plan-tasks">
        {items.map((task) => {
          const overdue = !task.doneOn && task.dueDate && daysBetween(task.dueDate, date) > 0;
          const dueToday = !task.doneOn && task.dueDate === date;
          return (
            <li key={task.id}>
              <label className={`steps__item${task.doneOn ? ' is-done' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(task.doneOn)}
                  disabled={busyId === task.id}
                  onChange={() => toggle(task)}
                />
                <span>{task.title}</span>
                {task.dueDate && (
                  <small
                    className={`plan-tasks__due${overdue ? ' is-overdue' : ''}${dueToday ? ' is-today' : ''}`}
                  >
                    {overdue ? 'Overdue: ' : dueToday ? 'Due today' : ''}
                    {dueToday ? '' : formatDayMonth(task.dueDate)}
                  </small>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      <ErrorToast message={error} />
    </li>
  );
}
