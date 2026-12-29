import { addMonths, daysBetween, isoWeekday, localDateString, parseDate } from '@move/shared';
import { useState } from 'react';
import { api } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';
import { formatDayMonth, formatLongDate } from '../lib/format.js';
import { dayHeat, heatProps } from '../lib/scoreTone.js';
import { ErrorToast, useNotify } from '../toast/ToastContext.jsx';
import { Modal } from './Modal.jsx';

const WEEKDAY_HEADS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const monthLabel = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function tone(day, today) {
  if (daysBetween(today, day.date) > 0) return 'future';
  if (day.completed && day.missed) return 'mixed';
  if (day.missed) return 'missed';
  if (day.completed) return 'done';
  return 'none';
}

function describeDay(day) {
  const parts = [];
  if (day.completed) parts.push(`${day.completed} done`);
  if (day.missed) parts.push(`${day.missed} missed`);
  return `${formatLongDate(day.date)}: ${parts.length ? parts.join(', ') : 'nothing tracked'}`;
}

/**
 * Month grid in the score colours: dark green when all was done, red when all
 * was missed, and a shade in between for a mixed day. Clicking a day opens it on the Today screen.
 * `refreshKey` changes whenever an entry is saved so the grid stays current.
 */
export function CalendarOverview({ selectedDate, today, onSelect, refreshKey }) {
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [followedDate, setFollowedDate] = useState(selectedDate);

  // Follow the selected day into another month (e.g. via the week strip).
  if (followedDate !== selectedDate) {
    setFollowedDate(selectedDate);
    setMonth(selectedDate.slice(0, 7));
  }

  const notify = useNotify();
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetError, setResetError] = useState(null);

  const { data, error, reload } = useAsync(() => api.calendarMonth(month), [month, refreshKey]);
  const current = data?.month === month ? data : null;
  const offset = isoWeekday(`${month}-01`) - 1;
  const isLatestMonth = month >= today.slice(0, 7);
  const totals = current?.totals;

  const change = async (request, message) => {
    setSaving(true);
    setResetError(null);
    try {
      await request();
      notify(message);
      setConfirming(false);
      await reload();
    } catch (e) {
      setResetError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="side-card calendar" aria-labelledby="calendar-title">
      <header className="calendar__head">
        <button
          type="button"
          className="calendar__step"
          aria-label="Previous month"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h2 id="calendar-title" aria-live="polite">
          {monthLabel.format(parseDate(`${month}-01`))}
        </h2>
        <button
          type="button"
          className="calendar__step"
          aria-label="Next month"
          disabled={isLatestMonth}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <span aria-hidden="true">›</span>
        </button>
      </header>

      {error ? (
        <div className="status status--error" role="alert">
          <p>Could not load the calendar.</p>
          <button type="button" className="button button--link" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="calendar__grid" aria-busy={!current}>
            {WEEKDAY_HEADS.map((h, i) => (
              <span key={i} className="calendar__weekday" aria-hidden="true">
                {h}
              </span>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <span key={`pad-${i}`} aria-hidden="true" />
            ))}
            {(current?.days ?? []).map((day) => {
              const t = tone(day, today);
              return (
                <button
                  key={day.date}
                  type="button"
                  {...heatProps(
                    t === 'future' ? null : dayHeat(day),
                    `calendar__day calendar__day--${t}${day.date === selectedDate ? ' is-selected' : ''}${day.date === today ? ' is-today' : ''}`,
                  )}
                  disabled={t === 'future'}
                  aria-pressed={day.date === selectedDate}
                  aria-label={describeDay(day)}
                  title={describeDay(day)}
                  onClick={() => onSelect(day.date)}
                >
                  {Number(day.date.slice(8))}
                </button>
              );
            })}
          </div>
          {totals && (
            <footer className="calendar__foot">
              <span>
                <i {...heatProps(5, 'calendar__dot')} aria-hidden="true" />
                {totals.completed} done
              </span>
              <span>
                <i {...heatProps(0, 'calendar__dot')} aria-hidden="true" />
                {totals.missed} missed
              </span>
              <b className="calendar__rate">
                {totals.completionRate === null ? '–' : `${totals.completionRate}%`}
              </b>
            </footer>
          )}
          {current && (
            <p className="calendar__reset">
              {current.resetAt && (
                <>
                  <span>Reset on {formatDayMonth(localDateString(new Date(current.resetAt)))}</span>
                  <button
                    type="button"
                    className="button button--link"
                    disabled={saving}
                    onClick={() => change(api.undoCalendarReset, 'Your old days are back.')}
                  >
                    Undo reset
                  </button>
                </>
              )}
              <button
                type="button"
                className="button button--link"
                onClick={() => {
                  setResetError(null);
                  setConfirming(true);
                }}
              >
                Reset calendar
              </button>
            </p>
          )}
          {!confirming && <ErrorToast message={resetError} />}
        </>
      )}
      {confirming && (
        <Modal title="Reset the calendar?" onClose={() => setConfirming(false)}>
          <div className="stack">
            <p>
              All months become empty, and the calendar starts again with the next day you record.
              Your scores, achievements and record stay as they are. You can undo this.
            </p>
            {resetError && (
              <p className="field__error" role="alert">
                {resetError}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                className="button button--primary"
                data-autofocus
                disabled={saving}
                onClick={() => change(api.resetCalendar, 'Calendar reset. It is empty now.')}
              >
                {saving ? 'Resetting…' : 'Reset calendar'}
              </button>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
