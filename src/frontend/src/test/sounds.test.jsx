import { screen, waitFor, within } from '@testing-library/react';
import { climbFromEntries, localDateString } from '@move/shared';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSoundOn,
  playDone,
  playKickOff,
  playSummit,
  setSoundOn,
  startFootsteps,
} from '../sound/sounds.js';
import { mockApi, renderApp, signedIn } from './utils.jsx';

/** A tiny stand-in for the Web Audio API that records what is played. */
function fakeAudio() {
  const played = { notes: [], steps: 0 };
  const param = () => ({
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  });
  const node = () => ({ connect: (n) => n, gain: param(), frequency: param(), type: '' });
  class FakeContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'running';
      this.destination = {};
    }
    createOscillator() {
      const osc = { ...node(), start: () => played.notes.push(osc.frequency), stop: () => {} };
      osc.frequency = { setValueAtTime: (f) => (osc.f = f) };
      osc.start = () => played.notes.push(osc.f);
      return osc;
    }
    createGain() {
      return node();
    }
    createBiquadFilter() {
      return node();
    }
    createBuffer(_channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return { ...node(), start: () => (played.steps += 1), stop: () => {} };
    }
  }
  window.AudioContext = FakeContext;
  return played;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  delete window.AudioContext;
  vi.useRealTimers();
});

describe('sound effects', () => {
  it('plays a rising chime for Done and a fanfare for the top', () => {
    const played = fakeAudio();
    playDone();
    expect(played.notes.slice(0, 3)).toEqual([523.25, 659.25, 783.99]); // C, E, G
    const before = played.notes.length;
    playSummit();
    expect(played.notes.length - before).toBeGreaterThanOrEqual(8);
  });

  it('blows a kick-off whistle with a cheering crowd for the mind coach', () => {
    const played = fakeAudio();
    playKickOff();
    expect(played.notes).toHaveLength(4); // two blasts of two high tones
    expect(Math.min(...played.notes)).toBeGreaterThan(2500);
    expect(played.steps).toBe(1); // the crowd's noise
    setSoundOn(false);
    playKickOff();
    expect(played.notes).toHaveLength(4);
  });

  it('plays a footstep every 360 ms for the length of the walk, and can stop early', () => {
    vi.useFakeTimers();
    const played = fakeAudio();
    const stop = startFootsteps(1800);
    vi.advanceTimersByTime(800);
    expect(played.steps).toBe(3); // at 0, 360 and 720 ms
    stop();
    vi.advanceTimersByTime(2000);
    expect(played.steps).toBe(3);
  });

  it('stays silent when sound is switched off, and remembers the choice', () => {
    const played = fakeAudio();
    setSoundOn(false);
    expect(isSoundOn()).toBe(false);
    playDone();
    playSummit();
    expect(played.notes).toHaveLength(0);
    setSoundOn(true);
    expect(isSoundOn()).toBe(true);
  });

  it('does nothing where audio is not available', () => {
    expect(() => {
      playDone();
      startFootsteps(1000)();
      playSummit();
    }).not.toThrow();
  });

  it('has a sound switch in the climbs panel', async () => {
    mockApi({
      ...signedIn,
      'GET /climb': {
        status: 200,
        body: {
          climbs: [
            {
              habitId: 'h1',
              name: 'Walk',
              kind: 'habit',
              score: 2,
              done: 2,
              missed: 0,
              level: 1,
              stepInLevel: 2,
              stepsInLevel: 10,
              levels: null,
              atTop: false,
              awards: { firstSpark: null, halfway: null, eighty: null, completed: null },
              stepsPerLevel: 10,
            },
          ],
        },
      },
      'GET /habits': { status: 200, body: { habits: [] } },
    });
    renderApp('/habits');
    const panel = await screen.findByRole('complementary', { name: 'Your climbs' });
    const toggle = await within(panel).findByRole('button', { name: /Sound on/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(toggle);
    expect(within(panel).getByRole('button', { name: /Sound off/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(window.localStorage.getItem('move:sound')).toBe('off');
  });

  it('plays the chime on Done and the fanfare when the climber reaches the top', async () => {
    const played = fakeAudio();
    const climb = (step) => ({
      habitId: 'h1',
      name: 'Walk',
      kind: 'habit',
      ...climbFromEntries(
        Array.from({ length: step }, (_, i) => ({
          status: 'completed',
          date: `2026-12-${String(i + 1).padStart(2, '0')}`,
        })),
        10,
      ),
    });
    let state = climb(9);
    mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs: [state] } }),
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [
            {
              habit: {
                id: 'h1',
                kind: 'habit',
                name: 'Walk',
                description: null,
                schedule: { type: 'daily' },
                details: {},
                targetDays: null,
                completedDays: 9,
                missedDays: 0,
                score: 9,
                steps: [],
                isArchived: false,
              },
              entry: null,
              trackable: { ok: true },
            },
          ],
        },
      },
      'PUT /habits/:id/entries/:date': (body) => {
        state = climb(10);
        return { status: 200, body: { entry: { id: 'e1', habitId: 'h1', ...body } } };
      },
    });
    renderApp('/');
    const panel = await screen.findByRole('complementary', { name: 'Your climbs' });
    expect(await within(panel).findByText('Step 9 of 10')).toBeInTheDocument();
    const row = await screen.findByRole('listitem', { name: 'Walk' });
    await userEvent.click(within(row).getByRole('button', { name: 'Done' }));
    expect(played.notes.slice(0, 3)).toEqual([523.25, 659.25, 783.99]); // the Done chime

    expect(await screen.findByText('Walk: you reached the top!')).toBeInTheDocument();
    const afterChime = played.notes.length;
    // The fanfare follows once he has climbed onto the peak.
    await waitFor(() => expect(played.notes.length - afterChime).toBeGreaterThanOrEqual(10), {
      timeout: 3000,
    });
    expect(played.notes.slice(afterChime, afterChime + 3)).toEqual([783.99, 783.99, 1046.5]);
  });
});
