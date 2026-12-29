import { formatSteps } from '@move/shared';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useClimb } from '../climb/ClimbContext.jsx';
import { heatLabel, heatProps } from '../lib/scoreTone.js';
import { isSoundOn, onSoundChange, playSummit, setSoundOn } from '../sound/sounds.js';
import { BiggerTargetForm } from './BiggerTarget.jsx';
import { ClimbScene } from './ClimbScene.jsx';
import { HabitEmoji } from './HabitEmoji.jsx';
import { useNotify } from '../toast/ToastContext.jsx';
import { Modal } from './Modal.jsx';

export const TOP_MESSAGE = 'Reaching the top is easy, but keeping the top is the hardest part.';

/** After a solution: back to the habit it was made for, with where it stands. */
function focusText(main) {
  const { score, targetDays, name } = main;
  const left = targetDays && targetDays - score;
  const next = `The next time ${name} comes up, use what you just learned and mark it done.`;
  if (!left) return `You worked on what got in its way. ${next}`;
  return `You worked on what got in its way. You have ${formatSteps(score)} of ${targetDays} days, so ${formatSteps(left)} to go. ${next}`;
}

function messageFor(prev, next) {
  if (!prev || prev.habitId !== next.habitId || prev.score === next.score) return null;
  if (next.atTop && !prev.atTop) return `${next.name}: you reached the top!`;
  if (next.level > prev.level) return `${next.name}: level ${next.level}! A new climb begins.`;
  const diff = Math.abs(next.score - prev.score);
  const amount = diff === 1 ? 'one step' : `${formatSteps(diff)} steps`;
  if (next.score > prev.score) return `${next.name}: ${amount} up. Keep climbing!`;
  if (prev.atTop && !next.atTop) return `${next.name}: ${amount} down from the top. Climb back up!`;
  return `${next.name}: ${amount} down. You can climb it back.`;
}

function SoundSwitch() {
  const [soundOn, setSoundState] = useState(isSoundOn);
  useEffect(() => onSoundChange(setSoundState), []);
  return (
    <button
      type="button"
      className="climber__sound"
      aria-pressed={soundOn}
      onClick={() => setSoundOn(!soundOn)}
      title={soundOn ? 'Sound is on' : 'Sound is off'}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 9h4l5-4v14l-5-4H4z" />
        {soundOn ? (
          <path
            className="climber__sound-waves"
            d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"
          />
        ) : (
          <path className="climber__sound-waves" d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
        )}
      </svg>
      <span>{soundOn ? 'Sound on' : 'Sound off'}</span>
    </button>
  );
}

/**
 * The selected habit's mountain. Done takes the climber a step up, a miss
 * one step down (the progress score). With target days, the levels lead
 * to the top: the target reached.
 */
export function Climber() {
  const { climbs, active, selectedId, select, walk, startRound } = useClimb();
  const navigate = useNavigate();
  const notify = useNotify();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [raising, setRaising] = useState(false); // choosing a bigger target
  const current = active?.find((c) => c.habitId === selectedId) ?? null;
  const [shown, setShown] = useState({
    climb: null,
    move: null,
    message: null,
    celebrate: 0,
    summit: false,
    completed: null, // the habit just achieved, for the pop-up
    popup: false,
  });

  // The habit on the mountain was just achieved: show him on the summit before
  // the panel moves on to the next challenge.
  const latest = climbs?.find((c) => c.habitId === shown.climb?.habitId);
  const justAchieved = shown.climb && !shown.climb.achieved && latest?.achieved ? latest : null;

  // While the climber walks over from a habit's buttons, the mountain waits.
  const waiting =
    walk &&
    shown.climb &&
    walk.habitId === shown.climb.habitId &&
    (justAchieved || current?.habitId === walk.habitId);

  if (current !== shown.climb && !waiting && !shown.completed) {
    const prev = shown.climb;
    const sameHabit = prev && current && prev.habitId === current.habitId;
    if (justAchieved) {
      // He climbs onto the summit first; the pop-up follows, then the reset.
      setShown({
        climb: justAchieved,
        move: 'up',
        message: `${justAchieved.name}: you reached the top!`,
        celebrate: shown.celebrate + 1,
        summit: true,
        completed: justAchieved,
        popup: false,
      });
    } else {
      const move =
        sameHabit && prev.score !== current.score
          ? current.score > prev.score
            ? 'up'
            : 'down'
          : null;
      setShown({
        climb: current,
        move,
        message: current ? messageFor(prev, current) : null,
        celebrate: move ? shown.celebrate + 1 : shown.celebrate,
        summit: Boolean(sameHabit && current.level > prev.level),
        completed: null,
        popup: false,
      });
    }
  }

  // After the celebration on the summit, ask about the next challenge.
  const pendingReset = Boolean(shown.completed);
  useEffect(() => {
    if (!pendingReset) return undefined;
    const timer = setTimeout(() => setShown((s) => ({ ...s, popup: true })), 2200);
    return () => clearTimeout(timer);
  }, [pendingReset]);

  /** Close the pop-up: the panel moves on to the next challenge, if any. */
  const closePopup = (then) => {
    setStartError(null);
    setRaising(false);
    setShown((prev) => ({
      ...prev,
      climb: null,
      move: null,
      message: null,
      summit: false,
      completed: null,
      popup: false,
    }));
    then?.();
  };
  const takeAnotherRound = async () => {
    setStarting(true);
    setStartError(null);
    try {
      await startRound(shown.completed.habitId);
      closePopup();
    } catch (e) {
      setStartError(e.message);
    } finally {
      setStarting(false);
    }
  };

  // What the climber did, as a notification.
  useEffect(() => {
    if (shown.message) notify(shown.message, shown.summit ? 'win' : 'success');
  }, [shown.message, shown.celebrate, shown.summit, notify]);

  // Reaching a peak: the fanfare plays once he has climbed onto it.
  useEffect(() => {
    if (!shown.summit) return undefined;
    const timer = setTimeout(playSummit, 1300);
    return () => clearTimeout(timer);
  }, [shown.summit, shown.celebrate]);

  if (climbs && !shown.climb) {
    return (
      <section className="climber surface" aria-labelledby="climber-title">
        <div className="climber__head">
          <h2 id="climber-title" className="climber__title">
            Your climb
          </h2>
          <SoundSwitch />
        </div>
        <p className="climber__message">
          {climbs.length > 0
            ? 'All your challenges are achieved! The mountain is free for a new one.'
            : 'Add a habit and a climber starts at the foot of the mountain. Every day you mark it done takes them a step up.'}
        </p>
        <Link className="button button--primary climber__new" to="/habits/new">
          Add a new habit
        </Link>
      </section>
    );
  }

  const c = shown.climb ?? {
    name: '',
    score: 0,
    level: 1,
    levels: null,
    stepInLevel: 0,
    stepsInLevel: 10,
    roundDone: 0,
    roundMissed: 0,
    atTop: false,
  };
  const away = Boolean(walk && walk.habitId === c.habitId);
  const levelText = c.levels ? `Level ${c.level} of ${c.levels}` : `Level ${c.level}`;
  const done = shown.completed;
  // A solution leads back to its main habit, while that is still a challenge.
  const main = done?.solutionFor && active?.find((c) => c.habitId === done.solutionFor.id);
  const stepText = `Step ${formatSteps(c.stepInLevel)} of ${c.stepsInLevel}`;

  return (
    <section {...heatProps(c.heat, 'climber surface')} aria-labelledby="climber-title">
      <div className="climber__head">
        <h2 id="climber-title" className="climber__title">
          Your climb
        </h2>
        <SoundSwitch />
      </div>
      <p className="climber__name">
        <HabitEmoji habit={c} />
        {c.name}
        {c.round > 1 && <span className="climber__round">Round {c.round}</span>}
      </p>
      <p className="climber__level">
        {levelText}
        <span>{stepText}</span>
      </p>
      <ClimbScene
        stepInLevel={c.stepInLevel}
        stepsInLevel={c.stepsInLevel}
        level={c.level}
        finalLevel={Boolean(c.levels && c.level === c.levels)}
        move={shown.move}
        away={away}
        celebrate={shown.celebrate}
        mood={c.lastMissed ? 'sad' : 'happy'}
        label={`${c.name}: climber on step ${formatSteps(c.stepInLevel)} of ${c.stepsInLevel}, ${levelText.toLowerCase()}`}
      />
      <p className="climber__counts">
        <span className="climber__count climber__count--done">{c.roundDone} done</span>
        <span className="climber__count climber__count--missed">{c.roundMissed} missed</span>
        {c.targetDays ? (
          <span {...heatProps(c.heat, 'climber__count climber__count--score')}>
            {formatSteps(Math.min(c.score, c.targetDays))}/{c.targetDays} days
          </span>
        ) : null}
        {heatLabel(c.heat) && (
          <span {...heatProps(c.heat, 'climber__count climber__count--score')}>
            {heatLabel(c.heat)}
          </span>
        )}
      </p>
      <p className="climber__message">
        {c.round > 1 && c.score === 0
          ? `Round ${c.round} starts on level ${c.level}. The next day you record counts.`
          : 'Every Done adds 1 to your score. Every Missed takes 1 away.'}
      </p>

      {done && shown.popup && (
        <Modal
          title={done.solutionFor ? 'Solution completed!' : 'Habit completed!'}
          onClose={() => closePopup(() => main && select(main.habitId))}
        >
          <div className="complete">
            <span className="complete__trophy" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4l1 4H9zM8 20h8" />
              </svg>
            </span>
            <p className="complete__lead">
              {done.solutionFor ? 'You did it' : 'You reached the top of'}
              {done.solutionFor ? ': ' : ' '}
              <strong>{done.name}</strong>: {done.targetDays}{' '}
              {done.targetDays === 1 ? 'day' : 'days'}
              {done.completions.length > 1 ? ` (${done.completions.length} times now)` : ''}.
            </p>
            <blockquote className="complete__quote">{TOP_MESSAGE}</blockquote>
            {raising ? (
              <BiggerTargetForm
                climb={done}
                onSaved={() => closePopup()}
                onCancel={() => setRaising(false)}
              />
            ) : (
              <>
                {main ? (
                  <>
                    <p className="complete__ask">Now focus on {main.name}</p>
                    <p className="complete__focus">{focusText(main)}</p>
                  </>
                ) : (
                  <p className="complete__ask">Ready for a new challenge?</p>
                )}
                <p className="field__hint">
                  {done.solutionFor
                    ? 'The solution is off your daily list. You can find it on the Solutions tab.'
                    : 'It moved to your Achievements and is no longer on your daily list. You can take another round from there at any time.'}
                </p>
                {/* A finished solution only needs closing; the focus is the main habit. */}
                {!done.solutionFor && (
                  <>
                    {startError && (
                      <p className="field__error" role="alert">
                        {startError}
                      </p>
                    )}
                    <div className="actions">
                      <button
                        type="button"
                        className="button button--primary"
                        data-autofocus
                        onClick={() => closePopup(() => navigate('/habits/new'))}
                      >
                        Add a new habit
                      </button>
                      <button
                        type="button"
                        className="button button--quiet"
                        onClick={takeAnotherRound}
                        disabled={starting}
                      >
                        {starting ? 'Starting…' : 'Take another round'}
                      </button>
                      {done.kind !== 'reduce' && (
                        <button
                          type="button"
                          className="button button--quiet"
                          onClick={() => setRaising(true)}
                        >
                          Set a bigger target
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
