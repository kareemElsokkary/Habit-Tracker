/** Progress towards a habit's target number of completed days: a bar with "8/66 days". */
export function TargetProgress({ completed, target, label }) {
  const reached = completed >= target;
  const percent = Math.min(100, Math.round((completed / target) * 100));
  return (
    <div className={`target${reached ? ' target--reached' : ''}`}>
      <div
        className="target__bar"
        role="progressbar"
        aria-label={label ? `${label}: progress to target` : 'Progress to target'}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(completed, target)}
        aria-valuetext={`${completed} of ${target} days done`}
      >
        <span className="target__fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="target__text">
        {reached ? 'Goal reached: ' : ''}
        {Math.min(completed, target)}/{target} days
      </span>
    </div>
  );
}
