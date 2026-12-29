import {
  FEELING_EMOJI,
  GIVEUP_EMOTIONS,
  GIVEUP_GOAL_IDEAS,
  GIVEUP_MILESTONES,
  GIVEUP_SITUATIONS,
  GIVEUP_WHEN,
  LIMITS,
  giveUpProgram,
  ideaEmoji,
  MILESTONE_EMOJI,
  milestoneLabel,
  replacementIdeas,
  suggestEmoji,
  WHEN_EMOJI,
} from '@move/shared';
import { useState } from 'react';
import { Field, FormError } from '../ui.jsx';
import { BadHabit, Emoji, EmojiPicker } from '../HabitEmoji.jsx';
import { GoalsEditor } from '../GoalsEditor.jsx';
import { useSubmit } from './useSubmit.js';

function Section({ number, title, children }) {
  return (
    <section className="gstep" aria-labelledby={`gstep-${number}`}>
      <h3 id={`gstep-${number}`} className="gstep__title">
        <span className="gstep__num" aria-hidden="true">
          {number}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function ToggleChips({ label, options, selected, onChange, emojis = {} }) {
  return (
    <div className="coach__chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className="chip"
          aria-pressed={selected.includes(option)}
          onClick={() =>
            onChange(
              selected.includes(option)
                ? selected.filter((x) => x !== option)
                : [...selected, option],
            )
          }
        >
          <Emoji>{emojis[option]}</Emoji>
          {option}
        </button>
      ))}
    </div>
  );
}

/**
 * Replace a bad habit with a good one in six steps (as in the reference app):
 * the bad habit, your goals, your triggers, the good habit, the target and the
 * milestones you'll celebrate.
 */
export function GiveUpForm({ habit, template, onSubmit, onCancel, submitLabel, submittingLabel }) {
  const start = habit ?? template;
  const d = start?.details ?? {};
  const [badHabit, setBadHabit] = useState(d.badHabit ?? '');
  const [emoji, setEmoji] = useState(d.emoji ?? null); // null: follows the text
  const [goals, setGoals] = useState(d.goals ?? []);
  const [when, setWhen] = useState(d.triggers?.when ?? null);
  const [why, setWhy] = useState(d.triggers?.why ?? '');
  const [emotions, setEmotions] = useState(d.triggers?.emotions ?? []);
  const [situations, setSituations] = useState(d.triggers?.situations ?? []);
  const [place, setPlace] = useState(d.place ?? '');
  const [name, setName] = useState(start?.name ?? '');
  const [targetDays, setTargetDays] = useState(start?.targetDays ?? 30);
  // A ready-made program asks for its starting numbers.
  const program = giveUpProgram(d.program);
  const [numbers, setNumbers] = useState(d.program ?? {});
  const { errors, formError, submitting, submit } = useSubmit({
    kind: 'giveup',
    editing: Boolean(habit),
    onSubmit,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    submit({
      name,
      targetDays: targetDays === '' ? null : Number(targetDays),
      details: {
        badHabit,
        ...(emoji && { emoji }),
        goals: goals.filter((g) => g.trim()),
        triggers: { when, why, emotions, situations },
        place,
        ...(program && {
          program: {
            key: program.key,
            ...Object.fromEntries(
              program.fields.map((f) => [
                f.key,
                numbers[f.key] === '' ? null : Number(numbers[f.key]),
              ]),
            ),
          },
        }),
      },
    });
  };

  return (
    <form className="stack" noValidate onSubmit={handleSubmit}>
      <FormError error={formError} />

      <Section number={1} title="Identify the bad habit">
        <Field label="The habit you want to give up" error={errors['details.badHabit']}>
          {(props) => (
            <input
              {...props}
              value={badHabit}
              maxLength={100}
              placeholder="e.g. Scrolling in bed, sweets at night"
              onChange={(e) => setBadHabit(e.target.value)}
            />
          )}
        </Field>
        <EmojiPicker
          legend="Emoji for the bad habit"
          value={emoji ?? suggestEmoji('giveup', badHabit)}
          onChange={setEmoji}
        />
        {program && (
          <fieldset className="field">
            <legend>{program.name}: your numbers</legend>
            <div className="form-row">
              {program.fields.map((f) => (
                <Field key={f.key} label={f.label}>
                  {(props) => (
                    <input
                      {...props}
                      type="number"
                      min={f.min}
                      max={f.max}
                      step="any"
                      value={numbers[f.key] ?? ''}
                      onChange={(e) => setNumbers({ ...numbers, [f.key]: e.target.value })}
                    />
                  )}
                </Field>
              ))}
            </div>
            {errors['details.program'] && (
              <p className="field__error">{errors['details.program']}</p>
            )}
          </fieldset>
        )}
      </Section>

      <Section number={2} title="Your goals: why do you want to stop?">
        <GoalsEditor
          goals={goals}
          onChange={setGoals}
          ideas={GIVEUP_GOAL_IDEAS}
          error={errors['details.goals']}
        />
      </Section>

      <Section number={3} title="Identify your triggers">
        <fieldset className="field">
          <legend>When does it happen?</legend>
          <div className="coach__chips">
            {GIVEUP_WHEN.map((w) => (
              <button
                key={w.key}
                type="button"
                className="chip"
                aria-pressed={when === w.key}
                onClick={() => setWhen(when === w.key ? null : w.key)}
              >
                <Emoji>{WHEN_EMOJI[w.key]}</Emoji>
                {w.label}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Why does it happen?" optional error={errors['details.why']}>
          {(props) => (
            <input
              {...props}
              value={why}
              maxLength={300}
              placeholder="e.g. I pick up my phone when I can’t sleep"
              onChange={(e) => setWhy(e.target.value)}
            />
          )}
        </Field>
        <div className="field">
          <span className="field__label">Which emotions trigger it?</span>
          <ToggleChips
            label="Emotions"
            options={GIVEUP_EMOTIONS}
            emojis={FEELING_EMOJI}
            selected={emotions}
            onChange={setEmotions}
          />
        </div>
        <div className="field">
          <span className="field__label">Which situations trigger it?</span>
          <ToggleChips
            label="Situations"
            options={GIVEUP_SITUATIONS}
            selected={situations}
            onChange={setSituations}
          />
        </div>
        <Field label="Where does it usually happen?" optional error={errors['details.place']}>
          {(props) => (
            <input
              {...props}
              value={place}
              maxLength={100}
              placeholder="e.g. Bed, sofa, office kitchen"
              onChange={(e) => setPlace(e.target.value)}
            />
          )}
        </Field>
      </Section>

      <Section number={4} title="Replace it with a good habit">
        <Field label="The good habit you’ll do instead" error={errors.name}>
          {(props) => (
            <input
              {...props}
              value={name}
              maxLength={LIMITS.habitName}
              placeholder="e.g. Read 10 pages instead"
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <div className="coach__chips" role="group" aria-label="Good habit ideas">
          {replacementIdeas(badHabit, emotions).map((idea) => (
            <button
              key={idea}
              type="button"
              className="chip"
              aria-pressed={name === idea}
              onClick={() => setName(idea)}
            >
              <Emoji>{ideaEmoji(idea)}</Emoji>
              {idea}
            </button>
          ))}
        </div>
        {badHabit.trim() && name.trim() && (
          <p className="swap" aria-live="polite">
            <BadHabit habit={{ name, details: { badHabit, emoji } }} />
            <span className="swap__arrow" aria-hidden="true">
              →
            </span>
            <span className="visually-hidden">becomes</span>
            <b>
              <Emoji>{ideaEmoji(name)}</Emoji>
              {name}
            </b>
          </p>
        )}
      </Section>

      <Section number={5} title="Track your progress">
        <p className="field__hint">
          Every day you tap <b>Stayed free</b> or <b>Slipped</b>. <b>Log craving</b> counts the
          urges you resist, and <b>Emergency</b> helps you through a strong one.
        </p>
        <Field label="Goal: days free until it’s replaced" error={errors.targetDays}>
          {(props) => (
            <div className="inline-number inline-number--field">
              <input
                {...props}
                type="number"
                min={1}
                max={LIMITS.targetDaysMax}
                value={targetDays}
                onChange={(e) => setTargetDays(e.target.value)}
              />
              <span aria-hidden="true">days</span>
            </div>
          )}
        </Field>
      </Section>

      <Section number={6} title="Celebrate milestones">
        <ul className="milestones" aria-label="Milestones">
          {GIVEUP_MILESTONES.map((n) => (
            <li key={n} className="milestone">
              <Emoji>{MILESTONE_EMOJI[n]}</Emoji>
              {milestoneLabel(n)}
            </li>
          ))}
          <li className="milestone milestone--goal">{targetDays || 'Goal'} days: replaced!</li>
        </ul>
      </Section>

      <div className="actions">
        <button type="submit" className="button button--primary" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
        <button
          type="button"
          className="button button--quiet"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
