/** Marks a habit made in the mind coach: "Solution for Morning walk". */
export function SolutionBadge({ habit }) {
  if (!habit.solutionFor) return null;
  return (
    <span className="solution-badge">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.6c.8.7 1.3 1.5 1.3 2.4h5c0-.9.5-1.7 1.3-2.4A6 6 0 0 0 12 3z" />
      </svg>
      Solution for {habit.solutionFor.name}
    </span>
  );
}
