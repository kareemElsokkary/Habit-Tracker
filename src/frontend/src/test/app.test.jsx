import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addMonths, datesInMonth, localDateString } from '@move/shared';
import { describe, expect, it } from 'vitest';
import { emptyCalendar, mockApi, renderApp, signedIn, signedOut } from './utils.jsx';

const habit = (overrides = {}) => {
  const h = {
    id: 'h1',
    kind: 'habit',
    name: 'Morning walk',
    description: null,
    schedule: { type: 'daily' },
    details: {},
    targetDays: null,
    completedDays: 0,
    missedDays: 0,
    steps: [],
    isArchived: false,
    ...overrides,
  };
  // Like the API: each done day adds 1, each missed day takes 1 off.
  return { score: Math.max(0, h.completedDays - h.missedDays), ...h };
};

const trackingBody = (habits) => ({
  status: 200,
  body: { date: localDateString(), weekStart: '', weekEnd: '', habits },
});

/** Tracking + entry routes backed by in-memory state, like the real API. */
function statefulTracking(items) {
  const entries = {};
  return {
    'GET /tracking/:date': () =>
      trackingBody(items.map((i) => ({ ...i, entry: entries[i.habit.id] ?? i.entry }))),
    'PUT /habits/:id/entries/:date': (body, url) => {
      const habitId = url.split('/')[4];
      entries[habitId] = {
        id: `e-${habitId}`,
        habitId,
        date: localDateString(),
        failureReason: null,
        recoveryStrategy: null,
        ...body,
      };
      return { status: 200, body: { entry: entries[habitId] } };
    },
  };
}

describe('authentication screens (T-008)', () => {
  it('sends signed-out users to sign in', async () => {
    mockApi(signedOut);
    renderApp('/habits');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('validates the form before calling the API', async () => {
    const calls = mockApi(signedOut);
    renderApp('/register');
    await userEvent.click(await screen.findByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('shows the server message for wrong credentials', async () => {
    mockApi({
      ...signedOut,
      'POST /auth/login': {
        status: 401,
        body: {
          error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
        },
      },
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
  });

  it('signs in and lands on Today', async () => {
    mockApi({
      ...signedOut,
      'POST /auth/login': { status: 200, body: { user: { id: 'u1', email: 'ana@example.com' } } },
      'GET /tracking/:date': trackingBody([]),
      'GET /calendar/:month': (_body, url) => emptyCalendar(url),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Today/ })).toBeInTheDocument();
    expect(await screen.findByText(/Nothing to track yet/)).toBeInTheDocument();
  });
});

describe('habit management (T-009)', () => {
  it('blocks an empty name without calling the API', async () => {
    const calls = mockApi(signedIn);
    renderApp('/habits/new');
    await userEvent.click(await screen.findByRole('button', { name: 'Create habit' }));
    expect(screen.getByText('Give your habit a name.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('creates a habit on specific weekdays', async () => {
    const calls = mockApi({
      ...signedIn,
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ ...body, id: 'h9' }) } }),
      'GET /habits': {
        status: 200,
        body: { habits: [habit({ name: 'Yoga', schedule: { type: 'weekdays', days: [2, 4] } })] },
      },
    });
    renderApp('/habits/new');
    await userEvent.type(await screen.findByLabelText('Name'), 'Yoga');
    await userEvent.click(screen.getByLabelText('On specific days'));
    const days = screen.getByRole('group', { name: 'Days of the week' });
    for (const day of ['Mon', 'Wed', 'Fri'])
      await userEvent.click(within(days).getByLabelText(day)); // untick defaults
    await userEvent.click(screen.getByRole('button', { name: 'Create habit' }));

    expect(await screen.findByText('Created “Yoga”.')).toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST');
    expect(post.body).toEqual({
      name: 'Yoga',
      description: '',
      details: { goals: [] },
      schedule: { type: 'weekdays', days: [2, 4] },
      targetDays: 30, // the default
      steps: [],
    });
  });

  it('shows an empty state with a way to start', async () => {
    mockApi({ ...signedIn, 'GET /habits': { status: 200, body: { habits: [] } } });
    renderApp('/habits');
    expect(
      await screen.findByRole('link', { name: 'Create your first habit' }),
    ).toBeInTheDocument();
  });

  it('archives a habit after confirmation and refreshes the climb', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /habits': { status: 200, body: { habits: [habit()] } },
      'POST /habits/:id/archive': { status: 200, body: { habit: habit({ isArchived: true }) } },
    });
    renderApp('/habits');
    await userEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    expect(screen.getByText('Archive this habit?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(screen.queryByText('Morning walk')).not.toBeInTheDocument());
    expect(calls.some((c) => c.method === 'POST' && c.path === '/habits/h1/archive')).toBe(true);
    // Archiving triggers a climb refresh so the habit leaves the Challenges list.
    expect(calls.filter((c) => c.method === 'GET' && c.path === '/climb').length).toBeGreaterThan(
      1,
    );
  });
});

describe('daily tracking and reflection (T-010, T-011)', () => {
  it('marks a habit done, moves it out of the list, and can show it again', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
    });
    renderApp('/');
    const done = await screen.findByRole('button', { name: 'Done' });
    expect(done).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(done);
    expect(
      await screen.findByText('“Morning walk” marked done and moved to tracked habits.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Morning walk' })).not.toBeInTheDocument();
    expect(screen.getByText(/All habits are tracked for this day/)).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Show tracked habits (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    const row = screen.getByRole('listitem', { name: 'Morning walk' });
    expect(within(row).getByRole('button', { name: /Done/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Hide tracked habits' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.path).toBe(`/habits/h1/entries/${localDateString()}`);
    expect(put.body).toEqual({ status: 'completed' });
  });

  it('records missed straight away and keeps it when the coach is closed', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    expect(within(coach).getByText(/You missed/)).toHaveTextContent(
      'You missed Morning walk today',
    );
    expect(within(coach).getByRole('button', { name: 'Find a solution' })).toHaveFocus();
    await userEvent.click(within(coach).getByRole('button', { name: 'No need' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The row stayed while the coach was open and leaves the list once it closes.
    expect(screen.queryByRole('listitem', { name: 'Morning walk' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show tracked habits (1)' }));
    expect(screen.getByRole('button', { name: /^(✓ )?Missed$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const puts = calls.filter((c) => c.method === 'PUT');
    expect(puts).toHaveLength(1);
    expect(puts[0].body).toEqual({ status: 'missed' });
  });

  it('explains when a habit is not scheduled and shows weekly progress', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([
        {
          habit: habit({ id: 'h2', name: 'Swim', schedule: { type: 'weekdays', days: [1] } }),
          entry: null,
          trackable: {
            ok: false,
            reason: 'not_scheduled',
            message: 'This habit is not scheduled on that day.',
          },
          week: null,
        },
        {
          habit: habit({ id: 'h3', name: 'Gym', schedule: { type: 'times_per_week', count: 3 } }),
          entry: null,
          trackable: { ok: true },
          week: { completed: 2, target: 3 },
        },
      ]),
    });
    renderApp('/');
    expect(await screen.findByText('This habit is not scheduled on that day.')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 this week')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Done' })).toHaveLength(1);
  });

  it('shows an error with retry when tracking fails to load', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': {
        status: 500,
        body: {
          error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
        },
      },
    });
    renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('progress dashboard (T-012)', () => {
  it('shows an empty state when nothing was tracked', async () => {
    mockApi({
      ...signedIn,
      'GET /dashboard/summary': {
        status: 200,
        body: {
          from: '2026-12-12',
          to: '2026-12-18',
          totals: { completed: 0, missed: 0, tracked: 0, completionRate: null },
          habits: [],
        },
      },
    });
    renderApp('/progress');
    expect(await screen.findByText(/No days tracked in this period/)).toBeInTheDocument();
  });

  it('displays the values returned by the API and requests the chosen range', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /dashboard/summary': {
        status: 200,
        body: {
          from: '2026-12-12',
          to: '2026-12-18',
          totals: { completed: 5, missed: 2, tracked: 7, completionRate: 71.4 },
          habits: [
            {
              habitId: 'h1',
              name: 'Morning walk',
              isArchived: false,
              completed: 5,
              missed: 2,
              completionRate: 71.4,
            },
          ],
        },
      },
    });
    renderApp('/progress');
    expect(await screen.findByText('71.4%')).toBeInTheDocument();
    expect(screen.getByTestId('total-completed')).toHaveTextContent('5');
    expect(screen.getByTestId('total-missed')).toHaveTextContent('2');
    expect(screen.getByText('5 done, 2 missed')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Last 30 days' }));
    await waitFor(() =>
      expect(calls.filter((c) => c.path === '/dashboard/summary')).toHaveLength(2),
    );
    const last = calls.filter((c) => c.path === '/dashboard/summary').at(-1);
    expect(last.url).toContain(`to=${localDateString()}`);
  });

  it('rejects a reversed custom range without calling the API', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /dashboard/summary': {
        status: 200,
        body: {
          from: '2026-12-12',
          to: '2026-12-18',
          totals: { completed: 0, missed: 0, tracked: 0, completionRate: null },
          habits: [],
        },
      },
    });
    renderApp('/progress');
    const from = await screen.findByLabelText('From');
    fireEvent.change(from, { target: { value: '2099-01-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Show range' }));
    expect(
      await screen.findByText('End date must be on or after the start date.'),
    ).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/dashboard/summary')).toHaveLength(1);
  });
});

describe('right-hand column: to-do list and calendar overview', () => {
  const items = () => [
    { habit: habit({ id: 'h1', name: 'Walk' }), entry: null, trackable: { ok: true }, week: null },
    {
      habit: habit({ id: 'h2', name: 'Read' }),
      entry: { id: 'e2', habitId: 'h2', date: localDateString(), status: 'completed' },
      trackable: { ok: true },
      week: null,
    },
    {
      habit: habit({ id: 'h3', name: 'Swim' }),
      entry: null,
      trackable: {
        ok: false,
        reason: 'not_scheduled',
        message: 'This habit is not scheduled on that day.',
      },
      week: null,
    },
  ];

  it('lists what is left to do and lets you undo a tracked habit', async () => {
    let entries = items();
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': () => trackingBody(entries),
      'DELETE /habits/:id/entries/:date': () => {
        entries = entries.map((i) => (i.habit.id === 'h2' ? { ...i, entry: null } : i));
        return { status: 204 };
      },
    });
    renderApp('/');
    const todo = await screen.findByRole('region', { name: 'To-do today' });
    expect(within(todo).getByText('1/2')).toBeInTheDocument();
    expect(within(todo).getByText('Walk')).toBeInTheDocument();
    expect(within(todo).getByText('Read')).toBeInTheDocument();
    expect(within(todo).queryByText('Swim')).not.toBeInTheDocument(); // not scheduled today

    await userEvent.click(within(todo).getByRole('button', { name: 'Undo done for Read' }));
    await waitFor(() => expect(within(todo).getByText('0/2')).toBeInTheDocument());
    expect(within(todo).queryByRole('button', { name: /Undo/ })).not.toBeInTheDocument();
    expect(
      calls.some(
        (c) => c.method === 'DELETE' && c.path === `/habits/h2/entries/${localDateString()}`,
      ),
    ).toBe(true);
  });

  it('colours each day by what was tracked and shows the month totals', async () => {
    const today = localDateString();
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([]),
      'GET /calendar/:month': (_body, url) => {
        const res = emptyCalendar(url);
        res.body.days = res.body.days.map((d) =>
          d.date === today ? { ...d, completed: 2, missed: 1 } : d,
        );
        res.body.totals = { completed: 2, missed: 1, tracked: 3, completionRate: 66.7 };
        return res;
      },
    });
    renderApp('/');
    const calendar = await screen.findByRole('region', { name: /\d{4}/ });
    const todayCell = await within(calendar).findByRole('button', { name: /2 done, 1 missed/ });
    expect(todayCell).toHaveClass('calendar__day--mixed', 'is-today');
    expect(todayCell).toHaveAttribute('data-heat', '3'); // 2 of 3 done
    expect(todayCell).toHaveAttribute('aria-pressed', 'true');
    expect(within(calendar).getByText('66.7%')).toBeInTheDocument();
    expect(within(calendar).getByRole('button', { name: 'Next month' })).toBeDisabled();
    // Days after today can't be opened.
    const futureDays = calendar.querySelectorAll('.calendar__day--future');
    futureDays.forEach((cell) => expect(cell).toBeDisabled());
    const daysInMonth = datesInMonth(today.slice(0, 7)).length;
    expect(futureDays).toHaveLength(daysInMonth - Number(today.slice(8)));
  });

  it('browses to the previous month and opens a day from it', async () => {
    const calls = mockApi({ ...signedIn, 'GET /tracking/:date': trackingBody([]) });
    renderApp('/');
    const calendar = await screen.findByRole('region', { name: /\d{4}/ });
    await userEvent.click(within(calendar).getByRole('button', { name: 'Previous month' }));
    const previous = addMonths(localDateString().slice(0, 7), -1);
    await waitFor(() => expect(calls.some((c) => c.path === `/calendar/${previous}`)).toBe(true));

    const day15 = await within(calendar).findByRole('button', { name: /15.*nothing tracked/ });
    await userEvent.click(day15);
    await waitFor(() =>
      expect(calls.some((c) => c.path === `/tracking/${previous}-15`)).toBe(true),
    );
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('Today');
  });
});

describe('New habit button on Today', () => {
  it('opens a pop-up, validates, and closes with Escape', async () => {
    const calls = mockApi({ ...signedIn, 'GET /tracking/:date': trackingBody([]) });
    renderApp('/?show=habit');
    const open = await screen.findByRole('button', { name: /New habit/ });
    await userEvent.click(open);

    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    expect(within(dialog).getByLabelText('Name')).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));
    expect(within(dialog).getByText('Give your habit a name.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();
  });

  it('creates a habit without leaving Today and shows it straight away', async () => {
    let habits = [];
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': () =>
        trackingBody(
          habits.map((h) => ({ habit: h, entry: null, trackable: { ok: true }, week: null })),
        ),
      'POST /habits': (body) => {
        const created = habit({ ...body, id: 'h-new' });
        habits = [created];
        return { status: 201, body: { habit: created } };
      },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Create a habit' }));
    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Stretch');
    await userEvent.click(within(dialog).getByLabelText('A number of times each week'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));

    expect(await screen.findByText('Created “Stretch”.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('listitem', { name: 'Stretch' })).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST').body).toMatchObject({
      name: 'Stretch',
      schedule: { type: 'times_per_week', count: 3 },
    });
  });

  it('keeps the pop-up open and shows server errors', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([]),
      'POST /habits': {
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please correct the highlighted fields.',
            fields: { name: 'Name is not allowed.' },
          },
        },
      },
    });
    renderApp('/?show=habit');
    await userEvent.click(await screen.findByRole('button', { name: /New habit/ }));
    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'X');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));
    expect(await within(dialog).findByText('Name is not allowed.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('target days counter', () => {
  it('sends the number of days, and rejects invalid values', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([]),
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ ...body, id: 'h9' }) } }),
    });
    renderApp('/?show=habit');
    await userEvent.click(await screen.findByRole('button', { name: /New habit/ }));
    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Meditate');
    const target = within(dialog).getByRole('spinbutton', { name: 'Target days' });
    expect(target).toHaveValue(30);
    await userEvent.clear(target);
    await userEvent.type(target, '0');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));
    expect(within(dialog).getByText(/whole number of days from 1 to 1000/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await userEvent.clear(target);
    await userEvent.type(target, '66');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));
    await screen.findByText('Created “Meditate”.');
    expect(calls.find((c) => c.method === 'POST').body.targetDays).toBe(66);
  });

  it('can go on every day without an end, also for an existing habit', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /habits/:id': { status: 200, body: { habit: habit({ targetDays: null }) } },
      'GET /habits': { status: 200, body: { habits: [] } },
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ ...body, id: 'h9' }) } }),
    });
    const editing = renderApp('/habits/h1/edit');
    // A habit without target days keeps that choice when you edit it.
    expect(await screen.findByLabelText('Every day, no end date')).toBeChecked();
    expect(screen.queryByRole('spinbutton', { name: 'Target days' })).not.toBeInTheDocument();
    editing.unmount();

    renderApp('/habits/new');
    await userEvent.type(await screen.findByLabelText('Name'), 'Read');
    await userEvent.click(screen.getByLabelText('Every day, no end date'));
    await userEvent.click(screen.getByRole('button', { name: 'Create habit' }));
    await screen.findByText('Created “Read”.');
    expect(calls.find((c) => c.method === 'POST').body.targetDays).toBeNull();
  });

  it('shows progress towards the target on Today', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([
        {
          habit: habit({ id: 'h1', name: 'Run', targetDays: 66, completedDays: 8 }),
          entry: null,
          trackable: { ok: true },
          week: null,
        },
        {
          habit: habit({ id: 'h2', name: 'Read', targetDays: 10, completedDays: 12 }),
          entry: null,
          trackable: { ok: true },
          week: null,
        },
        {
          habit: habit({ id: 'h3', name: 'Water' }),
          entry: null,
          trackable: { ok: true },
          week: null,
        },
      ]),
    });
    renderApp('/');
    const runRow = await screen.findByRole('listitem', { name: 'Run' });
    const run = within(runRow).getByRole('progressbar', { name: 'Run: progress to target' });
    expect(run).toHaveAttribute('aria-valuenow', '8');
    expect(run).toHaveAttribute('aria-valuemax', '66');
    expect(within(runRow).getByText('8/66 days')).toBeInTheDocument();
    const readRow = screen.getByRole('listitem', { name: 'Read' });
    expect(within(readRow).getByText(/Goal reached/)).toHaveTextContent('Goal reached: 10/10 days');
    expect(
      within(readRow).getByRole('progressbar', { name: 'Read: progress to target' }),
    ).toHaveAttribute('aria-valuetext', '12 of 10 days done');
    const habitList = document.querySelector('.track-list');
    expect(within(habitList).getAllByRole('progressbar')).toHaveLength(2); // none for the ongoing habit
  });
});

describe('to-do list', () => {
  it('marks a habit done when you click it', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
    });
    renderApp('/');
    const todo = await screen.findByRole('region', { name: 'To-do today' });
    await userEvent.click(within(todo).getByRole('button', { name: 'Mark Morning walk done' }));
    expect(
      await within(todo).findByRole('button', { name: 'Undo done for Morning walk' }),
    ).toBeInTheDocument();
    expect(within(todo).getByText('1/1')).toBeInTheDocument();
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.path).toBe(`/habits/h1/entries/${localDateString()}`);
    expect(put.body).toEqual({ status: 'completed' });
  });
});

describe('mind coach after a missed habit', () => {
  it('walks through reason, trigger and plan, then points out a recurring reason', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ id: 'h9', ...body }) } }),
      'GET /habits/:id/entries': {
        status: 200,
        body: {
          entries: [
            { id: 'a', status: 'missed', failureCategory: 'no_time' },
            { id: 'b', status: 'missed', failureCategory: 'no_time' },
            { id: 'c', status: 'missed', failureCategory: 'tired' },
            { id: 'd', status: 'completed', failureCategory: null },
          ],
        },
      },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));

    await userEvent.click(within(coach).getByRole('button', { name: 'No time' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Work ran late' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Pick your own solution' }));
    // Only the field shows; the built-in ideas are in its list.
    expect(within(coach).queryByText('Ideas that often help with this:')).not.toBeInTheDocument();
    const field = within(coach).getByPlaceholderText('Pick an idea or write your own solution');
    expect(field).toHaveFocus();
    const options = [...field.list.options].map((o) => o.value);
    expect(options).toContain('Put it in my calendar as a fixed appointment');
    await userEvent.type(field, 'Put it in my calendar as a fixed appointment');
    // The solution becomes a new habit: once unless you choose more.
    expect(within(coach).getByLabelText('Add this solution as a new habit')).toBeChecked();
    expect(within(coach).getByText('Once')).toBeInTheDocument();
    await userEvent.click(within(coach).getByRole('button', { name: 'Save my solution' }));

    expect(await within(coach).findByText(/Thanks for being honest/)).toBeInTheDocument();
    expect(
      within(coach).getByText(/“No time” has got in the way 2 times in the last 30 days/),
    ).toBeInTheDocument();
    const lastPut = calls.filter((c) => c.method === 'PUT').at(-1);
    expect(lastPut.body).toEqual({
      status: 'missed',
      failureCategory: 'no_time',
      failureReason: 'Work ran late',
      recoveryStrategy: 'Put it in my calendar as a fixed appointment',
    });
    expect(calls.find((c) => c.method === 'POST' && c.path === '/habits').body).toEqual({
      name: 'Put it in my calendar as a fixed appointment',
      description: 'My plan after missing “Morning walk”.',
      schedule: { type: 'daily' },
      targetDays: 1,
      solutionFor: 'h1',
    });
    expect(calls.some((c) => c.path.endsWith('/ideas'))).toBe(false); // nothing went to the AI
    expect(
      within(coach).getByText(/as a solution under “Morning walk”. Do it once/),
    ).toBeInTheDocument();
    const lookup = calls.find((c) => c.path === '/habits/h1/entries');
    expect(lookup.url).toContain(`to=${localDateString()}`);

    expect(within(coach).queryByRole('button', { name: /try again/ })).not.toBeInTheDocument();
    await userEvent.click(within(coach).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show tracked habits (1)' }));
    const row = screen.getByRole('listitem', { name: 'Morning walk' });
    expect(within(row).getByText('No time')).toBeInTheDocument();
    expect(within(row).getByText('Work ran late')).toBeInTheDocument();
  });

  it('reminds you of your goals after a miss', async () => {
    const goals = ['Be healthier', 'Clear my head'];
    mockApi({
      ...signedIn,
      ...statefulTracking([
        { habit: habit({ details: { goals } }), entry: null, trackable: { ok: true }, week: null },
      ]),
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
    });
    renderApp('/');
    expect(await screen.findByText('Be healthier, Clear my head')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    const why = within(coach).getByRole('region', { name: 'Remember why you started' });
    expect(within(why).getByText('Clear my head')).toBeInTheDocument();
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'I forgot' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Skip' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Save without a solution' }));
    expect(
      await within(coach).findByRole('region', { name: 'This is what you’re doing it for' }),
    ).toBeInTheDocument();
  });

  it('asks the AI only when its button is pressed, and falls back to the built-in ideas', async () => {
    let answer = {
      status: 200,
      body: {
        ideas: [{ title: 'Walk during lunch', why: 'Late work can’t reach it.' }],
        note: null,
      },
    };
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ id: 'h9', ...body }) } }),
      'POST /habits/:id/ideas': () => answer,
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'No time' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Work ran late' }));
    expect(within(coach).getByText(/Nothing is sent unless you press it/)).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/ideas'))).toBe(false);

    await userEvent.click(within(coach).getByRole('button', { name: 'AI suggestion' }));
    const idea = await within(coach).findByRole('button', { name: /Walk during lunch/ });
    expect(within(coach).getByText('Suggested by AI')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/habits/h1/ideas').body).toEqual({
      category: 'no_time',
      trigger: 'Work ran late',
    });

    answer = {
      status: 503,
      body: { error: { code: 'AI_NOT_CONFIGURED', message: 'AI suggestions aren’t set up yet.' } },
    };
    await userEvent.click(within(coach).getByRole('button', { name: 'More AI suggestions' }));
    expect(await within(coach).findByRole('alert')).toHaveTextContent(
      'AI suggestions aren’t set up yet. Here are my own ideas instead.',
    );
    expect(
      within(coach).getByRole('button', { name: /Put it in my calendar/ }),
    ).toBeInTheDocument();
    expect(within(coach).queryByText('Suggested by AI')).not.toBeInTheDocument();

    answer = {
      status: 200,
      body: { ideas: [{ title: 'Walk during lunch', why: 'x' }], note: null },
    };
    await userEvent.click(within(coach).getByRole('button', { name: 'AI suggestion' }));
    await userEvent.click(await within(coach).findByRole('button', { name: /Walk during lunch/ }));
    expect(idea).not.toBeInTheDocument();
    await userEvent.click(within(coach).getByRole('button', { name: 'Save my solution' }));
    expect(
      await within(coach).findByText(/as a solution under “Morning walk”/),
    ).toBeInTheDocument();
  });

  it('shows a solution below the habit it is for', async () => {
    const solution = habit({
      id: 'h2',
      name: 'Lay out my shoes',
      solutionFor: { id: 'h1', name: 'Morning walk' },
    });
    const rows = [solution, habit({ id: 'h3', name: 'Read' }), habit()].map((h) => ({
      habit: h,
      entry: null,
      trackable: { ok: true },
      week: null,
    }));
    mockApi({ ...signedIn, ...statefulTracking(rows) });
    renderApp('/');
    const row = await screen.findByRole('listitem', { name: 'Lay out my shoes' });
    expect(within(row).getByText('Solution for Morning walk')).toBeInTheDocument();
    expect(row.previousElementSibling).toBe(screen.getByRole('listitem', { name: 'Morning walk' }));
  });

  it('asks how many times to do the plan, and copes with a habit that already exists', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
      'POST /habits': {
        status: 409,
        body: { error: { code: 'NAME_TAKEN', message: 'Taken.', fields: { name: 'Taken.' } } },
      },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'I forgot' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Skip' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Pick your own solution' }));
    await userEvent.type(within(coach).getByLabelText('My solution for next time'), 'Set an alarm');
    await userEvent.click(within(coach).getByRole('button', { name: 'One time more' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'One time more' }));
    expect(within(coach).getByText('3 times')).toBeInTheDocument();
    await userEvent.click(within(coach).getByRole('button', { name: 'Save my solution' }));
    expect(
      await within(coach).findByText('“Set an alarm” is already one of your habits.'),
    ).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST').body).toMatchObject({ targetDays: 3 });
    expect(calls.filter((c) => c.method === 'PUT').at(-1).body.recoveryStrategy).toBe(
      'Set an alarm',
    );
  });

  it('lets you skip the trigger and save without a plan', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([{ habit: habit(), entry: null, trackable: { ok: true }, week: null }]),
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'I forgot' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Skip' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Save without a solution' }));

    expect(await within(coach).findByText(/Your reflection is saved/)).toBeInTheDocument();
    // The result is under the three buttons, which can still be used.
    const after = (name, text) =>
      within(coach)
        .getByRole('button', { name })
        .compareDocumentPosition(within(coach).getByText(text)) & Node.DOCUMENT_POSITION_FOLLOWING;
    for (const name of ['Save without a solution', 'AI suggestion', 'Pick your own solution'])
      expect(after(name, /Your reflection is saved/)).toBeTruthy();
    await userEvent.click(within(coach).getByRole('button', { name: 'Pick your own solution' }));
    expect(within(coach).getByLabelText('My solution for next time')).toBeInTheDocument();
    expect(within(coach).queryByText(/Your reflection is saved/)).not.toBeInTheDocument();
    expect(within(coach).queryByText(/has got in the way/)).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PUT').at(-1).body).toEqual({
      status: 'missed',
      failureCategory: 'forgot',
      failureReason: null,
      recoveryStrategy: null,
    });
  });

  it('opens an existing reflection for editing, pre-filled', async () => {
    const calls = mockApi({
      ...signedIn,
      ...statefulTracking([
        {
          habit: habit(),
          entry: {
            id: 'e1',
            habitId: 'h1',
            date: localDateString(),
            status: 'missed',
            failureCategory: 'tired',
            failureReason: 'Slept badly',
            recoveryStrategy: 'Go to bed earlier',
          },
          trackable: { ok: true },
          week: null,
        },
      ]),
      'GET /habits/:id/entries': { status: 200, body: { entries: [] } },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Show tracked habits (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit reflection' }));
    const coach = screen.getByRole('dialog', { name: 'Mind coach' });
    expect(
      within(coach).queryByRole('button', { name: 'Find a solution' }),
    ).not.toBeInTheDocument();
    expect(within(coach).getByRole('button', { name: 'Too tired' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(coach).getByRole('button', { name: 'Too tired' }));
    expect(within(coach).getByLabelText('Describe the trigger')).toHaveValue('Slept badly');
    await userEvent.click(within(coach).getByRole('button', { name: 'Next' }));
    const plan = within(coach).getByLabelText('My solution for next time');
    expect(plan).toHaveValue('Go to bed earlier');
    // An unchanged plan isn't added a second time.
    expect(within(coach).getByLabelText('Add this solution as a new habit')).not.toBeChecked();
    await userEvent.clear(plan);
    await userEvent.type(plan, 'Lights out at 23:00');
    await userEvent.click(within(coach).getByLabelText('Add this solution as a new habit'));
    await userEvent.click(within(coach).getByRole('button', { name: 'Save my solution' }));
    await within(coach).findByText(/Thanks for being honest/);
    expect(calls.filter((c) => c.method === 'PUT').at(-1).body).toMatchObject({
      failureCategory: 'tired',
      failureReason: 'Slept badly',
      recoveryStrategy: 'Lights out at 23:00',
    });
  });

  it('shows an error inside the coach when saving fails', async () => {
    let fail = false;
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([
        { habit: habit(), entry: null, trackable: { ok: true }, week: null },
      ]),
      'PUT /habits/:id/entries/:date': (body) =>
        fail
          ? {
              status: 500,
              body: {
                error: {
                  code: 'INTERNAL_ERROR',
                  message: 'Something went wrong. Please try again.',
                },
              },
            }
          : {
              status: 201,
              body: { entry: { id: 'e1', habitId: 'h1', date: localDateString(), ...body } },
            },
    });
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Missed' }));
    const coach = await screen.findByRole('dialog', { name: 'Mind coach' });
    await userEvent.click(within(coach).getByRole('button', { name: 'Find a solution' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'No time' }));
    await userEvent.click(within(coach).getByRole('button', { name: 'Skip' }));
    fail = true;
    await userEvent.click(within(coach).getByRole('button', { name: 'Save without a solution' }));
    expect(await within(coach).findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('dialog', { name: 'Mind coach' })).toBeInTheDocument();
  });
});

describe('habit steps', () => {
  it('adds, suggests, reorders and removes steps in the form', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([]),
      'POST /habits': (body) => ({ status: 201, body: { habit: habit({ ...body, id: 'h9' }) } }),
    });
    renderApp('/?show=habit');
    await userEvent.click(await screen.findByRole('button', { name: /New habit/ }));
    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    const suggest = within(dialog).getByRole('button', { name: 'Suggest steps' });
    expect(suggest).toBeDisabled(); // needs a name first

    await userEvent.type(within(dialog).getByLabelText('Name'), 'Morning run');
    await userEvent.click(within(dialog).getByRole('button', { name: '+ Add step' }));
    expect(within(dialog).getByLabelText('Step 1')).toHaveFocus();
    await userEvent.type(within(dialog).getByLabelText('Step 1'), 'Fill water bottle');
    await userEvent.click(suggest);
    expect(within(dialog).getByRole('status')).toHaveTextContent('Added 4 suggested steps');
    expect(within(dialog).getByLabelText('Step 2')).toHaveValue('Put on running clothes');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Move step 2 up' }));
    expect(within(dialog).getByLabelText('Step 1')).toHaveValue('Put on running clothes');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove step 5' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create habit' }));

    await screen.findByText('Created “Morning run”.');
    expect(calls.find((c) => c.method === 'POST').body.steps).toEqual([
      { id: null, title: 'Put on running clothes' },
      { id: null, title: 'Fill water bottle' },
      { id: null, title: 'Warm up for 5 minutes' },
      { id: null, title: 'Run' },
    ]);
  });

  it('ticks steps on Today and marks the habit done after the last one', async () => {
    const steps = [
      { id: 's1', title: 'Warm up' },
      { id: 's2', title: 'Run' },
    ];
    let checked = [];
    let entry = null;
    const calls = mockApi({
      ...signedIn,
      'GET /tracking/:date': () =>
        trackingBody([
          {
            habit: habit({ steps }),
            entry,
            trackable: { ok: true },
            week: null,
            checkedStepIds: checked,
          },
        ]),
      'PUT /habits/:id/steps/:stepId/checks/:date': (_b, url) => {
        checked = [...checked, url.split('/')[6]];
        return { status: 200, body: { checked: true } };
      },
      'DELETE /habits/:id/steps/:stepId/checks/:date': (_b, url) => {
        checked = checked.filter((id) => id !== url.split('/')[6]);
        return { status: 200, body: { checked: false } };
      },
      'PUT /habits/:id/entries/:date': (body) => {
        entry = { id: 'e1', habitId: 'h1', date: localDateString(), ...body };
        return { status: 201, body: { entry } };
      },
    });
    renderApp('/');
    const row = await screen.findByRole('listitem', { name: 'Morning walk' });
    expect(within(row).getByText('0/2 steps')).toBeInTheDocument();

    await userEvent.click(within(row).getByRole('checkbox', { name: 'Warm up' }));
    expect(within(row).getByText('1/2 steps')).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('checkbox', { name: 'Warm up' }));
    await waitFor(() => expect(within(row).getByText('0/2 steps')).toBeInTheDocument());
    expect(
      calls.some(
        (c) => c.method === 'DELETE' && c.path.endsWith(`/steps/s1/checks/${localDateString()}`),
      ),
    ).toBe(true);

    await userEvent.click(within(row).getByRole('checkbox', { name: 'Warm up' }));
    await userEvent.click(within(row).getByRole('checkbox', { name: 'Run' }));
    expect(
      await screen.findByText('“Morning walk” marked done and moved to tracked habits.'),
    ).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT' && c.path.includes('/entries/')).body).toEqual({
      status: 'completed',
    });
    await userEvent.click(screen.getByRole('button', { name: 'Show tracked habits (1)' }));
    const doneRow = screen.getByRole('listitem', { name: 'Morning walk' });
    expect(within(doneRow).getByRole('button', { name: /Done/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(doneRow).getByRole('checkbox', { name: 'Run' })).toBeChecked();
  });

  it('shows target progress under the habit as a bar', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': trackingBody([
        {
          habit: habit({ targetDays: 40, completedDays: 10 }),
          entry: null,
          trackable: { ok: true },
          week: null,
        },
      ]),
    });
    renderApp('/');
    const row = await screen.findByRole('listitem', { name: 'Morning walk' });
    const bar = within(row).getByRole('progressbar', { name: 'Morning walk: progress to target' });
    expect(bar).toHaveClass('target__bar');
    expect(bar.querySelector('.target__fill')).toHaveStyle({ width: '25%' });
    expect(within(row).getByText('10/40 days')).toBeInTheDocument();
  });
});
