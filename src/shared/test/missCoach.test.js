import { describe, expect, it } from 'vitest';
import {
  countSameReason,
  MISS_REASON_KEYS,
  missReasonLabel,
  nextTimeIdeas,
  patternMessage,
} from '../src/missCoach.js';

describe('miss coach rules', () => {
  it('has next-time ideas with a reason for every miss reason', () => {
    for (const key of MISS_REASON_KEYS) {
      const ideas = nextTimeIdeas(key);
      expect(ideas.length).toBeGreaterThanOrEqual(2);
      for (const idea of ideas) {
        expect(idea.title).toBeTruthy();
        expect(idea.why).toBeTruthy();
      }
    }
    expect(nextTimeIdeas('nope')).toEqual([]);
  });

  it('labels reasons', () => {
    expect(missReasonLabel('no_time')).toBe('No time');
    expect(missReasonLabel('nope')).toBeNull();
  });

  it('counts how often the same reason stopped a habit', () => {
    const entries = [
      { status: 'missed', failureCategory: 'no_time' },
      { status: 'missed', failureCategory: 'tired' },
      { status: 'missed', failureCategory: 'no_time' },
      { status: 'completed', failureCategory: null },
    ];
    expect(countSameReason(entries, 'no_time')).toBe(2);
    expect(countSameReason(entries, null)).toBe(0);
  });

  it('only describes a pattern from the second time on', () => {
    expect(patternMessage(1, 'no_time')).toBeNull();
    expect(patternMessage(3, 'no_time')).toMatch(
      /“No time” has got in the way 3 times in the last 30 days/,
    );
    expect(patternMessage(3, 'nope')).toBeNull();
  });
});
