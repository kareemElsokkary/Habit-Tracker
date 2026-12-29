import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  moveList,
  normalizeLayout,
  toggleList,
  validateLayout,
} from '../src/index.js';

describe('layout of the side lists', () => {
  it('fills in what is missing, so new lists show up for everyone', () => {
    expect(normalizeLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(normalizeLayout({ right: ['calendar'], hidden: ['awards'] })).toEqual({
      left: ['challenges', 'climb', 'progress'],
      right: ['calendar', 'todo', 'missed', 'awards', 'achievements'],
      hidden: ['awards'],
    });
    expect(normalizeLayout({ right: ['nope'] })).toEqual(DEFAULT_LAYOUT);
  });

  it('refuses unknown lists and lists on the wrong side', () => {
    expect(validateLayout({ left: ['todo'] }).errors).toHaveProperty('left');
    expect(validateLayout({ hidden: 'todo' }).errors).toHaveProperty('hidden');
  });

  it('moves and hides lists', () => {
    const moved = moveList(DEFAULT_LAYOUT, 'left', 2, 0);
    expect(moved.left).toEqual(['progress', 'challenges', 'climb']);
    expect(moveList(DEFAULT_LAYOUT, 'left', 0, -1)).toBe(DEFAULT_LAYOUT);
    const hidden = toggleList(moved, 'climb');
    expect(hidden.hidden).toEqual(['climb']);
    expect(toggleList(hidden, 'climb').hidden).toEqual([]);
  });
});
