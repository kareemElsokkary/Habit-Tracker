import { FEELING_EMOJI } from '@move/shared';
import { useState } from 'react';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { playDone } from '../sound/sounds.js';
import { Modal } from './Modal.jsx';
import { Emoji } from './HabitEmoji.jsx';
import { Field } from './ui.jsx';

export const CRAVING_LEVELS = ['Mild', 'Light', 'Medium', 'Strong', 'Very strong'];

/** "How strong is it?": 1 to 5. */
export function CravingLevels({ value, onChange }) {
  return (
    <div className="coach__chips" role="group" aria-label="How strong?">
      {CRAVING_LEVELS.map((label, i) => (
        <button
          key={label}
          type="button"
          className="chip"
          aria-pressed={value === i + 1}
          onClick={() => onChange(i + 1)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Log a craving you resisted: its strength, the trigger, and what helped. */
export function CravingModal({ habit, date, onClose }) {
  const { dataChanged } = useClimb();
  const [intensity, setIntensity] = useState(3);
  const [trigger, setTrigger] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const t = habit.details?.triggers ?? {};
  const triggers = [
    ...new Set([
      ...(t.emotions ?? []),
      ...(t.situations ?? []),
      'Bored',
      'Stressed',
      'Tired',
      'Other',
    ]),
  ];

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.logCraving(habit.id, date, { intensity, trigger, note });
      playDone();
      dataChanged(habit.id);
      onClose();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={`Craving: ${habit.details?.badHabit ?? habit.name}`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="field">
          <span className="field__label">How strong was it?</span>
          <CravingLevels value={intensity} onChange={setIntensity} />
        </div>
        <div className="field">
          <span className="field__label">What triggered it?</span>
          <div className="coach__chips" role="group" aria-label="Trigger">
            {triggers.map((x) => (
              <button
                key={x}
                type="button"
                className="chip"
                aria-pressed={trigger === x}
                onClick={() => setTrigger(trigger === x ? null : x)}
              >
                <Emoji>{FEELING_EMOJI[x]}</Emoji>
                {x}
              </button>
            ))}
          </div>
        </div>
        <Field label="What helped?" optional>
          {(props) => (
            <input
              {...props}
              value={note}
              maxLength={500}
              placeholder={habit.name}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="button button--primary" disabled={saving}>
            {saving ? 'Saving…' : 'I resisted it'}
          </button>
          <button type="button" className="button button--quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
