import { useClimb } from '../climb/ClimbContext.jsx';

/** Shown while creating the first habit: how the score works. */
export function ScoreHint() {
  const { climbs } = useClimb();
  if (climbs?.length !== 0) return null;
  return (
    <aside className="score-hint" aria-label="How your score works">
      <p className="score-hint__title">How your score works</p>
      <ul>
        <li>
          <b className="score-hint__points score-hint__points--done">+1</b> Every day you mark Done
        </li>
        <li>
          <b className="score-hint__points score-hint__points--missed">−1</b> Every day you mark
          Missed
        </li>
      </ul>
      <p>The score never goes below 0.</p>
    </aside>
  );
}
