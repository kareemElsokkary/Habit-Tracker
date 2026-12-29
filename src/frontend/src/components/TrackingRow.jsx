import { describeSchedule, giveUpProgram, kindInfo } from '@move/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { playDone } from '../sound/sounds.js';
import { Sitter } from './Walker.jsx';
import { GiveUpPanel } from './GiveUpPanel.jsx';
import { SolutionBadge } from './SolutionBadge.jsx';
import { MissCoach } from './MissCoach.jsx';
import { hasReflection, ReflectionView } from './ReflectionView.jsx';
import { StepChecklist } from './StepChecklist.jsx';
import { BadHabit, HabitEmoji } from './HabitEmoji.jsx';
import { ErrorToast, useNotify } from '../toast/ToastContext.jsx';
import { TargetProgress } from './TargetProgress.jsx';

// The little person starts on the Done button.
const ON_DONE = { on: 'done', x: 0, y: 0, excited: false };

// Button labels per category: [done, missed].
const LABELS = {
  habit: ['Done', 'Missed'],
  giveup: ['Stayed free', 'Slipped'],
};

/**
 * One habit on the Today screen: mark done / missed (opens the mind coach), or
 * clear. Give-up habits use "Stayed free" / "Slipped" (or their program's words).
 */
export function TrackingRow({
  item,
  date,
  onChanged,
  onCoachChange,
  showKind = false,
  nested = false,
}) {
  const { habit, entry, trackable, week, checkedStepIds = [], giveUp } = item;
  const kind = habit.kind ?? 'habit';
  const [doneLabel, missedLabel] =
    giveUpProgram(habit.details?.program)?.labels ?? LABELS[kind] ?? LABELS.habit;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [coachMode, setCoachMode] = useState(null); // null | 'new' | 'edit'
  // A slip yesterday, answered late: the coach is about that day.
  const [lateDate, setLateDate] = useState(null);

  // Let the page keep this row visible while the coach is open.
  useEffect(() => {
    if (!onCoachChange) return undefined;
    onCoachChange(habit.id, coachMode !== null);
    return () => onCoachChange(habit.id, false);
  }, [coachMode, habit.id, onCoachChange]);
  const notify = useNotify();
  const status = entry?.status ?? null;
  // Counted in a finished round: shown, but no longer changed.
  const pastRound = entry?.round < habit.round;
  // The little person sitting on the buttons walks to the stairs when clicked.
  const { startWalk, dataChanged } = useClimb();
  const sitterRef = useRef(null);
  const [seat, setSeat] = useState(ON_DONE);
  const sitOn = (on) => (event) => {
    const { offsetLeft: x, offsetTop: y } = event.currentTarget;
    setSeat({ on, x, y, excited: on === 'done' });
  };
  const relax = () => setSeat((s) => ({ ...s, excited: false }));
  const backToDone = () => setSeat(ON_DONE);

  const sendWalker = (direction) => {
    const el = sitterRef.current;
    if (el) startWalk(habit.id, el.getBoundingClientRect(), direction);
  };

  const save = async (payload, message) => {
    setSaving(true);
    setError(null);
    try {
      const { entry: saved } = await api.saveEntry(habit.id, date, payload);
      onChanged(habit.id, saved);
      if (message) notify(message);
      return null;
    } catch (e) {
      setError(e.message);
      return e;
    } finally {
      setSaving(false);
    }
  };

  const markDone = async () => {
    if (status === 'completed') return;
    playDone();
    sendWalker('up');
    await save({ status: 'completed' });
  };

  // The missed status is saved first, so closing the coach always keeps it.
  const markMissed = async () => {
    if (status === 'missed') {
      setCoachMode('edit');
      return;
    }
    // Open the coach first: an open coach keeps this row on screen while the
    // missed status is saved (tracked rows are otherwise hidden).
    setCoachMode('new');
    sendWalker('down');
    const failed = await save({ status: 'missed' });
    if (failed) setCoachMode(null);
  };

  const handleCoachSaved = (saved) => {
    onChanged(habit.id, saved);
    notify('Reflection saved.');
  };

  const clear = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.clearEntry(habit.id, date);
      onChanged(habit.id, null);
      notify(`“${habit.name}” cleared for this day.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const nameId = `habit-${habit.id}`;

  return (
    <li
      className={`track${status ? ` track--${status}` : ''}${trackable.ok ? '' : ' track--off'}${nested ? ' is-solution' : ''}`}
      aria-labelledby={nameId}
    >
      <div className="track__info">
        <Link id={nameId} to={`/habits/${habit.id}`} className="track__name">
          <HabitEmoji habit={habit} />
          {habit.name}
        </Link>
        <SolutionBadge habit={habit} />
        <span className="track__meta">
          {showKind && kind !== 'habit' && (
            <span className="kind-badge">{kindInfo(kind).label}</span>
          )}
          {kind === 'giveup' && habit.details?.badHabit && (
            <span className="track__instead">
              Replaces <BadHabit habit={habit} />{' '}
            </span>
          )}
          {describeSchedule(habit.schedule)}
          {week && (
            <>
              {' '}
              <span
                className={`week-count${week.completed >= week.target ? ' week-count--met' : ''}`}
              >
                {week.completed} of {week.target} this week
              </span>
            </>
          )}
        </span>
        {kind === 'habit' && habit.details?.goals?.length > 0 && (
          <p className="track__goals">
            <b>Goal:</b> {habit.details.goals.join(', ')}
          </p>
        )}
        {habit.targetDays && (
          <TargetProgress completed={habit.score} target={habit.targetDays} label={habit.name} />
        )}
      </div>

      {habit.achieved ? (
        <div className="track__controls">
          <p className="track__off-note">
            {habit.solutionFor
              ? 'Solution completed. Take another round from the Solutions tab.'
              : 'Goal reached. Take another round from Achievements.'}
          </p>
          {trackable.ok && status && (
            <button type="button" className="button button--link" onClick={clear} disabled={saving}>
              Undo
            </button>
          )}
        </div>
      ) : pastRound ? (
        <p className="track__off-note">
          Counted in round {entry.round}. Round {habit.round} counts from the next day you record.
        </p>
      ) : trackable.ok ? (
        <div
          className="track__controls"
          role="group"
          aria-label={`Status for ${habit.name}`}
          onPointerLeave={backToDone}
          onBlur={backToDone}
        >
          {!status && !saving && <Sitter sitterRef={sitterRef} seat={seat} />}
          <button
            type="button"
            className="toggle toggle--done"
            aria-pressed={status === 'completed'}
            onClick={markDone}
            onPointerEnter={sitOn('done')}
            onPointerLeave={relax}
            onFocus={sitOn('done')}
            disabled={saving}
          >
            {doneLabel}
          </button>
          {missedLabel && (
            <button
              type="button"
              className="toggle toggle--missed"
              aria-pressed={status === 'missed'}
              onClick={markMissed}
              onPointerEnter={sitOn('missed')}
              onFocus={sitOn('missed')}
              disabled={saving}
            >
              {missedLabel}
            </button>
          )}
          {status && (
            <button type="button" className="button button--link" onClick={clear} disabled={saving}>
              Clear
            </button>
          )}
        </div>
      ) : (
        <p className="track__off-note">{trackable.message}</p>
      )}

      {habit.steps?.length > 0 && trackable.ok && !habit.achieved && !pastRound && (
        <StepChecklist
          habit={habit}
          date={date}
          checkedStepIds={checkedStepIds}
          disabled={saving}
          onAllDone={() => {
            if (status !== 'completed') save({ status: 'completed' }, 'All steps done. Well done!');
          }}
        />
      )}

      {giveUp && (
        <GiveUpPanel
          habit={habit}
          stats={giveUp}
          date={date}
          labels={[doneLabel, missedLabel]}
          onSlipped={markMissed}
          onSlippedYesterday={setLateDate}
        />
      )}

      <ErrorToast message={error} />

      {status === 'missed' && (
        <div className="track__reflection">
          <ReflectionView entry={entry} />
          <button
            type="button"
            className="button button--link"
            onClick={() => setCoachMode('edit')}
          >
            {hasReflection(entry) ? 'Edit reflection' : 'Reflect with the coach'}
          </button>
        </div>
      )}
      {lateDate && (
        <MissCoach
          habit={habit}
          date={lateDate}
          entry={null}
          onSaved={() => dataChanged(habit.id)}
          onClose={() => {
            setLateDate(null);
            dataChanged(habit.id);
          }}
        />
      )}
      {coachMode && (
        <MissCoach
          habit={habit}
          date={date}
          entry={entry}
          mode={coachMode}
          onSaved={handleCoachSaved}
          onClose={() => setCoachMode(null)}
        />
      )}
    </li>
  );
}
