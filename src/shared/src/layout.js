// The lists beside the main column: which ones show, and in what order.
// A layout is { left: [keys], right: [keys], hidden: [keys] }.

export const SIDE_LISTS = Object.freeze({
  left: [
    { key: 'challenges', label: 'Challenges' },
    { key: 'climb', label: 'Your climb' },
    { key: 'progress', label: 'Progress' },
  ],
  right: [
    { key: 'todo', label: 'To-do' },
    { key: 'missed', label: 'Missed' },
    { key: 'awards', label: 'Awards' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'achievements', label: 'Achievements' },
  ],
});
const SIDES = Object.keys(SIDE_LISTS);
const keysOf = (side) => SIDE_LISTS[side].map((l) => l.key);
const ALL_KEYS = SIDES.flatMap(keysOf);

export const DEFAULT_LAYOUT = Object.freeze({
  left: keysOf('left'),
  right: keysOf('right'),
  hidden: [],
});

/** Returns { value } or { errors }. Lists left out go to the end of their side. */
export function validateLayout(input) {
  const errors = {};
  const value = {};
  const check = (name, known) => {
    const list = input?.[name] ?? [];
    if (!Array.isArray(list) || list.some((k) => !known.includes(k))) {
      errors[name] = 'Unknown list.';
      return [];
    }
    return [...new Set(list)];
  };
  for (const side of SIDES) {
    const known = keysOf(side);
    const order = check(side, known);
    value[side] = [...order, ...known.filter((k) => !order.includes(k))];
  }
  value.hidden = check('hidden', ALL_KEYS);
  return Object.keys(errors).length > 0 ? { errors } : { value };
}

/** A saved layout made safe to use: anything odd gives the standard one. */
export const normalizeLayout = (layout) =>
  validateLayout(layout ?? {}).value ?? {
    left: [...DEFAULT_LAYOUT.left],
    right: [...DEFAULT_LAYOUT.right],
    hidden: [],
  };

/** The layout with one list moved to another place on its side. */
export function moveList(layout, side, from, to) {
  const list = [...layout[side]];
  if (from === to || !(from in list) || !(to in list)) return layout;
  list.splice(to, 0, ...list.splice(from, 1));
  return { ...layout, [side]: list };
}

export const toggleList = (layout, key) => ({
  ...layout,
  hidden: layout.hidden.includes(key)
    ? layout.hidden.filter((k) => k !== key)
    : [...layout.hidden, key],
});
