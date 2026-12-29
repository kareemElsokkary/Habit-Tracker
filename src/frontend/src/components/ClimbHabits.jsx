import { formatSteps, kindInfo, limitOn, localDateString, solutionsBelow } from '@move/shared';
import { useClimb } from '../climb/ClimbContext.jsx';
import { heatLabel, heatProps } from '../lib/scoreTone.js';
import { HabitEmoji } from './HabitEmoji.jsx';
import { SolutionBadge } from './SolutionBadge.jsx';

/**
 * "Challenges": the habits that climb, above the mountain. Pick one to see its
 * climb. Achieved habits aren't here; they are in Achievements.
 */
export function ClimbHabits() {
  const { active, selectedId, select } = useClimb();
  if (!active || active.length === 0) return null;
  return (
    <section className="climb-habits surface" aria-labelledby="climb-habits-title">
      <h2 id="climb-habits-title" className="climb-habits__title">
        Challenges
      </h2>
      <ul className="climb-habits__list">
        {solutionsBelow(active, (c) => ({ id: c.habitId, solutionFor: c.solutionFor })).map(
          ({ item: c, nested }) => {
            // Reduce goals show today's amount against today's limit.
            const limit = c.reduce && limitOn(c.reduce, localDateString());
            const over = c.reduce && c.reduce.today > limit;
            const heat = over ? 0 : c.heat; // over today’s limit is red
            const share = c.reduce
              ? over || limit === 0
                ? Number(over)
                : c.reduce.today / limit
              : c.targetDays
                ? Math.min(1, c.score / c.targetDays)
                : c.stepInLevel / c.stepsInLevel;
            return (
              <li key={c.habitId} className={nested ? 'is-solution' : undefined}>
                <button
                  type="button"
                  className="climb-habits__item"
                  aria-pressed={c.habitId === selectedId}
                  onClick={() => select(c.habitId)}
                >
                  <span className="climb-habits__name">
                    {c.achievedOn && (
                      <svg
                        className="climb-habits__trophy"
                        viewBox="0 0 24 24"
                        role="img"
                        aria-label={`Completed ${c.completions.length} ${c.completions.length === 1 ? 'time' : 'times'}`}
                      >
                        <path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4l1 4H9zM8 20h8" />
                      </svg>
                    )}
                    <HabitEmoji habit={c} />
                    {c.name}
                  </span>
                  <span
                    {...heatProps(heat, 'climb-habits__meta')}
                    title={heatLabel(heat) ?? undefined}
                  >
                    {c.reduce
                      ? `${c.reduce.today}/${limit} ${c.reduce.unit}`
                      : c.targetDays
                        ? `${formatSteps(Math.min(c.score, c.targetDays))}/${c.targetDays}`
                        : `${formatSteps(c.score)} ${c.score === 1 ? 'day' : 'days'}`}
                    {heatLabel(heat) && (
                      <span className="visually-hidden"> ({heatLabel(heat)})</span>
                    )}
                  </span>
                  <SolutionBadge habit={c} />
                  {c.kind !== 'habit' && (
                    <span className="climb-habits__kind">
                      {c.badHabit ? `Instead of: ${c.badHabit}` : kindInfo(c.kind).label}
                      {c.reduce && `: today’s limit ${limit}, goal ${c.reduce.target}`}
                    </span>
                  )}
                  <span {...heatProps(heat, 'climb-habits__bar')} aria-hidden="true">
                    <span style={{ width: `${share * 100}%` }} />
                  </span>
                </button>
              </li>
            );
          },
        )}
      </ul>
    </section>
  );
}
