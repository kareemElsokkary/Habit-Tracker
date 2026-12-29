const MAX_GOALS = 6;

/** The reasons behind a habit: type your own or pick from ideas. */
export function GoalsEditor({ goals, onChange, ideas, error }) {
  return (
    <>
      {goals.map((goal, i) => (
        <div key={i} className="steps-editor__row">
          <input
            aria-label={`Goal ${i + 1}`}
            value={goal}
            maxLength={120}
            onChange={(e) => onChange(goals.map((g, j) => (j === i ? e.target.value : g)))}
          />
          <button
            type="button"
            className="icon-button"
            aria-label={`Remove goal ${i + 1}`}
            onClick={() => onChange(goals.filter((_, j) => j !== i))}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      ))}
      {goals.length < MAX_GOALS && (
        <div className="coach__chips">
          <button type="button" className="chip" onClick={() => onChange([...goals, ''])}>
            + My own goal
          </button>
          {ideas
            .filter((g) => !goals.includes(g))
            .map((g) => (
              <button
                key={g}
                type="button"
                className="chip"
                onClick={() => onChange([...goals, g])}
              >
                + {g}
              </button>
            ))}
        </div>
      )}
      {error && <p className="field__error">{error}</p>}
    </>
  );
}
