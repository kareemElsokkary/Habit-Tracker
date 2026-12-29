/**
 * Order a list so every solution comes right below the habit it is for.
 * `habitOf(item)` returns { id, solutionFor: { id } | null }. A solution whose
 * main habit isn't in the list keeps its own place.
 * @returns {Array<{ item, nested: boolean }>}
 */
export function solutionsBelow(items, habitOf = (item) => item) {
  const ids = new Set(items.map((i) => habitOf(i).id));
  const parentOf = (i) => {
    const id = habitOf(i).solutionFor?.id;
    return id && ids.has(id) && id !== habitOf(i).id ? id : null;
  };
  const out = [];
  const add = (item, nested) => {
    out.push({ item, nested });
    for (const child of items) if (parentOf(child) === habitOf(item).id) add(child, true);
  };
  for (const item of items) if (!parentOf(item)) add(item, false);
  return out;
}
