import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useClimb } from '../climb/ClimbContext.jsx';
import { formatDayMonth } from '../lib/format.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { SolutionBadge } from './SolutionBadge.jsx';

/** Finished habits, newest first, each with a button to take another round. */
function FinishedList({ climbs }) {
  const { startRound } = useClimb();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const again = async (habitId) => {
    setBusyId(habitId);
    setError(null);
    try {
      await startRound(habitId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const sorted = [...climbs].sort(
    (a, b) => b.achieved - a.achieved || b.achievedOn.localeCompare(a.achievedOn),
  );
  return (
    <>
      <ErrorToast message={error} />
      <ul className="achievements__list">
        {sorted.map((c) => (
          <li key={c.habitId} className="achievement">
            <span className="achievement__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4l1 4H9zM8 20h8" />
              </svg>
            </span>
            <span className="achievement__text">
              <span>
                <HabitEmoji habit={c} />
                <Link to={`/habits/${c.habitId}`}>{c.name}</Link>
              </span>
              <SolutionBadge habit={c} />
              <small>
                Reached {formatDayMonth(c.achievedOn)}
                {c.completions.length > 1 && `, ${c.completions.length} times`}
              </small>
              {c.achieved ? (
                <span className="achievement__actions">
                  <button
                    type="button"
                    className="button button--quiet"
                    onClick={() => again(c.habitId)}
                    disabled={busyId !== null}
                    aria-label={`Take another round of ${c.name}`}
                  >
                    {busyId === c.habitId ? 'Starting…' : 'Take another round'}
                  </button>
                </span>
              ) : (
                <small>Round {c.round} is under way</small>
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Habits that reached their target days (under the calendar). They can't be
 * recorded until you take another round. Solutions from the mind coach aren't
 * achievements; finished ones are on the Solutions tab.
 */
export function Achievements() {
  const { climbs } = useClimb();
  if (!climbs) return null;
  const achieved = climbs.filter((c) => c.achievedOn && !c.solutionFor);
  return (
    <section className="side-card achievements" aria-labelledby="achievements-title">
      <header className="side-card__head">
        <h2 id="achievements-title">Achievements</h2>
        {achieved.length > 0 && <span className="side-card__pill">{achieved.length}</span>}
      </header>
      {achieved.length === 0 ? (
        <p className="muted achievements__empty">Reach a habit’s target days and it moves here.</p>
      ) : (
        <FinishedList climbs={achieved} />
      )}
    </section>
  );
}

/** On the Solutions tab: solutions that are done. */
export function CompletedSolutions() {
  const { climbs } = useClimb();
  const finished = climbs?.filter((c) => c.achieved && c.solutionFor) ?? [];
  if (finished.length === 0) return null;
  return (
    <section className="side-card achievements" aria-labelledby="completed-solutions-title">
      <header className="side-card__head">
        <h2 id="completed-solutions-title">Completed solutions</h2>
        <span className="side-card__pill">{finished.length}</span>
      </header>
      <FinishedList climbs={finished} />
    </section>
  );
}
