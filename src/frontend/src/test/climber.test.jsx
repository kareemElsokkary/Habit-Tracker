import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { contrast, HEAT_MAX, localDateString } from '@move/shared';
import { describe, expect, it } from 'vitest';
import { dayHeat, HEAT_LEVELS, ON_HEAT } from '../lib/scoreTone.js';
import { climbOf, mockApi, renderApp, signedIn } from './utils.jsx';

export const habitRow = (id, name, extra = {}) => ({
  habit: {
    id,
    kind: 'habit',
    name,
    description: null,
    schedule: { type: 'daily' },
    details: {},
    targetDays: null,
    completedDays: 0,
    missedDays: 0,
    score: 0,
    steps: [],
    isArchived: false,
    ...extra,
  },
  entry: null,
  trackable: { ok: true },
});

describe('climbs', () => {
  it('lists the habits above the mountain and shows the chosen habit’s climb', async () => {
    mockApi({
      ...signedIn,
      'GET /climb': {
        status: 200,
        body: {
          climbs: [climbOf('h1', 'Walk', 13, { targetDays: 30 }), climbOf('h2', 'Read', 4)],
        },
      },
      'GET /habits': { status: 200, body: { habits: [] } },
    });
    renderApp('/habits');
    const side = await screen.findByRole('complementary', { name: 'Your climbs' });
    const list = await within(side).findByRole('region', { name: 'Challenges' });
    expect(within(list).getByRole('button', { name: /Walk/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(list).getByText('13/30')).toBeInTheDocument();

    // 30 target days = 3 levels of 10 steps.
    const climb = within(side).getByRole('region', { name: 'Your climb' });
    expect(within(climb).getByText('Level 2 of 3')).toBeInTheDocument();
    expect(within(climb).getByText('Step 3 of 10')).toBeInTheDocument();

    await userEvent.click(within(list).getByRole('button', { name: /Read/ }));
    expect(within(climb).getByText('Level 1')).toBeInTheDocument();
    expect(within(climb).getByText('Step 4 of 10')).toBeInTheDocument();
  });

  it('shows awards per round and completed challenges under the calendar', async () => {
    mockApi({
      ...signedIn,
      'GET /climb': {
        status: 200,
        body: {
          climbs: [
            climbOf('h1', 'Stretch', 15, {
              targetDays: 7, // completed twice, now in round 3
              saved: { completions: ['2026-11-07', '2026-11-14'], achieved: false },
            }),
            climbOf('h2', 'Read', 3, { targetDays: 10 }),
          ],
        },
      },
      'GET /tracking/:date': {
        status: 200,
        body: { date: localDateString(), weekStart: '', weekEnd: '', habits: [] },
      },
    });
    renderApp('/');
    const side = await screen.findByRole('complementary', { name: 'Your climbs' });
    const climb = within(side).getByRole('region', { name: 'Your climb' });
    expect(await within(climb).findByText('Round 3')).toBeInTheDocument();
    expect(within(climb).getByText('Step 1 of 7')).toBeInTheDocument();

    const awards = screen.getByRole('region', { name: 'Awards' });
    // The ring under the climb: (1 + 3) of (7 + 10) target days.
    const ring = within(side).getByRole('region', { name: 'Progress' });
    expect(within(ring).getAllByTestId('ring')).toHaveLength(2);
    expect(
      within(ring).getByRole('img', {
        name: 'Overall progress 24%: Read 3 of 10 days, Stretch 1 of 7 days',
      }),
    ).toBeInTheDocument();
    expect(within(climb).getByText('Level 3 of 3')).toBeInTheDocument(); // two levels climbed before
    expect(within(awards).getByText('1/4')).toBeInTheDocument(); // round 3: first spark
    expect(within(awards).getByText(/completed 2×/)).toBeInTheDocument();
    expect(within(awards).getByText('10 awards earned across all habits')).toBeInTheDocument();

    const achievements = screen.getByRole('region', { name: 'Achievements' });
    expect(within(achievements).getByText('Stretch')).toBeInTheDocument();
    expect(within(achievements).getByText(/2 times/)).toBeInTheDocument();
    expect(within(achievements).getByText('Round 3 is under way')).toBeInTheDocument();
    expect(within(achievements).queryByText('Read')).not.toBeInTheDocument();

    // Read: 3 of 10 days, so only the first spark, and days to go for the rest.
    await userEvent.click(within(side).getByRole('button', { name: /Read/ }));
    expect(within(awards).getByText('1/4')).toBeInTheDocument();
    expect(within(awards).getByText('2 days to go')).toBeInTheDocument(); // halfway at 5
    expect(within(awards).getByText('5 days to go')).toBeInTheDocument(); // 80% at 8
    expect(within(awards).getByText('7 days to go')).toBeInTheDocument(); // completed at 10
  });

  it('an achieved habit leaves the challenges and can be taken for another round', async () => {
    let stretch = climbOf('h1', 'Stretch', 6, { targetDays: 7 });
    let row = habitRow('h1', 'Stretch', { targetDays: 7, score: 6 });
    const calls = mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs: [stretch] } }),
      'GET /tracking/:date': () => ({
        status: 200,
        body: { date: localDateString(), weekStart: '', weekEnd: '', habits: [row] },
      }),
      'PUT /habits/:id/entries/:date': (body) => {
        stretch = climbOf('h1', 'Stretch', 7, { targetDays: 7 });
        const entry = { id: 'e1', habitId: 'h1', ...body };
        row = { ...habitRow('h1', 'Stretch', { targetDays: 7, score: 7, achieved: true }), entry };
        return { status: 200, body: { entry } };
      },
      'POST /habits/:id/rounds': () => {
        stretch = climbOf('h1', 'Stretch', 7, {
          targetDays: 7,
          saved: { completions: ['2026-11-07'], achieved: false },
        });
        row = habitRow('h1', 'Stretch', { targetDays: 7 });
        return { status: 200, body: { habit: row.habit } };
      },
    });
    renderApp('/');
    const side = await screen.findByRole('complementary', { name: 'Your climbs' });
    const climb = () => within(side).getByRole('region', { name: 'Your climb' });
    expect(await within(side).findByText('Step 6 of 7')).toBeInTheDocument();
    await userEvent.click(
      within(await screen.findByRole('listitem', { name: 'Stretch' })).getByRole('button', {
        name: 'Done',
      }),
    );
    // On the summit first, then the pop-up.
    expect(await within(climb()).findByText('Step 7 of 7')).toBeInTheDocument();
    const notifications = screen.getByRole('region', { name: 'Notifications' });
    expect(
      await within(notifications).findByText('Stretch: you reached the top!'),
    ).toBeInTheDocument();
    const popup = await screen.findByRole(
      'dialog',
      { name: 'Habit completed!' },
      { timeout: 4000 },
    );
    expect(within(popup).getByText('Ready for a new challenge?')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(popup).getByRole('button', { name: 'Add a new habit' })).toHaveFocus(),
    );
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }));

    // Gone from the challenges, the mountain is free, and it can't be recorded.
    expect(within(side).queryByRole('region', { name: 'Challenges' })).not.toBeInTheDocument();
    expect(within(climb()).getByText(/The mountain is free/)).toBeInTheDocument();
    expect(within(climb()).getByRole('link', { name: 'Add a new habit' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show tracked habits (1)' }));
    const done = screen.getByRole('listitem', { name: 'Stretch' });
    expect(within(done).getByText(/Goal reached. Take another round/)).toBeInTheDocument();
    expect(within(done).queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();

    // Another round from Achievements.
    await userEvent.click(screen.getByRole('button', { name: 'Take another round of Stretch' }));
    expect(await within(side).findByText('Step 0 of 7')).toBeInTheDocument();
    expect(within(climb()).getByText('Round 2')).toBeInTheDocument();
    expect(within(climb()).getByText(/Round 2 starts on level 2/)).toBeInTheDocument();
    expect(within(climb()).getByText('0 done')).toBeInTheDocument();
    expect(within(side).getByRole('region', { name: 'Challenges' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/habits/h1/rounds')).toBe(true);
  });

  it('after a solution is completed, suggests focusing on the main habit', async () => {
    const solutionFor = { id: 'h1', name: 'Gym' };
    let climbs = [
      climbOf('h1', 'Gym', 3, { targetDays: 20 }),
      { ...climbOf('h2', 'Wake up earlier', 0, { targetDays: 1 }), solutionFor },
    ];
    mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs } }),
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [habitRow('h2', 'Wake up earlier', { targetDays: 1, solutionFor })],
        },
      },
      'PUT /habits/:id/entries/:date': (body) => {
        climbs = [
          climbs[0],
          { ...climbOf('h2', 'Wake up earlier', 1, { targetDays: 1 }), solutionFor },
        ];
        return { status: 200, body: { entry: { id: 'e1', habitId: 'h2', ...body } } };
      },
    });
    renderApp('/');
    const list = await screen.findByRole('region', { name: 'Challenges' });
    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));
    const popup = await screen.findByRole(
      'dialog',
      { name: 'Solution completed!' },
      { timeout: 4000 },
    );
    expect(within(popup).getByText('Now focus on Gym')).toBeInTheDocument();
    expect(within(popup).getByText(/You have 3 of 20 days, so 17 to go/)).toBeInTheDocument();
    expect(within(popup).queryByText(/You reached the top/)).not.toBeInTheDocument();
    // A solution isn't an achievement.
    const achievements = screen.getByRole('region', { name: 'Achievements' });
    expect(within(achievements).queryByText('Wake up earlier')).not.toBeInTheDocument();
    // Nothing to decide: the only button closes the pop-up.
    const buttons = within(popup).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(list).getByRole('button', { name: /Gym/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Finished solutions are on their own tab, between Habits and Give up.
    const tabs = screen.getByRole('navigation', { name: 'Categories' });
    expect(
      within(tabs)
        .getAllByRole('button')
        .map((b) => b.textContent.replace(/\d+$/, '')),
    ).toEqual(['All', 'Habits', 'Solutions', 'Give up', 'Reduce', 'Plans']);
    await userEvent.click(within(tabs).getByRole('button', { name: /^Solutions/ }));
    const finished = screen.getByRole('region', { name: 'Completed solutions' });
    expect(within(finished).getByText('Wake up earlier')).toBeInTheDocument();
    expect(
      within(finished).getByRole('button', { name: 'Take another round of Wake up earlier' }),
    ).toBeInTheDocument();
  });

  it('sets a bigger target from the days already completed', async () => {
    let walk = climbOf('h1', 'Walk', 1, { targetDays: 2 });
    const calls = mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs: [walk] } }),
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [habitRow('h1', 'Walk', { targetDays: 2, score: 1 })],
        },
      },
      'PUT /habits/:id/entries/:date': (body) => {
        walk = climbOf('h1', 'Walk', 2, { targetDays: 2 });
        return { status: 200, body: { entry: { id: 'e1', habitId: 'h1', ...body } } };
      },
      'PATCH /habits/:id': (body) => {
        walk = climbOf('h1', 'Walk', 2, body);
        return { status: 200, body: { habit: habitRow('h1', 'Walk', body).habit } };
      },
    });
    renderApp('/');
    await screen.findByText('Step 1 of 2');
    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));
    const dialog = await screen.findByRole(
      'dialog',
      { name: 'Habit completed!' },
      { timeout: 4000 },
    );
    // Achievements only offers another round.
    expect(screen.getByRole('button', { name: 'Take another round of Walk' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /bigger target for/ })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set a bigger target' }));
    const input = within(dialog).getByLabelText('New target days');
    await userEvent.type(input, '2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save new target' }));
    expect(within(dialog).getByText('Enter a whole number from 3 to 1000.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    await userEvent.clear(input);
    await userEvent.type(input, '10');
    expect(within(dialog).getByText('10 − 2 = 8 days to go')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save new target' }));
    const list = await screen.findByRole('region', { name: 'Challenges' });
    expect(within(list).getByText('2/10')).toBeInTheDocument();
    expect(screen.getByText('Step 2 of 10')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches to the habit just marked done and moves its climber a step up', async () => {
    let walk = climbOf('h1', 'Walk', 2);
    let read = climbOf('h2', 'Read', 4);
    mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs: [walk, read] } }),
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [habitRow('h1', 'Walk'), habitRow('h2', 'Read')],
        },
      },
      'PUT /habits/:id/entries/:date': (body, url) => {
        const id = url.split('/')[4];
        if (id === 'h2') read = climbOf('h2', 'Read', 5);
        else walk = climbOf('h1', 'Walk', 2, { missed: 1 });
        return { status: 200, body: { entry: { id: `e-${id}`, habitId: id, ...body } } };
      },
    });
    renderApp('/');
    const side = await screen.findByRole('complementary', { name: 'Your climbs' });
    const climb = within(side).getByRole('region', { name: 'Your climb' });
    expect(await within(climb).findByText('Step 2 of 10')).toBeInTheDocument();

    const row = await screen.findByRole('listitem', { name: 'Read' });
    // Happy on Done, sad on Missed.
    const boy = () => row.querySelector('.sitter .boy');
    expect(boy()).toHaveClass('boy--sit', 'boy--happy');
    await userEvent.hover(within(row).getByRole('button', { name: 'Missed' }));
    expect(row.querySelector('.sitter')).toHaveAttribute('data-seat', 'missed');
    expect(boy()).toHaveClass('boy--sad');
    await userEvent.hover(within(row).getByRole('button', { name: 'Done' }));
    expect(boy()).toHaveClass('boy--happy');
    await userEvent.click(within(row).getByRole('button', { name: 'Done' }));
    expect(await within(climb).findByText('Step 5 of 10')).toBeInTheDocument();
    const notifications = screen.getByRole('region', { name: 'Notifications' });
    expect(
      await within(notifications).findByText('Read: one step up. Keep climbing!'),
    ).toBeInTheDocument();
    expect(climb.querySelector('.scene__mover.is-away')).toBeNull();
  });
});

describe('colour of the score', () => {
  it('goes from red to green in Challenges, the climb and the rings', async () => {
    mockApi({
      ...signedIn,
      'GET /climb': {
        status: 200,
        body: {
          climbs: [
            climbOf('h1', 'Walk', 3, { missed: 1, targetDays: 10 }),
            climbOf('h2', 'Read', 0, { missed: 1, targetDays: 10 }),
            climbOf('h3', 'Gym', 2, { targetDays: 10 }),
          ],
        },
      },
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [habitRow('h1', 'Walk')],
        },
      },
    });
    renderApp('/');
    const list = await screen.findByRole('region', { name: 'Challenges' });
    const score = (name) =>
      within(list).getByRole('button', { name }).querySelector('.climb-habits__meta');
    expect(score(/Walk/)).toHaveTextContent('2/10');
    expect(score(/Walk/)).toHaveAttribute('data-heat', '4'); // 3 done, 1 missed
    expect(score(/Read/)).toHaveTextContent('0/10');
    expect(score(/Read/)).toHaveAttribute('data-heat', '0');
    expect(score(/Gym/)).toHaveTextContent('2/10');
    expect(score(/Gym/)).toHaveAttribute('data-heat', '4');

    // Your climb and Progress follow.
    const climb = screen.getByRole('region', { name: 'Your climb' });
    expect(climb).toHaveAttribute('data-heat', '4'); // Walk is selected
    expect(within(climb).getByText('Good')).toBeInTheDocument();
    const rings = screen.getByRole('region', { name: 'Progress' });
    const item = (name) => within(rings).getByText(name).closest('li');
    expect(item('Walk')).toHaveAttribute('data-heat', '4');
    expect(item('Read')).toHaveAttribute('data-heat', '0');
    expect(rings.querySelector('.rings__center')).toHaveAttribute('data-heat', '3'); // average
    await userEvent.click(within(list).getByRole('button', { name: /Read/ }));
    expect(climb).toHaveAttribute('data-heat', '0');
  });

  it('has shades that keep the text on them readable', () => {
    expect(HEAT_LEVELS).toHaveLength(HEAT_MAX + 1);
    for (const { color } of HEAT_LEVELS)
      expect(contrast(color, ON_HEAT), color).toBeGreaterThanOrEqual(4.5);
  });

  it('colours calendar days from red (all missed) to dark green (all done)', () => {
    const heat = (completed, missed) => dayHeat({ completed, missed });
    expect(heat(0, 0)).toBeNull();
    expect([heat(0, 2), heat(1, 9), heat(1, 2), heat(1, 1), heat(3, 1), heat(2, 0)]).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
  });
});

describe('awards', () => {
  it('celebrate when earned, also the last one of a finished habit, and react to a click', async () => {
    let climb = climbOf('h1', 'Walk', 1, { targetDays: 2 });
    mockApi({
      ...signedIn,
      'GET /climb': () => ({ status: 200, body: { climbs: [climb] } }),
      'GET /tracking/:date': {
        status: 200,
        body: {
          date: localDateString(),
          weekStart: '',
          weekEnd: '',
          habits: [habitRow('h1', 'Walk')],
        },
      },
      'PUT /habits/:id/entries/:date': (body) => {
        climb = climbOf('h1', 'Walk', 2, { targetDays: 2 });
        return { status: 200, body: { entry: { id: 'e1', habitId: 'h1', ...body } } };
      },
    });
    renderApp('/');
    const awards = await screen.findByRole('region', { name: 'Awards' });
    const award = (name) => within(awards).getByRole('button', { name }).closest('li');
    expect(award(/First spark/)).not.toHaveClass('is-new'); // earned before
    await userEvent.click(award(/Completed/).querySelector('button'));
    expect(award(/Completed/)).toHaveClass('is-clicked');
    expect(within(awards).getByText('All your target days')).toBeInTheDocument();

    const row = await screen.findByRole('listitem', { name: 'Walk' });
    await userEvent.click(within(row).getByRole('button', { name: 'Done' }));
    expect(
      await screen.findByText('Awards earned: 80% there, Completed (Walk)'),
    ).toBeInTheDocument();
    expect(award(/Completed/)).toHaveClass('is-earned', 'is-new');
    expect(award(/First spark/)).not.toHaveClass('is-new');
  });
});

describe('notifications', () => {
  it('can be dismissed, and show errors too', async () => {
    mockApi({
      ...signedIn,
      'GET /climb': { status: 200, body: { climbs: [] } },
      'GET /habits': { status: 200, body: { habits: [habitRow('h1', 'Walk').habit] } },
      'POST /habits/:id/archive': { status: 500, body: { error: { message: 'It broke.' } } },
    });
    renderApp('/habits');
    await userEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    await userEvent.click(screen.getByRole('button', { name: /^(Yes|Archive)/ }));
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(await within(region).findByRole('alert')).toHaveTextContent('It broke.');
    await userEvent.click(within(region).getByRole('button', { name: 'Dismiss notification' }));
    expect(within(region).queryByText('It broke.')).not.toBeInTheDocument();
  });
});
