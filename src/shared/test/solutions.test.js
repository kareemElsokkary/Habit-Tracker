import { describe, expect, it } from 'vitest';
import { solutionsBelow, validateHabitInput } from '../src/index.js';

const h = (id, parent) => ({ id, solutionFor: parent ? { id: parent } : null });
const order = (list) => solutionsBelow(list).map((x) => (x.nested ? '>' : '') + x.item.id);

describe('solutionsBelow', () => {
  it('puts solutions, and solutions for those, below their habit', () => {
    expect(order([h('s2', 's1'), h('s1', 'a'), h('b'), h('a')])).toEqual(['b', 'a', '>s1', '>s2']);
  });
  it('keeps a solution whose habit is not in the list', () => {
    expect(order([h('s', 'gone'), h('a')])).toEqual(['s', 'a']);
  });
});

it('solutionFor is an id, set only when a habit is created', () => {
  const base = { name: 'X', schedule: { type: 'daily' } };
  const id = '11111111-1111-4111-8111-111111111111';
  expect(validateHabitInput({ ...base, solutionFor: id }).value.solutionFor).toBe(id);
  expect(validateHabitInput({ ...base, solutionFor: 'x' }).errors).toHaveProperty('solutionFor');
  const change = validateHabitInput(
    { name: 'Y', solutionFor: id },
    { partial: true, kind: 'habit' },
  );
  expect(change.value).toEqual({ name: 'Y' });
});
