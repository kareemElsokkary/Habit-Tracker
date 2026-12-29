import { formatSteps, kindInfo, missReasonLabel } from '@move/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatLongDate } from '../lib/format.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { ErrorMessage, Loading } from './ui.jsx';

const FILTERS = [
  [null, 'All'],
  ['completed', 'Done'],
  ['missed', 'Missed'],
];

function statusWord({ kind, status }) {
  if (kind === 'plan') return 'Completed';
  if (kind === 'giveup') return status === 'completed' ? 'Stayed free' : 'Slipped';
  return status === 'completed' ? 'Done' : 'Missed';
}

/** Entries come newest first, so each day is one run of entries. */
function byDay(entries) {
  const days = [];
  for (const entry of entries) {
    if (days.at(-1)?.date !== entry.date) days.push({ date: entry.date, entries: [] });
    days.at(-1).entries.push(entry);
  }
  return days;
}

/** Every day ever recorded, for all habits, newest first. */
export function RecordList() {
  const [status, setStatus] = useState(null);
  const [record, setRecord] = useState(null); // { entries, total }
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .record({ status, offset })
      .then((page) => {
        if (cancelled) return;
        setError(null);
        setRecord((prev) => ({
          total: page.total,
          entries: offset === 0 ? page.entries : [...prev.entries, ...page.entries],
        }));
      })
      .catch((e) => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, [status, offset, attempt]);

  const filter = (next) => {
    if (next === status) return;
    setStatus(next);
    setOffset(0);
    setRecord(null);
  };

  return (
    <section className="side-card record" aria-labelledby="record-title">
      <header className="side-card__head">
        <h2 id="record-title">Record</h2>
        {record && <span className="side-card__pill">{record.total}</span>}
      </header>
      <div className="range__presets" role="group" aria-label="Show in the record">
        {FILTERS.map(([key, label]) => (
          <button
            key={label}
            type="button"
            className="chip"
            aria-pressed={status === key}
            onClick={() => filter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorMessage error={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !record ? (
        <Loading label="Loading your record…" />
      ) : record.entries.length === 0 ? (
        <p className="side-card__empty">Nothing recorded yet.</p>
      ) : (
        <>
          <ul className="record__days">
            {byDay(record.entries).map((day) => (
              <li key={day.date}>
                <h3 className="record__date">{formatLongDate(day.date)}</h3>
                <ul className="record__entries">
                  {day.entries.map((e) => (
                    <li key={e.id}>
                      <span className="record__name">
                        <HabitEmoji habit={e} />
                        <Link to={`/habits/${e.habitId}`}>{e.habitName}</Link>
                        <small>
                          {[
                            e.kind !== 'habit' && kindInfo(e.kind).label,
                            e.round > 1 && `Round ${e.round}`,
                            e.amount !== null && `${formatSteps(e.amount)} ${e.unit ?? ''}`.trim(),
                            e.failureCategory && missReasonLabel(e.failureCategory),
                            e.isArchived && 'archived',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </small>
                      </span>
                      <span className={`record__status record__status--${e.status}`}>
                        {statusWord(e)}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {record.entries.length < record.total && (
            <button
              type="button"
              className="button button--quiet"
              onClick={() => setOffset(record.entries.length)}
            >
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}
