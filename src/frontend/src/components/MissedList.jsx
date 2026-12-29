import { missReasonLabel } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatDayMonth } from '../lib/format.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { MissCoach } from './MissCoach.jsx';
import { ErrorMessage } from './ui.jsx';

/** What to do about a miss: the solution waiting in the to-do list, or finding one. */
function Overcome({ item, todo, onOvercome }) {
  const { habit, entry, solution } = item;
  const line = solution && todo.find((i) => i.habit.id === solution.id);
  if (solution) {
    return (
      <div className="missed__overcome">
        <p>
          <b>To overcome:</b> {solution.name}
        </p>
        {line?.entry?.status === 'completed' && <span className="missed__done">✓ Done</span>}
      </div>
    );
  }
  return (
    <div className="missed__overcome">
      <p>
        {entry.recoveryStrategy ? (
          <>
            <b>To overcome:</b> {entry.recoveryStrategy}
          </>
        ) : (
          'No solution yet.'
        )}
      </p>
      <button
        type="button"
        className="button button--primary missed__button"
        aria-label={`Overcome: ${habit.name}`}
        onClick={() => onOvercome(item)}
      >
        Overcome
      </button>
    </div>
  );
}

/**
 * Under the to-do list: the habits whose last marked day was missed, why, and
 * what to do about it. A habit leaves the list with its next done day.
 * todo: the selected day's habits, as in the to-do list.
 */
export function MissedList({ todo, today, refreshKey }) {
  const { data, error, reload } = useAsync(() => api.listMissed(), [refreshKey]);
  const { dataChanged } = useClimb();
  // Kept apart from the list, so a refresh doesn't close the coach.
  const [solving, setSolving] = useState(null);
  const missed = data?.missed;

  return (
    <section className="side-card missed" aria-labelledby="missed-title">
      <header className="side-card__head">
        <h2 id="missed-title">Missed</h2>
        {missed?.length > 0 && <span className="side-card__pill">{missed.length}</span>}
      </header>
      {error && !missed ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !missed ? null : missed.length === 0 ? (
        <p className="side-card__empty">Nothing to overcome. Keep going!</p>
      ) : (
        <ul className="missed__list">
          {missed.map((item) => {
            const { habit, entry } = item;
            const reason = missReasonLabel(entry.failureCategory);
            return (
              <li key={habit.id} className="missed__item" aria-label={habit.name}>
                <p className="missed__head">
                  <Link to={`/habits/${habit.id}`}>
                    <HabitEmoji habit={habit} />
                    {habit.name}
                  </Link>
                  <small>{entry.date === today ? 'Today' : formatDayMonth(entry.date)}</small>
                </p>
                <p className="missed__reason">
                  {reason || entry.failureReason ? (
                    <>
                      <b>Reason:</b> {[reason, entry.failureReason].filter(Boolean).join('. ')}
                    </>
                  ) : (
                    'No reason written down yet.'
                  )}
                </p>
                <Overcome item={item} todo={todo} onOvercome={setSolving} />
              </li>
            );
          })}
        </ul>
      )}
      {solving && (
        <MissCoach
          habit={solving.habit}
          date={solving.entry.date}
          entry={solving.entry}
          mode="solve"
          onSaved={() => dataChanged(solving.habit.id)}
          onClose={() => {
            setSolving(null);
            dataChanged(solving.habit.id);
          }}
        />
      )}
    </section>
  );
}
