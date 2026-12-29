import { useClimb } from '../climb/ClimbContext.jsx';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { kindInfo } from '@move/shared';
import { KindForm } from '../components/forms/KindForm.jsx';
import { ScoreHint } from '../components/ScoreHint.jsx';
import { HabitForm } from '../components/HabitForm.jsx';
import { ErrorMessage, Loading } from '../components/ui.jsx';
import { useNotify } from '../toast/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';

export function HabitEditorPage() {
  const { habitId } = useParams();
  const navigate = useNavigate();
  const { refreshClimb } = useClimb();
  const notify = useNotify();
  const isEdit = Boolean(habitId);
  const { data, loading, error, reload } = useAsync(
    () => (isEdit ? api.getHabit(habitId) : Promise.resolve(null)),
    [habitId],
  );

  if (isEdit && loading) return <Loading label="Loading habit…" />;
  if (isEdit && error) {
    return (
      <section className="stack">
        <h1>Edit habit</h1>
        <ErrorMessage error={error} onRetry={error.status === 404 ? undefined : reload} />
      </section>
    );
  }

  const habit = data?.habit;
  const handleSubmit = async (payload) => {
    if (isEdit) {
      await api.updateHabit(habitId, payload);
      refreshClimb(habitId);
      notify('Changes saved.');
      navigate(`/habits/${habitId}`);
    } else {
      const { habit: created } = await api.createHabit(payload);
      refreshClimb(created.id);
      notify(`Created “${payload.name.trim()}”.`);
      navigate('/habits');
    }
  };

  return (
    <section className="stack narrow">
      <h1>{isEdit ? `Edit ${kindInfo(habit?.kind).noun}` : 'New habit'}</h1>
      {habit?.achieved && !habit.isArchived && habit.kind !== 'reduce' && (
        <p className="status status--success">
          You reached this goal. Set more than {habit.targetDays} target days to continue: the days
          you completed still count.
        </p>
      )}
      {!isEdit && <ScoreHint />}
      {habit?.isArchived ? (
        <p className="status status--error" role="alert">
          This habit is archived and can no longer be edited.
        </p>
      ) : habit && habit.kind !== 'habit' ? (
        <div className="surface">
          <KindForm
            kind={habit.kind}
            habit={habit}
            onSubmit={handleSubmit}
            onCancel={() => navigate(`/habits/${habitId}`)}
          />
        </div>
      ) : (
        <HabitForm
          habit={habit}
          submitLabel={isEdit ? 'Save changes' : 'Create habit'}
          submittingLabel={isEdit ? 'Saving…' : 'Creating…'}
          onSubmit={handleSubmit}
          onCancel={() => navigate(isEdit ? `/habits/${habitId}` : '/habits')}
        />
      )}
    </section>
  );
}
