import { addDays, localDateString, validateDateRange } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Achievements } from './Achievements.jsx';
import { CalendarOverview } from './CalendarOverview.jsx';
import { RecordList } from './RecordList.jsx';
import { ErrorMessage, Field, Loading } from './ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatDayMonth } from '../lib/format.js';

const PRESETS = [
  ['Last 7 days', 7],
  ['Last 30 days', 30],
  ['Last 90 days', 90],
];

function ProgressBar({ completed, missed, label }) {
  const total = completed + missed;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return (
    <div className="bar" role="img" aria-label={`${label}: ${completed} done, ${missed} missed`}>
      <span className="bar__done" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * The whole story in one place: progress, calendar, achievements and the
 * record of every day. Shown on the Progress page.
 */
export function ProgressOverview({ onSelectDate }) {
  const today = localDateString();
  const [range, setRange] = useState({ from: addDays(today, -6), to: today });
  const [draft, setDraft] = useState(range);
  const [errors, setErrors] = useState({});

  const { data, loading, error, reload } = useAsync(
    () => api.dashboardSummary(range),
    [range.from, range.to],
  );

  const applyRange = (next) => {
    const check = validateDateRange(next.from, next.to);
    setDraft(next);
    if (check.errors) return setErrors(check.errors);
    setErrors({});
    setRange(next);
  };

  const activePreset = PRESETS.find(
    ([, days]) => range.to === today && range.from === addDays(today, 1 - days),
  );
  const totals = data?.totals;

  return (
    <div className="overview">
      <section className="stack" aria-labelledby="overview-progress">
        <h2 id="overview-progress">Your progress</h2>

        <div className="range surface">
          <div className="range__presets" role="group" aria-label="Quick ranges">
            {PRESETS.map(([label, days]) => (
              <button
                key={days}
                type="button"
                className="chip"
                aria-pressed={activePreset?.[1] === days}
                onClick={() => applyRange({ from: addDays(today, 1 - days), to: today })}
              >
                {label}
              </button>
            ))}
          </div>
          <form
            className="range__custom"
            onSubmit={(e) => {
              e.preventDefault();
              applyRange(draft);
            }}
            noValidate
          >
            <Field label="From" error={errors.from}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={draft.from}
                  onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                />
              )}
            </Field>
            <Field label="To" error={errors.to}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={draft.to}
                  onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                />
              )}
            </Field>
            <button type="submit" className="button button--quiet">
              Show range
            </button>
          </form>
        </div>

        {error ? (
          <ErrorMessage error={error} onRetry={reload} />
        ) : !data ? (
          <Loading label="Loading your progress…" />
        ) : (
          <div className="stack" aria-busy={loading}>
            <p className="muted">
              {formatDayMonth(data.from)} to {formatDayMonth(data.to)}
            </p>
            {totals.tracked === 0 ? (
              <div className="empty">
                <p>
                  No days tracked in this period. Mark your habits on the Today screen and your
                  progress appears here.
                </p>
                <Link className="button button--primary" to="/">
                  Go to Today
                </Link>
              </div>
            ) : (
              <>
                <div className="totals">
                  <p className="totals__rate">
                    <span className="totals__number">{totals.completionRate}%</span>
                    <span>of tracked days done</span>
                  </p>
                  <dl className="totals__counts">
                    <div>
                      <dt>Done</dt>
                      <dd data-testid="total-completed">{totals.completed}</dd>
                    </div>
                    <div>
                      <dt>Missed</dt>
                      <dd data-testid="total-missed">{totals.missed}</dd>
                    </div>
                  </dl>
                </div>
                <h3>By habit</h3>
                <ul className="habit-stats">
                  {data.habits.map((h) => (
                    <li key={h.habitId}>
                      <div className="habit-stats__head">
                        <Link to={`/habits/${h.habitId}`}>{h.name}</Link>
                        {h.isArchived && <span className="muted"> (archived)</span>}
                        <span className="habit-stats__nums">
                          {h.completed} done, {h.missed} missed
                        </span>
                      </div>
                      <ProgressBar completed={h.completed} missed={h.missed} label={h.name} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
      <div className="overview__pair">
        <CalendarOverview selectedDate={today} today={today} onSelect={onSelectDate} />
        <Achievements />
      </div>
      <RecordList />
    </div>
  );
}
