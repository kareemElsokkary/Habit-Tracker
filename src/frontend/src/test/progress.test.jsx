import { localDateString } from '@move/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { climbOf, emptyCalendar, mockApi, renderApp, signedIn } from './utils.jsx';

const entry = (id, date, status, extra = {}) => ({
  id,
  date,
  status,
  round: 1,
  failureCategory: null,
  habitId: 'h1',
  habitName: 'Walk',
  kind: 'habit',
  isArchived: false,
  amount: null,
  unit: null,
  ...extra,
});

const routes = {
  ...signedIn,
  'GET /tracking/:date': {
    status: 200,
    body: { date: localDateString(), weekStart: '', weekEnd: '', habits: [] },
  },
  'GET /dashboard/summary': {
    status: 200,
    body: {
      from: '2026-12-01',
      to: '2026-12-07',
      totals: { completed: 3, missed: 1, tracked: 4, completionRate: 75 },
      habits: [],
    },
  },
};

describe('Progress page', () => {
  it('shows progress, calendar, achievements and the whole record', async () => {
    const calls = mockApi({
      ...routes,
      'GET /record': (_body, url) => ({
        status: 200,
        body: url.includes('offset=2')
          ? { total: 3, entries: [entry('e3', '2026-12-01', 'completed')] }
          : {
              total: 3,
              entries: [
                entry('e1', '2026-12-02', 'missed', { failureCategory: 'forgot' }),
                entry('e2', '2026-12-02', 'completed', { habitName: 'Read' }),
              ],
            },
      }),
    });
    renderApp('/progress');

    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: 'Achievements' })).toHaveLength(1);
    expect(document.querySelectorAll('.calendar')).toHaveLength(1);
    const record = screen.getByRole('region', { name: 'Record' });
    expect(await within(record).findByText('I forgot')).toBeInTheDocument();
    expect(within(record).getAllByRole('heading', { level: 3 })).toHaveLength(1); // one day

    await userEvent.click(within(record).getByRole('button', { name: 'Show more' }));
    expect(await within(record).findAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(within(record).queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    await userEvent.click(within(record).getByRole('button', { name: 'Missed' }));
    expect(calls.at(-1).url).toContain('status=missed');
  });

  it('resets the calendar after asking, and can undo it', async () => {
    let resetAt = null;
    const calls = mockApi({
      ...routes,
      'GET /calendar/:month': (_body, url) => {
        const res = emptyCalendar(url);
        return { ...res, body: { ...res.body, resetAt } };
      },
      'POST /calendar/reset': () => {
        resetAt = new Date().toISOString();
        return { status: 204 };
      },
      'DELETE /calendar/reset': () => {
        resetAt = null;
        return { status: 204 };
      },
    });
    renderApp('/progress');
    await userEvent.click(await screen.findByRole('button', { name: 'Reset calendar' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset the calendar?' });
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reset calendar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo reset' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});

describe('score hint', () => {
  it('explains +1 and −1 while creating the first habit only', async () => {
    mockApi(routes);
    const first = renderApp('/habits/new');
    const hint = await screen.findByRole('complementary', { name: 'How your score works' });
    expect(within(hint).getByText('+1')).toBeInTheDocument();
    expect(within(hint).getByText('−1')).toBeInTheDocument();
    first.unmount();

    mockApi({
      ...routes,
      'GET /climb': { status: 200, body: { climbs: [climbOf('h1', 'Walk', 1)] } },
    });
    renderApp('/habits/new');
    expect(await screen.findByRole('region', { name: 'Challenges' })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'How your score works' })).toBeNull();
  });
});

describe('emojis for bad habits', () => {
  it('follow what you type until you pick one', async () => {
    const calls = mockApi({
      ...routes,
      'POST /habits': (body) => ({ status: 201, body: { habit: { ...body, id: 'h9' } } }),
    });
    renderApp('/?show=reduce');
    await userEvent.click(await screen.findByRole('button', { name: /New reduce goal/ }));
    const dialog = screen.getByRole('dialog', { name: 'New reduce goal' });
    const picked = () => within(dialog).getByRole('group', { name: 'Choose an emoji' });
    await userEvent.type(within(dialog).getByLabelText('What do you want to reduce?'), 'Coffee');
    expect(within(picked()).getByRole('button', { name: 'Coffee' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(picked()).getByRole('button', { name: 'Energy drinks' }));
    await userEvent.type(within(dialog).getByLabelText('Counted in'), 'cups');
    await userEvent.type(within(dialog).getByLabelText('Per day now'), '5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start reducing' }));
    await screen.findByText('Created “Coffee”.');
    expect(calls.find((c) => c.method === 'POST').body.details.emoji).toBe('⚡');
  });
});

describe('deleting a habit', () => {
  it('asks first, then removes it from the list', async () => {
    let habits = [
      {
        id: 'h1',
        name: 'Walk',
        kind: 'habit',
        schedule: { type: 'daily' },
        targetDays: null,
        details: {},
        steps: [],
        completedDays: 4,
        missedDays: 1,
        isArchived: false,
      },
    ];
    const calls = mockApi({
      ...routes,
      'GET /habits': () => ({ status: 200, body: { habits } }),
      'DELETE /habits/:id': () => {
        habits = [];
        return { status: 204 };
      },
    });
    renderApp('/habits');
    const open = async () =>
      userEvent.click(await screen.findByRole('button', { name: 'Delete Walk' }));
    await open();
    const dialog = () => screen.getByRole('dialog', { name: 'Delete this habit?' });
    expect(dialog()).toHaveTextContent('all its 5 recorded days');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Keep it' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    await open();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Delete forever' }));
    expect(await screen.findByText('“Walk” deleted.')).toBeInTheDocument();
    expect(await screen.findByText(/You don’t have any habits yet/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('missed list', () => {
  const miss = (id, name, extra = {}, solution = null) => ({
    habit: { id, name, kind: 'habit', details: {}, solutionFor: null },
    entry: {
      id: `e-${id}`,
      date: '2026-12-02',
      status: 'missed',
      failureCategory: 'forgot',
      failureReason: 'Busy evening',
      recoveryStrategy: null,
      ...extra,
    },
    solution,
  });

  it('shows the reason, and leads to the solution or the coach', async () => {
    const calls = mockApi({
      ...routes,
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [
            {
              habit: {
                id: 's1',
                name: 'Set an alarm',
                kind: 'habit',
                schedule: { type: 'daily' },
                details: {},
                steps: [],
                targetDays: 1,
                score: 0,
                solutionFor: { id: 'h1', name: 'Walk' },
              },
              entry: null,
              trackable: { ok: true },
              week: null,
            },
          ],
        },
      },
      'GET /missed': {
        status: 200,
        body: {
          missed: [miss('h1', 'Walk', {}, { id: 's1', name: 'Set an alarm' }), miss('h2', 'Read')],
        },
      },
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
      'PUT /habits/:id/entries/:date': (body) => ({ status: 200, body: { entry: body } }),
    });
    renderApp('/');
    const list = await screen.findByRole('region', { name: 'Missed' });
    const walk = await within(list).findByRole('listitem', { name: 'Walk' });
    expect(walk).toHaveTextContent('Reason: I forgot. Busy evening');
    // A solution is waiting: it is named here and ticked in the to-do list.
    expect(walk).toHaveTextContent('To overcome: Set an alarm');
    expect(within(walk).queryByRole('button')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Mark Set an alarm done' }),
    ).toBeInTheDocument();

    // No solution yet: the coach opens right at the three buttons.
    await userEvent.click(within(list).getByRole('button', { name: 'Overcome: Read' }));
    const coach = screen.getByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Pick your own solution' }));
    await userEvent.type(within(coach).getByLabelText('My solution for next time'), 'Read at 8');
    await userEvent.click(within(coach).getByRole('button', { name: 'Save my solution' }));
    await within(coach).findByText(/Your solution for next time is saved/);
    const saved = calls.find((c) => c.method === 'PUT');
    expect(saved.path).toBe('/habits/h2/entries/2026-12-02');
    expect(saved.body).toMatchObject({ failureCategory: 'forgot', recoveryStrategy: 'Read at 8' });
  });
});

describe('arranging the lists', () => {
  it('hides, shows and sorts them, and saves to the account', async () => {
    localStorage.clear();
    const calls = mockApi({
      ...routes,
      'GET /climb': { status: 200, body: { climbs: [climbOf('h1', 'Walk', 2)] } },
      'GET /settings/layout': { status: 200, body: { layout: { hidden: ['achievements'] } } },
      'PUT /settings/layout': (body) => ({ status: 200, body: { layout: body } }),
    });
    renderApp('/');
    await screen.findByRole('region', { name: 'Challenges' });
    const order = (side) =>
      [...document.querySelectorAll(`${side} .side-list:not([hidden])`)].map((d) => d.dataset.list);
    await waitFor(() =>
      expect(order('.today-layout__side')).toEqual(['todo', 'missed', 'awards', 'calendar']),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Arrange lists' }));
    const dialog = screen.getByRole('dialog', { name: 'Arrange lists' });
    const click = (role, name) => userEvent.click(within(dialog).getByRole(role, { name }));
    await click('checkbox', 'Show Your climb');
    await click('checkbox', 'Show Achievements');
    await click('button', 'Move Calendar up');
    await click('button', 'Move Calendar up');
    expect(within(dialog).getByRole('button', { name: 'Move Calendar up' })).toHaveFocus();
    expect(order('.app-shell__side')).toEqual(['challenges', 'progress']);
    expect(order('.today-layout__side')).toEqual([
      'todo',
      'calendar',
      'missed',
      'awards',
      'achievements',
    ]);
    expect(calls.filter((c) => c.method === 'PUT').at(-1).body).toEqual({
      left: ['challenges', 'climb', 'progress'],
      right: ['todo', 'calendar', 'missed', 'awards', 'achievements'],
      hidden: ['climb'],
    });

    await click('button', 'Back to standard');
    expect(order('.app-shell__side')).toEqual(['challenges', 'climb', 'progress']);
    await click('button', 'Finished');

    // Straight from a list, without the window.
    await userEvent.click(screen.getByRole('button', { name: 'Hide Awards' }));
    expect(screen.queryByRole('region', { name: 'Awards' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show Awards' })).toHaveFocus();
    expect(calls.filter((c) => c.method === 'PUT').at(-1).body.hidden).toEqual(['awards']);
    await userEvent.click(screen.getByRole('button', { name: 'Show Awards' }));
    expect(screen.getByRole('region', { name: 'Awards' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Hidden lists' })).not.toBeInTheDocument();
  });
});
