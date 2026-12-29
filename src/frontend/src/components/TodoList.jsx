import { solutionsBelow } from '@move/shared';
import { useState } from 'react';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { playDone } from '../sound/sounds.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { SolutionBadge } from './SolutionBadge.jsx';

const STATUS_LABEL = { completed: 'Done', missed: 'Missed' };

/**
 * Right-column checklist for the selected day: habits still to do first (click
 * one to mark it done), then the ones already done or missed, each with Undo.
 */
export function TodoList({ items, date, isToday, onChanged }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const { startWalk } = useClimb();

  const scheduled = items.filter((i) => i.trackable.ok);
  const pending = scheduled.filter((i) => !i.entry);
  const recorded = scheduled.filter((i) => i.entry);
  // Still to do first, and each solution below the habit it is for.
  const rows = solutionsBelow([...pending, ...recorded], (i) => i.habit);
  const doneCount = recorded.filter((i) => i.entry.status === 'completed').length;

  const markDone = async (habitId, rect) => {
    setBusyId(habitId);
    setError(null);
    playDone();
    startWalk(habitId, rect, 'up');
    try {
      const { entry } = await api.saveEntry(habitId, date, { status: 'completed' });
      onChanged(habitId, entry);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const undo = async (habitId) => {
    setBusyId(habitId);
    setError(null);
    try {
      await api.clearEntry(habitId, date);
      onChanged(habitId, null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="side-card todo" aria-labelledby="todo-title">
      <header className="side-card__head">
        <h2 id="todo-title">{isToday ? 'To-do today' : 'To-do for this day'}</h2>
        {scheduled.length > 0 && (
          <span className="side-card__pill" aria-label={`${doneCount} of ${scheduled.length} done`}>
            {doneCount}/{scheduled.length}
          </span>
        )}
      </header>
      <ErrorToast message={error} />
      {scheduled.length === 0 ? (
        <p className="side-card__empty">Nothing scheduled for this day.</p>
      ) : (
        <ul className="todo__list">
          {rows.map(({ item: { habit, entry }, nested }) =>
            !entry ? (
              <li key={habit.id} className={`todo__item${nested ? ' is-solution' : ''}`}>
                <button
                  type="button"
                  className="todo__check"
                  disabled={busyId !== null}
                  aria-label={`Mark ${habit.name} done`}
                  onClick={(e) =>
                    markDone(
                      habit.id,
                      e.currentTarget.querySelector('.todo__mark').getBoundingClientRect(),
                    )
                  }
                >
                  <span className="todo__mark" aria-hidden="true">
                    ✓
                  </span>
                  <span className="todo__name">
                    <HabitEmoji habit={habit} />
                    {habit.name}
                    <SolutionBadge habit={habit} />
                  </span>
                </button>
              </li>
            ) : (
              <li
                key={habit.id}
                className={`todo__item todo__item--${entry.status}${nested ? ' is-solution' : ''}`}
              >
                <span className="todo__mark" aria-hidden="true">
                  {entry.status === 'completed' ? '✓' : '✕'}
                </span>
                <span className="todo__name">
                  <HabitEmoji habit={habit} />
                  {habit.name}
                </span>
                <span className="visually-hidden">: {STATUS_LABEL[entry.status]}</span>
                {!(entry.round < habit.round) && (
                  <button
                    type="button"
                    className="button button--link todo__undo"
                    onClick={() => undo(habit.id)}
                    disabled={busyId === habit.id}
                    aria-label={`Undo ${STATUS_LABEL[entry.status].toLowerCase()} for ${habit.name}`}
                  >
                    Undo
                  </button>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      {scheduled.length > 0 && pending.length === 0 && (
        <p className="todo__all-set">All tracked for this day.</p>
      )}
    </section>
  );
}
