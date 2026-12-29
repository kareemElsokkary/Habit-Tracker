import {
  addDays,
  COMMON_TRIGGERS,
  countSameReason,
  LIMITS,
  localDateString,
  MISS_REASONS,
  missReasonLabel,
  nextTimeIdeas,
  patternMessage,
} from '@move/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatLongDate } from '../lib/format.js';
import { playKickOff } from '../sound/sounds.js';
import { Modal } from './Modal.jsx';

const PATTERN_WINDOW_DAYS = 30;

const timesText = (n) => (n === 1 ? 'once' : `${n} times`);

/** A plan as a new daily habit, reached after doing it `times` times. */
function planAsHabit(plan, times, missed) {
  const text = plan.replace(/\s+/g, ' ').trim();
  const long = text.length > LIMITS.habitName;
  return {
    name: long ? `${text.slice(0, LIMITS.habitName - 1).trim()}…` : text,
    description: (long ? text : `My plan after missing “${missed.name}”.`).slice(
      0,
      LIMITS.habitDescription,
    ),
    schedule: { type: 'daily' },
    targetDays: times,
    solutionFor: missed.id, // shown below the missed habit
  };
}

/** The user's own reasons, to keep going after a miss. */
function GoalsReminder({ goals, title }) {
  return (
    <section className="coach-goals" aria-label={title}>
      <p className="coach-goals__title">{title}</p>
      <ul>
        {goals.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ul>
    </section>
  );
}

function Bubble({ me = false, children, onChange }) {
  return (
    <div className={`coach-bubble${me ? ' coach-bubble--me' : ''}`}>
      <div className="coach-bubble__text">{children}</div>
      {me && onChange && (
        <button
          type="button"
          className="button button--link coach-bubble__change"
          onClick={onChange}
        >
          Change
        </button>
      )}
    </div>
  );
}

/**
 * A short guided conversation after a missed habit, modelled on the reference
 * app's coach: main reason → what triggered it → a plan for next time, then a
 * wrap-up that points out a recurring reason. The missed status is already
 * saved before this opens, so closing at any point keeps the day as missed.
 *
 * mode "new": starts by asking whether to look for a solution.
 * mode "edit": goes straight to the questions, pre-filled from `entry`.
 * mode "solve": goes to the solution when `entry` already has a reason.
 */
export function MissCoach({ habit, date, entry, mode = 'new', onSaved, onClose }) {
  const [step, setStep] = useState(() => {
    if (mode === 'new') return 'intro';
    return mode === 'solve' && entry?.failureCategory ? 'plan' : 'reason';
  });
  const [category, setCategory] = useState(entry?.failureCategory ?? null);
  const [trigger, setTrigger] = useState(entry?.failureReason ?? '');
  const [plan, setPlan] = useState(entry?.recoveryStrategy ?? '');
  const [answered, setAnswered] = useState(() =>
    mode !== 'new' ? { trigger: true, plan: true } : { trigger: false, plan: false },
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [pattern, setPattern] = useState(null);
  const [added, setAdded] = useState(null); // what happened to the plan's new habit
  const stepRef = useRef(null);

  // Kick-off! (The short wait keeps it to one whistle if React mounts twice.)
  useEffect(() => {
    const timer = setTimeout(playKickOff, 30);
    return () => clearTimeout(timer);
  }, []);

  // Move keyboard focus to the new question as the conversation advances.
  useEffect(() => {
    const el = stepRef.current;
    (el?.matches('[data-autofocus]') ? el : el?.querySelector('[data-autofocus]'))?.focus();
  }, [step]);

  const ideas = nextTimeIdeas(category);
  const goals = habit.details?.goals ?? [];

  const pickReason = (key) => {
    setCategory(key);
    setStep('trigger');
  };

  const answerTrigger = (value) => {
    setTrigger(value);
    setAnswered((a) => ({ ...a, trigger: true }));
    setStep('plan');
  };

  /** Adds the plan to the habits. The reflection is saved whatever happens here. */
  const addHabit = async (planValue, times) => {
    const input = planAsHabit(planValue, times, habit);
    try {
      await api.createHabit(input);
      return `I added “${input.name}” to your habits, as a solution under “${habit.name}”. Do it ${timesText(times)} to complete it.`;
    } catch (e) {
      return e.code === 'NAME_TAKEN'
        ? `“${input.name}” is already one of your habits.`
        : `I couldn’t add “${input.name}” to your habits: ${e.message}`;
    }
  };

  /** times: how often to do the plan as a new habit, or null not to add it. */
  const save = async (planValue, times) => {
    setSaving(true);
    setError(null);
    try {
      const { entry: saved } = await api.saveEntry(habit.id, date, {
        status: 'missed',
        failureCategory: category,
        failureReason: trigger.trim() || null,
        recoveryStrategy: planValue.trim() || null,
      });
      setPlan(planValue);
      setAnswered((a) => ({ ...a, plan: true }));
      if (planValue.trim() && times) setAdded(await addHabit(planValue, times));
      onSaved(saved);
      // Look back for the same reason on this habit. A failed lookup only hides the hint.
      try {
        const { entries } = await api.listEntries(habit.id, {
          from: addDays(date, 1 - PATTERN_WINDOW_DAYS),
          to: date,
        });
        setPattern(
          patternMessage(countSameReason(entries, category), category, PATTERN_WINDOW_DAYS),
        );
      } catch {
        setPattern(null);
      }
      // Without a solution the three buttons stay, with the result under them.
      if (planValue.trim()) setStep('done');
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const reasonLabel = missReasonLabel(category);
  const past = (name) =>
    ['reason', 'trigger', 'plan', 'done'].indexOf(step) >
    ['reason', 'trigger', 'plan', 'done'].indexOf(name);
  const editable = step !== 'done';

  const ending = (
    <>
      <Bubble>Thanks for being honest. That’s how habits grow.</Bubble>
      {pattern && <Bubble>{pattern}</Bubble>}
      {added && <Bubble>{added}</Bubble>}
      <Bubble>
        {plan.trim()
          ? `Your solution for next time is saved: “${plan.trim()}”.`
          : 'Your reflection is saved.'}{' '}
        One missed day doesn’t define you. Coming back is what counts.
      </Bubble>
      {goals.length > 0 && <GoalsReminder goals={goals} title="This is what you’re doing it for" />}
    </>
  );

  return (
    <Modal title="Mind coach" onClose={onClose} wide>
      <div className="coach" aria-live="polite">
        {step === 'intro' ? (
          <div className="coach__step" ref={stepRef}>
            <Bubble>
              {habit.kind === 'giveup' ? (
                <>
                  It’s okay. A slip{' '}
                  {date === localDateString() ? 'today' : `on ${formatLongDate(date)}`} doesn’t
                  erase your progress on giving up <b>{habit.details?.badHabit ?? habit.name}</b>.
                </>
              ) : (
                <>
                  It’s okay. You missed <b>{habit.name}</b>{' '}
                  {date === localDateString() ? 'today' : `on ${formatLongDate(date)}`}, and that
                  happens to everyone.
                </>
              )}
            </Bubble>
            {goals.length > 0 ? (
              <GoalsReminder goals={goals} title="Remember why you started" />
            ) : (
              !habit.solutionFor && (
                <Bubble>
                  Why does this habit matter to you?{' '}
                  <Link to={`/habits/${habit.id}/edit`}>Add your goal</Link>, and I’ll remind you of
                  it on hard days.
                </Bubble>
              )
            )}
            <Bubble>Do you want to find out what got in the way, so next time goes better?</Bubble>
            <div className="actions">
              <button
                type="button"
                className="button button--primary"
                data-autofocus
                onClick={() => setStep('reason')}
              >
                Find a solution
              </button>
              <button type="button" className="button button--quiet" onClick={onClose}>
                No need
              </button>
            </div>
            <p className="coach__note">Either way, the day is saved as missed.</p>
          </div>
        ) : (
          <>
            <Bubble>Let’s understand what happened. What was the main reason?</Bubble>
            {past('reason') && (
              <Bubble me onChange={editable ? () => setStep('reason') : undefined}>
                {reasonLabel}
              </Bubble>
            )}
            {step === 'reason' && (
              <div className="coach__step" ref={stepRef}>
                <div className="coach__chips" role="group" aria-label="Main reason">
                  {MISS_REASONS.map((r, i) => (
                    <button
                      key={r.key}
                      type="button"
                      className="chip"
                      aria-pressed={category === r.key}
                      data-autofocus={i === 0 ? true : undefined}
                      onClick={() => pickReason(r.key)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {past('trigger') && (
              <>
                <Bubble>What triggered it? What happened right before?</Bubble>
                <Bubble me onChange={editable ? () => setStep('trigger') : undefined}>
                  {trigger.trim() || <i className="coach__skipped">Skipped</i>}
                </Bubble>
              </>
            )}
            {step === 'trigger' && (
              <TriggerStep
                stepRef={stepRef}
                initial={trigger}
                onAnswer={answerTrigger}
                onSkip={() => answerTrigger('')}
              />
            )}

            {(step === 'plan' || step === 'done') && (
              <Bubble>What can you do next time so this doesn’t happen again?</Bubble>
            )}
            {step === 'plan' && (
              <PlanStep
                stepRef={stepRef}
                ideas={ideas}
                onAskAi={() =>
                  api.suggestIdeas(habit.id, { category, trigger: trigger.trim() || null })
                }
                initial={answered.plan ? plan : ''}
                savedPlan={entry?.recoveryStrategy ?? ''}
                saving={saving}
                error={error}
                onSave={save}
                result={ending}
              />
            )}

            {step === 'done' && (
              <div className="coach__step coach__end" ref={stepRef} tabIndex={-1} data-autofocus>
                <Bubble me>{plan.trim()}</Bubble>
                {ending}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function TriggerStep({ stepRef, initial, onAnswer, onSkip }) {
  const [text, setText] = useState(initial);
  return (
    <div className="coach__step" ref={stepRef}>
      <p className="coach__question" id="coach-trigger-q">
        What triggered it? What happened right before? <span className="muted">(optional)</span>
      </p>
      <div className="coach__chips" role="group" aria-labelledby="coach-trigger-q">
        {COMMON_TRIGGERS.map((t) => (
          <button key={t} type="button" className="chip" onClick={() => onAnswer(t)}>
            {t}
          </button>
        ))}
      </div>
      <form
        className="coach__input"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onAnswer(text.trim());
        }}
      >
        <label className="visually-hidden" htmlFor="coach-trigger">
          Describe the trigger
        </label>
        <input
          id="coach-trigger"
          data-autofocus
          value={text}
          maxLength={LIMITS.reflectionText}
          placeholder="Or describe it in your own words"
          onChange={(e) => setText(e.target.value)}
        />
        {text.trim() ? (
          <button type="submit" className="button button--primary">
            Next
          </button>
        ) : (
          <button type="button" className="button button--quiet" onClick={onSkip}>
            Skip
          </button>
        )}
      </form>
    </div>
  );
}

function IdeaList({ ideas, selected, onPick }) {
  return (
    <ul className="coach__ideas">
      {ideas.map((idea) => (
        <li key={idea.title}>
          <button
            type="button"
            className="coach-idea"
            aria-pressed={selected === idea.title}
            onClick={() => onPick(idea.title)}
          >
            <b>{idea.title}</b>
            <small>{idea.why}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The solution for next time: save without one, ask the AI, or pick or write
 * your own. What a button brings up shows under the three buttons. Nothing is sent to the AI until its button is pressed.
 */
function PlanStep({ stepRef, ideas, onAskAi, initial, savedPlan, saving, error, onSave, result }) {
  const [text, setText] = useState(initial);
  const [source, setSource] = useState(initial ? 'own' : null); // null | 'ai' | 'own' | 'none'
  const [savedWithout, setSavedWithout] = useState(false);
  const [ai, setAi] = useState({ loading: false, ideas: null, note: null, problem: null });
  // A new plan becomes a habit unless you say no; an unchanged one was offered before.
  const [choice, setChoice] = useState(null);
  const [times, setTimes] = useState(1);
  const add = choice ?? text.trim() !== savedPlan.trim();

  const askAi = async () => {
    setSource('ai');
    setAi({ loading: true, ideas: null, note: null, problem: null });
    try {
      const { ideas: found, note } = await onAskAi();
      setAi({ loading: false, ideas: found, note, problem: null });
    } catch (e) {
      setAi({ loading: false, ideas, note: null, problem: e.message });
    }
  };

  const saveWithout = async () => {
    setSource('none');
    setText('');
    setSavedWithout(false);
    setSavedWithout(await onSave('', null));
  };

  const shown = source === 'ai' ? ai.ideas : null;
  return (
    <div className="coach__step" ref={stepRef}>
      <div className="coach__choices">
        <button
          type="button"
          className="button button--quiet"
          aria-pressed={source === 'none'}
          disabled={saving}
          onClick={saveWithout}
        >
          Save without a solution
        </button>
        <button
          type="button"
          className="button button--quiet"
          data-autofocus
          onClick={askAi}
          disabled={ai.loading || saving}
          aria-pressed={source === 'ai'}
          aria-describedby="coach-ai-note"
        >
          {ai.ideas && !ai.problem ? 'More AI suggestions' : 'AI suggestion'}
        </button>
        <button
          type="button"
          className="button button--quiet"
          aria-pressed={source === 'own'}
          disabled={saving}
          onClick={() => setSource('own')}
        >
          Pick your own solution
        </button>
      </div>
      <p className="coach__note" id="coach-ai-note">
        AI suggestion sends this habit’s name and goals, your answers above and your earlier plans
        for it to Claude, an AI by Anthropic. Nothing is sent unless you press it. AI ideas can be
        wrong.
      </p>
      {source === 'none' && savedWithout && <div className="coach__end">{result}</div>}
      {source === 'ai' && ai.loading && (
        <p className="coach__thinking" role="status">
          The AI is looking for ideas that fit you…
        </p>
      )}
      {source === 'ai' && ai.problem && (
        <p className="coach__problem" role="alert">
          {ai.problem} {ideas.length > 0 && 'Here are my own ideas instead.'}
        </p>
      )}
      {source === 'ai' && ai.note && <Bubble>{ai.note}</Bubble>}
      {shown?.length > 0 && (
        <>
          <p className="coach__question">
            Ideas that often help with this:
            {source === 'ai' && !ai.problem && (
              <span className="coach__by-ai">Suggested by AI</span>
            )}
          </p>
          <IdeaList ideas={shown} selected={text} onPick={setText} />
        </>
      )}
      <form
        className="coach__plan"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(text, add ? times : null);
        }}
      >
        {(source === 'own' || shown?.length > 0) && (
          <div className="coach__input">
            <label className="visually-hidden" htmlFor="coach-plan">
              My solution for next time
            </label>
            <input
              id="coach-plan"
              autoFocus={source === 'own'}
              list={source === 'own' ? 'coach-ideas' : undefined}
              value={text}
              maxLength={LIMITS.reflectionText}
              placeholder="Pick an idea or write your own solution"
              onChange={(e) => setText(e.target.value)}
            />
            {source === 'own' && (
              <datalist id="coach-ideas">
                {ideas.map((idea) => (
                  <option key={idea.title} value={idea.title} />
                ))}
              </datalist>
            )}
          </div>
        )}
        {text.trim() && (
          <div className="coach-add">
            <label className="choice">
              <input type="checkbox" checked={add} onChange={(e) => setChoice(e.target.checked)} />
              Add this solution as a new habit
            </label>
            {add && (
              <div className="coach-add__times" role="group" aria-label="How many times?">
                <span aria-hidden="true">How many times?</span>
                <button
                  type="button"
                  className="counter-button"
                  aria-label="One time less"
                  disabled={times <= 1}
                  onClick={() => setTimes(times - 1)}
                >
                  −
                </button>
                <output aria-live="polite">{times === 1 ? 'Once' : `${times} times`}</output>
                <button
                  type="button"
                  className="counter-button"
                  aria-label="One time more"
                  disabled={times >= LIMITS.targetDaysMax}
                  onClick={() => setTimes(times + 1)}
                >
                  +
                </button>
              </div>
            )}
          </div>
        )}
        {text.trim() && (
          <button type="submit" className="button button--primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save my solution'}
          </button>
        )}
      </form>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
