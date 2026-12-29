import { describeSchedule, kindInfo, solutionsBelow } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { DeleteHabit } from '../components/DeleteHabit.jsx';
import { SolutionBadge } from '../components/SolutionBadge.jsx';
import { ErrorMessage, Loading } from '../components/ui.jsx';
import { HabitEmoji } from '../components/HabitEmoji.jsx';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';

function HabitRow({ habit, nested, onArchived, onDeleted }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const archive = async () => {
    setBusy(true);
    setError(null);
    try {
      const { habit: updated } = await api.archiveHabit(habit.id);
      onArchived(updated);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <li
      className={`habit-row${habit.isArchived ? ' habit-row--archived' : ''}${nested ? ' is-solution' : ''}`}
    >
      <div className="habit-row__main">
        <Link to={`/habits/${habit.id}`} className="habit-row__name">
          <HabitEmoji habit={habit} />
          {habit.name}
        </Link>
        <SolutionBadge habit={habit} />
        <span className="habit-row__meta">
          {habit.kind && habit.kind !== 'habit' && (
            <span className="kind-badge">{kindInfo(habit.kind).label}</span>
          )}
          {describeSchedule(habit.schedule)}
          {habit.targetDays &&
            `, ${Math.min(habit.score, habit.targetDays)}/${habit.targetDays} days`}
          {habit.isArchived
            ? ' (archived)'
            : habit.completedOn
              ? ' (completed)'
              : habit.achieved && ' (achieved)'}
        </span>
        <ErrorToast message={error} />
      </div>
      {!habit.isArchived && (
        <div className="habit-row__actions">
          {confirming ? (
            <>
              <span className="muted">Archive this habit?</span>
              <button
                type="button"
                className="button button--danger"
                onClick={archive}
                disabled={busy}
              >
                {busy ? 'Archiving…' : 'Archive'}
              </button>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setConfirming(false)}
                disabled={busy}
              >
                Keep
              </button>
            </>
          ) : (
            <>
              <Link className="button button--quiet" to={`/habits/${habit.id}/edit`}>
                Edit
              </Link>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setConfirming(true)}
              >
                Archive
              </button>
              <DeleteHabit habit={habit} onDeleted={onDeleted} />
            </>
          )}
        </div>
      )}
      {habit.isArchived && (
        <div className="habit-row__actions">
          <DeleteHabit habit={habit} onDeleted={onDeleted} />
        </div>
      )}
    </li>
  );
}

export function HabitsPage() {
  const { refreshClimb } = useClimb();
  const [showArchived, setShowArchived] = useState(false);
  const { data, loading, error, reload, setData } = useAsync(
    () => api.listHabits({ includeArchived: showArchived }),
    [showArchived],
  );
  const habits = data?.habits ?? [];

  const handleArchived = (updated) => {
    setData((prev) => ({
      habits: showArchived
        ? prev.habits.map((h) => (h.id === updated.id ? updated : h))
        : prev.habits.filter((h) => h.id !== updated.id),
    }));
    // Remove from the Challenges list (climb data) immediately.
    refreshClimb();
  };

  return (
    <section className="stack">
      <div className="page-head">
        <h1>Habits</h1>
        <Link className="button button--primary" to="/habits/new">
          New habit
        </Link>
      </div>
      <label className="choice">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        Show archived habits
      </label>
      {loading && !data ? (
        <Loading label="Loading habits…" />
      ) : error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : habits.length === 0 ? (
        <div className="empty">
          <p>You don’t have any habits yet. Start with something small you can do today.</p>
          <Link className="button button--primary" to="/habits/new">
            Create your first habit
          </Link>
        </div>
      ) : (
        <ul className="habit-list" aria-busy={loading}>
          {solutionsBelow(habits).map(({ item: habit, nested }) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              nested={nested}
              onArchived={handleArchived}
              onDeleted={reload}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
