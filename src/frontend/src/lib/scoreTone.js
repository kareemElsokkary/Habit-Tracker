// The colour of a score, by heat (0 to HEAT_MAX, see climbFromEntries).
export const HEAT_LEVELS = [
  { color: '#EF4444', label: 'Critical' },
  { color: '#FB923C', label: 'Needs attention' },
  { color: '#FACC15', label: 'Warning' },
  { color: '#A3E635', label: 'Improving' },
  { color: '#4ADE80', label: 'Good' },
  { color: '#16A34A', label: 'Excellent' },
];

/** Text on these colours. */
export const ON_HEAT = '#0b1f1a';

export const heatLabel = (heat) => HEAT_LEVELS[heat]?.label ?? null;

/** A calendar day's colour: red if all was missed, dark green if all was done, else in between. */
export function dayHeat({ completed, missed }) {
  const total = completed + missed;
  if (total === 0) return null;
  if (completed === 0) return 0;
  if (missed === 0) return HEAT_LEVELS.length - 1;
  return 1 + Math.floor((completed / total) * 4);
}

/** Props that colour an element (see .has-heat) by its heat; none for null. */
export function heatProps(heat, className = '') {
  if (heat === null || heat === undefined) return { className: className || undefined };
  return {
    className: `${className} has-heat`.trim(),
    style: { '--heat': HEAT_LEVELS[heat].color },
    'data-heat': heat,
  };
}
