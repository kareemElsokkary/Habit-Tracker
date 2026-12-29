import { useClimb } from '../climb/ClimbContext.jsx';
import { HabitEmoji } from './HabitEmoji.jsx';
import { heatProps } from '../lib/scoreTone.js';

// Left-column card under the climb: all challenges with target days
// combined into one big ring. Each habit is its own circle nested inside the
// others, all drawn with the lime → teal gradient; the centre shows
// the overall progress.

const MAX_RINGS = 5;
const SIZE = 200;
const STROKE = 12;
const GAP = 4;
const GRADIENT_ID = 'progress-ring-gradient';

const progressOf = (h) => Math.min(1, h.score / h.targetDays);

export function ProgressList() {
  const { climbs, active } = useClimb();
  if (!climbs) return null;
  // Achieved habits have left the challenges, so they aren't in the ring.
  const habits = active.filter((h) => h.targetDays).sort((a, b) => progressOf(b) - progressOf(a));
  const achievedCount = climbs.filter((c) => c.achieved && !c.solutionFor).length;

  const shown = habits.slice(0, MAX_RINGS);
  const totalTarget = habits.reduce((sum, h) => sum + h.targetDays, 0);
  const totalDone = habits.reduce((sum, h) => sum + Math.min(h.score, h.targetDays), 0);
  const overall = totalTarget ? Math.round((totalDone / totalTarget) * 100) : 0;
  const center = SIZE / 2;
  // The middle has the average colour of the habits that have one.
  const heats = habits.map((h) => h.heat).filter((heat) => heat !== null);
  const average = heats.length
    ? Math.round(heats.reduce((sum, heat) => sum + heat, 0) / heats.length)
    : null;

  return (
    <section className="side-card rings" aria-labelledby="rings-title">
      <header className="side-card__head">
        <h2 id="rings-title">Progress</h2>
      </header>
      {habits.length === 0 ? (
        <p className="side-card__empty">
          {achievedCount > 0
            ? 'Every target here is reached. See your Achievements on Today.'
            : 'Give a habit target days to see its progress here.'}
        </p>
      ) : (
        <>
          <div className="rings__chart">
            <svg
              width={SIZE}
              height={SIZE}
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              role="img"
              aria-label={`Overall progress ${overall}%: ${habits
                .map((h) => `${h.name} ${Math.min(h.score, h.targetDays)} of ${h.targetDays} days`)
                .join(', ')}`}
            >
              <defs>
                <linearGradient id={GRADIENT_ID} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--done)' }} />
                  <stop offset="100%" style={{ stopColor: 'var(--teal)' }} />
                </linearGradient>
              </defs>
              {shown.map((habit, i) => {
                const radius = center - STROKE / 2 - i * (STROKE + GAP);
                const circumference = 2 * Math.PI * radius;
                return (
                  <g key={habit.habitId} data-testid="ring" {...heatProps(habit.heat)}>
                    <circle
                      className="rings__track"
                      cx={center}
                      cy={center}
                      r={radius}
                      strokeWidth={STROKE}
                    />
                    <circle
                      className="rings__arc"
                      cx={center}
                      cy={center}
                      r={radius}
                      strokeWidth={STROKE}
                      style={{
                        stroke: habit.heat === null ? `url(#${GRADIENT_ID})` : 'var(--heat)',
                      }}
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference * (1 - progressOf(habit))}
                      transform={`rotate(-90 ${center} ${center})`}
                    />
                  </g>
                );
              })}
            </svg>
            <div {...heatProps(average, 'rings__center')} aria-hidden="true">
              <b>{overall}%</b>
              <span>overall</span>
            </div>
          </div>

          <p className="rings__hint">Circles from the outside in:</p>
          <ul className="rings__legend">
            {habits.map((habit, i) => {
              const reached = habit.score >= habit.targetDays;
              return (
                <li key={habit.habitId} {...heatProps(habit.heat, 'rings__item')}>
                  <span
                    className={`rings__dot${i < MAX_RINGS ? '' : ' rings__dot--off'}`}
                    aria-hidden="true"
                  >
                    {i < MAX_RINGS ? i + 1 : ''}
                  </span>
                  <span className="rings__name">
                    <HabitEmoji habit={habit} />
                    {habit.name}
                  </span>
                  <span className={`rings__days${reached ? ' rings__days--reached' : ''}`}>
                    {reached
                      ? `✓ ${habit.targetDays} days`
                      : `${habit.score}/${habit.targetDays} days`}
                  </span>
                </li>
              );
            })}
          </ul>
          {habits.length > MAX_RINGS && (
            <p className="side-card__empty">
              The ring shows the {MAX_RINGS} habits closest to their goal. Habits without a number
              are not in the ring but count towards the overall progress.
            </p>
          )}
        </>
      )}
    </section>
  );
}
