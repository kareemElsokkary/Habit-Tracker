import { describeSchedule } from '@move/shared';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { DeleteHabit } from '../components/DeleteHabit.jsx';
import { KindDetails } from '../components/KindDetails.jsx';
import { ReflectionView } from '../components/ReflectionView.jsx';
import { TargetProgress } from '../components/TargetProgress.jsx';
import { ErrorMessage, Loading } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { HabitEmoji } from '../components/HabitEmoji.jsx';
import { formatLongDate } from '../lib/format.js';

export function HabitDetailPage() {
  const { habitId } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([api.getHabit(habitId), api.listEntries(habitId)]),
    [habitId],
  );

  if (loading && !data) return <Loading label="Loading habit…" />;
  if (error) {
    return (
      <section className="stack">
        <h1>Habit</h1>
        <ErrorMessage error={error} onRetry={error.status === 404 ? undefined : reload} />
        <Link to="/habits">Back to habits</Link>
      </section>
    );
  }

  const [{ habit }, { entries }] = data;
  return (
    <section className="stack">
      <Link to="/habits" className="back-link">
        Back to habits
      </Link>
      <div className="page-head">
        <h1>
          <HabitEmoji habit={habit} />
          {habit.name}
        </h1>
        <div className="actions">
          {!habit.isArchived && (
            <Link className="button button--quiet" to={`/habits/${habit.id}/edit`}>
              Edit
            </Link>
          )}
          <DeleteHabit habit={habit} onDeleted={() => navigate('/habits', { replace: true })} />
        </div>
      </div>
      <dl className="details surface">
        <KindDetails habit={habit} />
        <div>
          <dt>Schedule</dt>
          <dd>{describeSchedule(habit.schedule)}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{habit.targetDays ? `${habit.targetDays} days` : 'None, ongoing'}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            {habit.isArchived
              ? 'Archived'
              : habit.completedOn
                ? `Completed on ${formatLongDate(habit.completedOn)}`
                : habit.achieved
                  ? 'Achieved'
                  : 'Active'}
          </dd>
        </div>
        {habit.targetDays && (
          <div className="details__wide">
            <dt>Progress</dt>
            <dd>
              <TargetProgress
                completed={habit.score}
                target={habit.targetDays}
                label={habit.name}
              />
            </dd>
          </div>
        )}
        {habit.steps.length > 0 && (
          <div className="details__wide">
            <dt>Steps</dt>
            <dd>
              <ol className="detail-steps">
                {habit.steps.map((step) => (
                  <li key={step.id}>{step.title}</li>
                ))}
              </ol>
            </dd>
          </div>
        )}
        {habit.solutionFor && (
          <div className="details__wide">
            <dt>Solution for</dt>
            <dd>
              <Link to={`/habits/${habit.solutionFor.id}`}>{habit.solutionFor.name}</Link>
            </dd>
          </div>
        )}
        {habit.description && (
          <div className="details__wide">
            <dt>Description</dt>
            <dd>{habit.description}</dd>
          </div>
        )}
      </dl>

      {habit.kind === 'plan' && (
        <>
          <h2>Tasks</h2>
          <ol className="detail-steps">
            {habit.items.map((task) => (
              <li key={task.id} className={task.doneOn ? 'is-done' : undefined}>
                {task.title}
                {task.dueDate && (
                  <span className="muted">, due {formatLongDate(task.dueDate)}</span>
                )}
                {task.doneOn && <span className="muted"> (done)</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      <h2>History</h2>
      {entries.length === 0 ? (
        <p className="empty">No days tracked yet. Mark this habit on the Today screen.</p>
      ) : (
        <ol className="history">
          {entries.map((entry) => (
            <li key={entry.id} className={`history__item history__item--${entry.status}`}>
              <div className="history__head">
                <time dateTime={entry.date}>{formatLongDate(entry.date)}</time>
                <span className={`badge badge--${entry.status}`}>
                  {entry.status === 'completed' ? 'Done' : 'Missed'}
                </span>
              </div>
              <ReflectionView entry={entry} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
