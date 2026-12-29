import { badHabitEmoji, localDateString, programStats } from '@move/shared';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { playDone, playSummit } from '../sound/sounds.js';
import { CravingLevels } from './CravingModal.jsx';
import { Modal } from './Modal.jsx';
import { Emoji } from './HabitEmoji.jsx';
import { Loading } from './ui.jsx';

const SESSION_SECONDS = 180; // most urges peak and fade within a few minutes
const BREATH = [
  { label: 'Breathe in', seconds: 4, size: 'big' },
  { label: 'Hold', seconds: 4, size: 'big' },
  { label: 'Breathe out', seconds: 6, size: 'small' },
];
const BREATH_CYCLE = BREATH.reduce((sum, b) => sum + b.seconds, 0);
const DISTRACTIONS = [
  'Drink a big glass of cold water',
  'Walk to another room or step outside',
  'Text or call someone',
  'Do 10 squats',
  'Brush your teeth',
  'Put on one favourite song',
  'Wash your face',
];
const DEFAULT_GOALS = [
  'Feel proud of myself tonight',
  'Keep the promise I made to myself',
  'Be stronger than this moment',
];

function breathAt(elapsed) {
  let t = elapsed % BREATH_CYCLE;
  return BREATH.find((b) => (t -= b.seconds) < 0);
}

/** The red button in the top bar: help for any give-up habit, or for something else. */
export function EmergencyButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button button--urgent" onClick={() => setOpen(true)}>
        Emergency
      </button>
      {open && <Emergency onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Support for the moment an urge comes: how strong is it → three minutes of
 * slow breathing with your reasons, your replacement and your progress → "I
 * resisted". "I slipped" first shows your goals one at a time, then marks the
 * day kindly.
 *
 * item: { habit, giveUp } from Today, or none to choose first.
 * onSlipped: marks the day in the row that opened this; otherwise it's saved here.
 */
export function Emergency({ item = null, onSlipped, onClose }) {
  const { dataChanged } = useClimb();
  const [chosen, setChosen] = useState(item);
  const [stage, setStage] = useState(item ? 'level' : 'pick'); // → session → goals → end
  const [level, setLevel] = useState(4);
  const [left, setLeft] = useState(SESSION_SECONDS);
  const [distraction, setDistraction] = useState(0);
  const [promises, setPromises] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [ending, setEnding] = useState(null);

  useEffect(() => {
    if (stage !== 'session') return undefined;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [stage]);

  const habit = chosen?.habit ?? null;
  const d = habit?.details ?? {};
  const badHabit = d.badHabit ?? habit?.name;
  const own = d.goals ?? [];
  const goals = [...own, ...DEFAULT_GOALS].slice(0, Math.max(3, own.length));

  const run = async (save, message, sound) => {
    setSaving(true);
    setError(null);
    try {
      if (habit) {
        await save();
        dataChanged(habit.id);
      }
      sound?.();
      setEnding(message);
      setStage('end');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  const today = localDateString();
  const resisted = () =>
    run(
      () => api.logCraving(habit.id, today, { intensity: level, trigger: 'Emergency' }),
      'You beat the urge! That’s real strength. Every “no” makes the next one easier.',
      playSummit,
    );
  const slipped = () => {
    if (onSlipped) {
      onClose();
      onSlipped();
      return;
    }
    run(
      () => api.saveEntry(habit.id, today, { status: 'missed' }),
      'That’s okay. One slip doesn’t erase your progress, and tomorrow is a fresh start.',
    );
  };

  const breath = breathAt(SESSION_SECONDS - left);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <Modal title="Emergency" onClose={onClose} wide>
      <div className="urge">
        {stage === 'pick' && (
          <PickHabit
            onPick={(next) => {
              setChosen(next);
              setStage('level');
            }}
          />
        )}

        {stage === 'level' && (
          <>
            <h3>You’ve got this.</h3>
            <p>
              {habit ? (
                <>
                  The urge for <b>{badHabit}</b> will pass in a few minutes.
                </>
              ) : (
                'This feeling will pass in a few minutes.'
              )}{' '}
              How strong is it right now?
            </p>
            <CravingLevels value={level} onChange={setLevel} />
            <button
              type="button"
              className="button button--primary"
              onClick={() => setStage('session')}
            >
              Start 3 minutes of support
            </button>
          </>
        )}

        {stage === 'session' && (
          <>
            <div className="urge__breath">
              <div
                className={`urge__circle is-${left > 0 ? breath.size : 'small'}`}
                style={{ transitionDuration: `${breath.seconds}s` }}
              >
                {left > 0 ? breath.label : 'Well done'}
              </div>
              <p className="urge__time" role="timer">
                {left > 0 ? time : 'The wave has passed'}
              </p>
            </div>
            <div className="urge__cards">
              <section>
                <h4>Remember why</h4>
                <p>
                  {own.length > 0
                    ? `“${own.join('”, “')}”`
                    : 'Will you be proud tomorrow morning that you said no?'}
                </p>
              </section>
              <section>
                <h4>Do this instead</h4>
                <p>{habit ? habit.name : 'Stand up, leave the room and get some fresh air.'}</p>
              </section>
              {chosen?.giveUp && (
                <section>
                  <h4>Don’t lose this</h4>
                  <p>
                    {[
                      `${chosen.giveUp.daysFree} days free in a row`,
                      ...programStats(d.program, chosen.giveUp).slice(0, 2),
                    ].join(', ')}
                  </p>
                </section>
              )}
              <section>
                <h4>Quick distraction</h4>
                <p>{DISTRACTIONS[distraction]}</p>
                <button
                  type="button"
                  className="button button--link"
                  onClick={() => setDistraction((distraction + 1) % DISTRACTIONS.length)}
                >
                  Another idea
                </button>
              </section>
            </div>
            <div className="actions">
              <button
                type="button"
                className="button button--primary"
                disabled={saving}
                onClick={resisted}
              >
                The urge passed: I resisted
              </button>
              <button
                type="button"
                className="button button--link"
                onClick={() => setStage('goals')}
              >
                I slipped
              </button>
            </div>
          </>
        )}

        {stage === 'goals' && (
          <>
            <h3>Wait. Remember your goals.</h3>
            {promises < goals.length ? (
              <>
                <p className="urge__goal" aria-live="polite">
                  <small>
                    Goal {promises + 1} of {goals.length}
                  </small>
                  <b>{goals[promises]}</b>
                </p>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => {
                    playDone();
                    setPromises(promises + 1);
                  }}
                >
                  I will give it up today
                </button>
              </>
            ) : (
              <>
                <p>
                  You promised it {goals.length} times. You’re choosing your goals over this moment.
                  {habit && ` Now do this instead: ${habit.name}.`}
                </p>
                <button
                  type="button"
                  className="button button--primary"
                  disabled={saving}
                  onClick={resisted}
                >
                  I won’t do it today
                </button>
              </>
            )}
            <div className="actions">
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setStage('session')}
              >
                Back to the breathing
              </button>
              <button
                type="button"
                className="button button--link"
                disabled={saving}
                onClick={slipped}
              >
                {habit ? 'I already did it: mark today as slipped' : 'I already did it'}
              </button>
            </div>
          </>
        )}

        {stage === 'end' && (
          <>
            <p className="urge__goal" role="status">
              <b>{ending}</b>
            </p>
            <button type="button" className="button button--primary" onClick={onClose}>
              Close
            </button>
          </>
        )}
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function PickHabit({ onPick }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let cancelled = false;
    api
      .trackingDay(localDateString())
      .then((day) => {
        const list = day.habits.filter((h) => h.habit.kind === 'giveup' && !h.habit.achieved);
        if (!cancelled) setItems(list);
      })
      .catch(() => !cancelled && setItems([])); // "Something else" always works
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <h3>What do you feel like doing?</h3>
      <p>Pressing this button is already a win. Let’s get through this together.</p>
      {items === null ? (
        <Loading label="Loading your habits…" />
      ) : (
        <ul className="kind-chooser">
          {items.map((item) => (
            <li key={item.habit.id}>
              <button type="button" className="kind-chooser__option" onClick={() => onPick(item)}>
                <b>
                  <Emoji>{badHabitEmoji(item.habit)}</Emoji>
                  {item.habit.details?.badHabit ?? item.habit.name}
                </b>
                <small>{item.giveUp.daysFree} days free in a row</small>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="kind-chooser__option" onClick={() => onPick(null)}>
              <b>Something else</b>
              <small>Any moment you might give in</small>
            </button>
          </li>
        </ul>
      )}
    </>
  );
}
