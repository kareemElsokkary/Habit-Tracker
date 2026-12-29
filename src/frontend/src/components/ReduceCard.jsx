import { localDateString, round1 } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { formatDayMonth, formatWeekdayShort } from '../lib/format.js';

/**
 * A reduce goal on Today: today's limit with a −/+ counter, how much is left,
 * when the limit drops next, and the last 7 days.
 */
export function ReduceCard({ item, date, onSaved, showKind = false }) {
  const { habit, trackable, reduce: r } = item;
  const [amount, setAmount] = useState(r.amount);
  const [synced, setSynced] = useState(r.amount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const unit = r.unit;

  if (synced !== r.amount) {
    setSynced(r.amount);
    setAmount(r.amount);
  }

  const save = async (next) => {
    const value = Math.max(0, round1(next));
    setAmount(value);
    setSaving(true);
    setError(null);
    try {
      await api.setAmount(habit.id, date, value);
      onSaved();
    } catch (e) {
      setAmount(r.amount);
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const over = amount > r.limit;
  const left = Math.max(0, round1(r.limit - amount));
  const status = over
    ? `${round1(amount - r.limit)} ${unit} over today’s limit`
    : left === 0
      ? r.limit === 0
        ? 'Zero today: keep it that way.'
        : 'Limit reached: no more today.'
      : `${left} ${unit} left today`;
  const fill = r.limit > 0 ? Math.min(100, (amount / r.limit) * 100) : amount > 0 ? 100 : 0;
  const tomorrow = r.next && r.next.date === nextDay(date);
  const nameId = `reduce-${habit.id}`;

  return (
    <li className={`reduce-card${over ? ' reduce-card--over' : ''}`} aria-labelledby={nameId}>
      <div className="reduce-card__head">
        <div>
          <Link id={nameId} to={`/habits/${habit.id}`} className="track__name">
            <HabitEmoji habit={habit} />
            {habit.name}
          </Link>
          <p className="track__meta">
            {showKind && <span className="kind-badge">Reduce</span>}
            From {r.first} to {r.target} {unit} a day
            {r.target < r.limit ? `, goal reached on ${formatDayMonth(r.reachDate)}` : ''}
          </p>
        </div>
        <p className="reduce-card__limit">
          <b>{r.limit}</b>
          <span>
            {unit} limit {date === localDateString() ? 'today' : 'this day'}
          </span>
        </p>
      </div>

      {trackable.ok ? (
        <div className="reduce-card__counter" role="group" aria-label={`Amount of ${habit.name}`}>
          <button
            type="button"
            className="counter-button"
            aria-label={`One less ${unit}`}
            disabled={saving || amount <= 0}
            onClick={() => save(amount - 1)}
          >
            −
          </button>
          <output className="reduce-card__amount" aria-live="polite">
            {amount} <small>{unit}</small>
          </output>
          <button
            type="button"
            className="counter-button"
            aria-label={`One more ${unit}`}
            disabled={saving}
            onClick={() => save(amount + 1)}
          >
            +
          </button>
          <div className="reduce-card__meter" aria-hidden="true">
            <span style={{ width: `${fill}%` }} />
          </div>
        </div>
      ) : (
        <p className="track__off-note">{trackable.message}</p>
      )}
      <p className={`reduce-card__status${over ? ' is-over' : ''}`}>{status}</p>
      <ErrorToast message={error} />
      <p className="reduce-card__next">
        {r.next
          ? `${tomorrow ? 'Tomorrow' : formatDayMonth(r.next.date)} the limit drops to ${r.next.limit} ${unit}.`
          : `You’re at your goal: ${r.target} ${unit} a day.`}
      </p>
      <ol className="reduce-week" aria-label="Last 7 days">
        {r.week.map((d) => {
          const state = d.amount === null ? 'none' : d.amount <= d.limit ? 'ok' : 'over';
          return (
            <li key={d.date} className={`reduce-week__day reduce-week__day--${state}`}>
              <span>{formatWeekdayShort(d.date)}</span>
              <b>{d.amount === null ? '–' : d.amount}</b>
              <small>of {d.limit}</small>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

function nextDay(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
