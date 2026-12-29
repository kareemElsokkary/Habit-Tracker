import { describe, expect, it } from 'vitest';
import { suggestSteps } from '../src/stepSuggestions.js';

describe('suggestSteps', () => {
  it('matches the habit name to a playbook', () => {
    expect(suggestSteps('Morning run')).toContain('Warm up for 5 minutes');
    expect(suggestSteps('Read 10 pages')[0]).toBe('Put my phone in another room');
    expect(suggestSteps('Drink 2L of water')).toContain('Fill my bottle in the morning');
  });

  it('falls back to a generic outline', () => {
    expect(suggestSteps('Call grandma')).toEqual([
      'Get ready',
      'Do it',
      'Tick it off and celebrate',
    ]);
    expect(suggestSteps('')).toHaveLength(3);
  });

  it('leaves out steps the habit already has', () => {
    expect(suggestSteps('Run', ['run', ' Warm up for 5 minutes '])).toEqual([
      'Put on running clothes',
      'Stretch and drink water',
    ]);
  });
});
