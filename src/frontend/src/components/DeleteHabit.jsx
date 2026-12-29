import { useState } from 'react';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { useNotify } from '../toast/ToastContext.jsx';
import { Modal } from './Modal.jsx';

/** A Delete button that asks first: a deleted habit can't be brought back. */
export function DeleteHabit({ habit, onDeleted }) {
  const { refreshClimb } = useClimb();
  const notify = useNotify();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const days = habit.completedDays + habit.missedDays;

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteHabit(habit.id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
      return;
    }
    notify(`“${habit.name}” deleted.`);
    refreshClimb();
    onDeleted(habit);
  };

  return (
    <>
      <button
        type="button"
        className="button button--quiet button--delete"
        aria-label={`Delete ${habit.name}`}
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
      >
        Delete
      </button>
      {asking && (
        <Modal title="Delete this habit?" onClose={() => !busy && setAsking(false)}>
          <div className="stack">
            <p>
              <b>{habit.name}</b> will be deleted for good
              {days > 0 &&
                `, with ${days === 1 ? 'its 1 recorded day' : `all its ${days} recorded days`}, reflections and awards`}
              . You can’t undo this.
            </p>
            {!habit.isArchived && (
              <p className="muted">
                To stop the habit but keep its record, choose Archive on the Habits page instead.
              </p>
            )}
            {error && (
              <p className="field__error" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                className="button button--danger"
                onClick={remove}
                disabled={busy}
              >
                {busy ? 'Deleting…' : 'Delete forever'}
              </button>
              <button
                type="button"
                className="button button--quiet"
                data-autofocus
                onClick={() => setAsking(false)}
                disabled={busy}
              >
                Keep it
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
