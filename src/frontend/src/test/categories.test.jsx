import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, climbFromEntries, localDateString } from '@move/shared';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp, signedIn } from './utils.jsx';

const today = localDateString();
const ok = { ok: true };

const base = (overrides) => ({
  description: null,
  schedule: { type: 'daily' },
  details: {},
  targetDays: null,
  completedDays: 0,
  missedDays: 0,
  score: 0,
  steps: [],
  items: [],
  isArchived: false,
  ...overrides,
});

const week = Array.from({ length: 7 }, (_, i) => ({
  date: addDays(today, i - 6),
  amount: i === 6 ? 2 : null,
  limit: 3,
}));

const items = [
  { habit: base({ id: 'h1', kind: 'habit', name: 'Morning walk' }), entry: null, trackable: ok },
  {
    habit: base({
      id: 'h2',
      kind: 'giveup',
      name: 'No phone in bed',
      details: {
        badHabit: 'Scrolling',
        goals: ['Sleep better'],
        triggers: { emotions: ['Bored'], situations: ['Before bed'] },
        program: { key: 'social', minutesBefore: 180, limitMinutes: 30 },
      },
    }),
    entry: null,
    trackable: ok,
    giveUp: {
      daysFree: 4,
      totalFree: 6,
      setbacks: 1,
      nextMilestone: 7,
      cravings: { today: 1, thisWeek: 2, lastWeek: 5, weaker: true },
      yesterday: addDays(today, -1),
    },
  },
  {
    habit: base({ id: 'h3', kind: 'reduce', name: 'Less coffee' }),
    entry: null,
    trackable: ok,
    reduce: {
      unit: 'cups',
      first: 5,
      target: 1,
      limit: 3,
      amount: 2,
      logged: true,
      left: 1,
      next: null,
      reachDate: addDays(today, 30),
      week,
    },
  },
  {
    habit: base({
      id: 'h4',
      kind: 'plan',
      name: 'Move house',
      schedule: { type: 'once' },
      details: { category: 'home', startDate: today },
      items: [
        { id: 'p1', title: 'Book the van', dueDate: today, doneOn: null },
        { id: 'p2', title: 'Pack books', dueDate: null, doneOn: today },
      ],
    }),
    entry: null,
    trackable: { ok: false, reason: 'plan' },
  },
];

const tracking = () => ({
  status: 200,
  body: { date: today, weekStart: '', weekEnd: '', habits: items },
});

describe('categories on Today', () => {
  it('filters by tab with counts and per-category buttons', async () => {
    mockApi({ ...signedIn, 'GET /tracking/:date': tracking });
    renderApp('/');
    const tabs = await screen.findByRole('navigation', { name: 'Categories' });
    expect(await within(tabs).findByRole('button', { name: /^All\s*4$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await screen.findByText('Morning walk', { selector: 'a' })).toBeInTheDocument();
    expect(screen.getByText('Less coffee', { selector: 'a' })).toBeInTheDocument();

    await userEvent.click(within(tabs).getByRole('button', { name: /^Give up\s*1$/ }));
    expect(screen.queryByText('Morning walk', { selector: 'a' })).not.toBeInTheDocument();
    expect(screen.getByText('No phone in bed', { selector: 'a' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Under my limit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Over my limit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Give up a habit/ })).toBeInTheDocument();
    expect(screen.getByText('Ideas to start from')).toBeInTheDocument();
    expect(within(tabs).queryByRole('button', { name: /new/i })).not.toBeInTheDocument();
  });

  it('asks what to add from the All tab and opens the matching form', async () => {
    mockApi({ ...signedIn, 'GET /tracking/:date': tracking });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: /^\+?\s*New\s*A habit/ }));
    const chooser = screen.getByRole('dialog', { name: 'What do you want to add?' });
    await userEvent.click(within(chooser).getByRole('button', { name: /New reduce goal/ }));
    const form = screen.getByRole('dialog', { name: 'New reduce goal' });
    expect(within(form).getByRole('button', { name: 'Start reducing' })).toBeInTheDocument();
  });

  it('shows a give-up habit’s progress, and answers yesterday', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': tracking,
      'PUT /habits/:id/entries/:date': { status: 201, body: { entry: {} } },
      'POST /habits/:id/cravings/:date': { status: 201, body: { craving: {} } },
    });
    renderApp('/?show=giveup');
    const row = await screen.findByRole('listitem', { name: 'No phone in bed' });
    expect(within(row).getByText(/cravings resisted/)).toHaveTextContent(
      '2 cravings resisted this week (1 today)',
    );
    expect(
      within(row).getByText('3 fewer than last week. Your cravings are getting weaker.'),
    ).toBeInTheDocument();
    expect(within(row).getByText('About 15 hours won back')).toBeInTheDocument();
    expect(within(row).getByText(/Sleep better/)).toBeInTheDocument();

    await userEvent.click(within(row).getByRole('button', { name: 'Under my limit yesterday' }));
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.path).toBe(`/habits/h2/entries/${addDays(today, -1)}`);
    expect(put.body).toEqual({ status: 'completed' });

    await userEvent.click(within(row).getByRole('button', { name: 'Log craving' }));
    const dialog = screen.getByRole('dialog', { name: 'Craving: Scrolling' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Strong' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Before bed' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'I resisted it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = calls.find((c) => c.method === 'POST');
    expect(post.path).toBe(`/habits/h2/cravings/${today}`);
    expect(post.body).toEqual({ intensity: 4, trigger: 'Before bed', note: '' });
  });

  it('Emergency from the top bar: breathing, then resisted, or the goals before a slip', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /habits': { status: 200, body: { habits: [] } },
      'GET /tracking/:date': tracking,
      'PUT /habits/:id/entries/:date': { status: 201, body: { entry: {} } },
      'POST /habits/:id/cravings/:date': { status: 201, body: { craving: {} } },
    });
    renderApp('/habits');
    const start = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Emergency' }));
      const dialog = screen.getByRole('dialog', { name: 'Emergency' });
      await userEvent.click(await within(dialog).findByRole('button', { name: /Scrolling/ }));
      await userEvent.click(within(dialog).getByRole('button', { name: /Start 3 minutes/ }));
      return dialog;
    };
    let dialog = await start();
    expect(within(dialog).getByText('Breathe in')).toBeInTheDocument();
    expect(within(dialog).getByText('“Sleep better”')).toBeInTheDocument();
    expect(within(dialog).getByText(/4 days free in a row/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /I resisted/ }));
    expect(await within(dialog).findByText(/You beat the urge/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST').body).toEqual({
      intensity: 4,
      trigger: 'Emergency',
    });
    // The pop-up's own ✕ is also called Close.
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1));

    dialog = await start();
    await userEvent.click(within(dialog).getByRole('button', { name: 'I slipped' }));
    expect(within(dialog).getByText('Goal 1 of 3')).toBeInTheDocument();
    for (let i = 0; i < 3; i += 1) {
      await userEvent.click(within(dialog).getByRole('button', { name: /give it up today/ }));
    }
    expect(within(dialog).getByRole('button', { name: 'I won’t do it today' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /mark today as slipped/ }));
    expect(await within(dialog).findByText(/fresh start/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT').body).toEqual({ status: 'missed' });
  });

  it('shows today’s amount of a reduce goal in the challenges', async () => {
    mockApi({
      ...signedIn,
      'GET /habits': { status: 200, body: { habits: [] } },
      'GET /climb': {
        status: 200,
        body: {
          climbs: [
            {
              habitId: 'h3',
              name: 'Coffee',
              kind: 'reduce',
              ...climbFromEntries([], 13),
              reduce: {
                unit: 'cups',
                start: 5,
                target: 1,
                step: 1,
                every: 3,
                from: today,
                today: 2,
              },
            },
          ],
        },
      },
    });
    renderApp('/habits');
    const list = await screen.findByRole('region', { name: 'Challenges' });
    expect(within(list).getByText('2/5 cups')).toBeInTheDocument();
    expect(within(list).queryByText('0/13')).not.toBeInTheDocument();
  });

  it('logs a reduce amount with the counter', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': tracking,
      'PUT /habits/:id/amounts/:date': { status: 200, body: { amount: 3 } },
    });
    renderApp('/?show=reduce');
    const counter = await screen.findByRole('group', { name: 'Amount of Less coffee' });
    expect(screen.getByText('1 cups left today')).toBeInTheDocument();
    await userEvent.click(within(counter).getByRole('button', { name: 'One more cups' }));
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.path).toBe(`/habits/h3/amounts/${today}`);
    expect(put.body).toEqual({ amount: 3 });
  });

  it('ticks a plan task with the day it was done', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': tracking,
      'PUT /habits/:id/items/:itemId': { status: 200, body: { item: {} } },
    });
    renderApp('/?show=plan');
    const bar = await screen.findByRole('progressbar', { name: 'Move house: tasks done' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    await userEvent.click(screen.getByRole('checkbox', { name: /Book the van/ }));
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.path).toBe('/habits/h4/items/p1');
    expect(put.body).toEqual({ done: true, date: today });
    expect(bar).toHaveAttribute('aria-valuenow', '2');
  });
});

describe('progress score', () => {
  it('shows the score as the target progress', async () => {
    const habit = base({
      id: 'h1',
      kind: 'habit',
      name: 'Run',
      targetDays: 10,
      completedDays: 6,
      missedDays: 3,
      score: 3,
    });
    mockApi({
      ...signedIn,
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: today,
          weekStart: '',
          weekEnd: '',
          habits: [{ habit, entry: null, trackable: ok }],
        },
      },
    });
    renderApp('/');
    const bar = await screen.findByRole('progressbar', { name: /Run/ });
    expect(bar).toHaveAttribute('aria-valuenow', '3');
  });
});
