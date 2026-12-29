import { expect, test } from '@playwright/test';

const uniqueEmail = (label) =>
  `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
const PASSWORD = 'correct horse battery';
const nav = (page, name) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });

async function register(page, email) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Today/ })).toBeVisible();
}

async function createHabit(page, name, setup = async () => {}) {
  await nav(page, 'Habits').click();
  await page.getByRole('link', { name: 'New habit', exact: true }).click();
  await page.getByLabel('Name').fill(name);
  await setup();
  await page.getByRole('button', { name: 'Create habit' }).click();
  await expect(page.getByText(`Created “${name}”.`)).toBeVisible();
}

test('critical MVP journey: register, create, track, reflect, review progress', async ({
  page,
}) => {
  const email = uniqueEmail('journey');
  await register(page, email);
  await expect(page.getByText(/Nothing to track yet/)).toBeVisible();

  // Habit creation from the Today pop-up (validation first, then success).
  await page.getByRole('button', { name: 'Create a habit' }).click();
  const dialog = page.getByRole('dialog', { name: 'New habit' });
  await dialog.getByRole('button', { name: 'Create habit' }).click();
  await expect(dialog.getByText('Give your habit a name.')).toBeVisible();
  await dialog.getByLabel('Name').fill('Walk 20 minutes');
  await expect(dialog.getByLabel('Target days', { exact: true })).toHaveValue('30');
  await dialog.getByLabel('Target days', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/tmp/shot-target.png' });
  await dialog.getByLabel('Every day, no end date').check();
  await dialog.getByRole('button', { name: 'Create habit' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Created “Walk 20 minutes”.')).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Walk 20 minutes' })).toBeVisible();

  // Habit creation from the Habits page.
  await createHabit(page, 'Gym', async () => {
    await page.getByLabel('A number of times each week').check();
    await page.getByRole('spinbutton', { name: /times per week/ }).fill('3');
    await page.getByLabel('Target days', { exact: true }).fill('20');
  });
  await expect(page.getByText('3 times a week, 0/20 days')).toBeVisible();
  await expect(page.getByText('3 times a week')).toBeVisible();

  // Daily tracking.
  await nav(page, 'Today').click();
  const walk = page.getByRole('listitem', { name: 'Walk 20 minutes' });
  const gym = page.locator('.track-list').getByRole('listitem', { name: 'Gym', exact: true });
  const climber = page.getByRole('complementary', { name: 'Your climbs' });
  await expect(climber.getByText('Step 0 of 10', { exact: true })).toBeVisible();
  await walk.getByRole('button', { name: 'Done' }).click();
  // The climber goes one step up.
  await expect(climber.getByText('Step 1 of 10', { exact: true })).toBeVisible();
  await expect(page.getByText('Walk 20 minutes: one step up. Keep climbing!')).toBeVisible();
  // Tracked habits leave the list; the page confirms it.
  await expect(
    page.getByText('“Walk 20 minutes” marked done and moved to tracked habits.'),
  ).toBeVisible();
  await expect(walk).toBeHidden();
  await expect(page.getByText('1 of 2 done')).toBeVisible();

  // Reflection on a missed habit.
  await expect(gym.getByText('0/20 days')).toBeVisible();
  await gym.getByRole('button', { name: 'Missed' }).click();

  // The mind coach: reason → trigger → plan for next time.
  const coach = page.getByRole('dialog', { name: 'Mind coach' });
  await coach.getByRole('button', { name: 'Find a solution' }).click();
  await coach.getByRole('button', { name: 'No time' }).click();
  await coach.getByLabel('Describe the trigger').fill('Worked late');
  await coach.getByRole('button', { name: 'Next' }).click();
  await page.screenshot({ path: '/tmp/shot-plan-step.png' });
  // The AI's answer is faked: tests never call it.
  await page.route('**/ideas', (route) =>
    route.fulfill({
      json: {
        ideas: [
          { title: 'Plan tomorrow the evening before', why: 'A fixed time is easier to protect.' },
          { title: 'Pack my gym bag at breakfast', why: 'You can go straight from work.' },
        ],
        note: null,
      },
    }),
  );
  await coach.getByRole('button', { name: 'AI suggestion' }).click();
  await coach.getByRole('button', { name: /Plan tomorrow the evening before/ }).click();
  await expect(coach.getByText('Once', { exact: true })).toBeVisible();
  await coach.getByRole('button', { name: 'One time more' }).click();
  await page.screenshot({ path: '/tmp/shot-coach.png' });
  await coach.getByRole('button', { name: 'Save my solution' }).click();
  await expect(coach.getByText(/Thanks for being honest/)).toBeVisible();
  await coach.getByRole('button', { name: 'Close' }).click();
  await expect(coach).toBeHidden();
  await expect(gym).toBeHidden();
  // The plan is now a habit of its own, to do twice.
  const plan = page.getByRole('listitem', { name: 'Plan tomorrow the evening before' });
  await expect(plan.getByText('0/2 days')).toBeVisible();
  await expect(plan.getByText('Solution for Gym')).toBeVisible();
  await expect(climber.getByRole('region', { name: 'Progress' })).toBeVisible();
  // Gym waits in the Missed list, with the reason and its solution in the to-do list.
  const missedGym = page
    .getByRole('region', { name: 'Missed' })
    .getByRole('listitem', { name: 'Gym', exact: true });
  await expect(missedGym.getByText('No time. Worked late')).toBeVisible();
  await expect(missedGym.getByText('Plan tomorrow the evening before')).toBeVisible();
  await expect(missedGym.getByRole('button')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Mark Plan tomorrow the evening before done' }),
  ).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-plan.png', fullPage: true });
  await page.getByRole('button', { name: 'Show tracked habits (2)' }).click();
  await expect(walk.getByRole('button', { name: /Done/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(gym.getByText('No time')).toBeVisible();
  await expect(gym.getByText('Worked late')).toBeVisible();

  // Clicking a to-do marks it done; Undo brings it back.
  const list = page.getByRole('region', { name: 'To-do today' });
  await list.getByRole('button', { name: 'Mark Plan tomorrow the evening before done' }).click();
  await expect(list.getByText('2/3')).toBeVisible();
  await expect(plan.getByText('1/2 days')).toBeVisible();
  await list.getByRole('button', { name: /Undo done for Plan tomorrow/ }).click();
  await expect(list.getByText('1/3')).toBeVisible();

  // Edit the reflection; status stays a single record.
  await gym.getByRole('button', { name: 'Edit reflection' }).click();
  await coach.getByRole('button', { name: 'No time' }).click();
  await coach.getByRole('button', { name: 'Next' }).click();
  await coach.getByLabel('My solution for next time').fill('Go before work');
  await coach.getByLabel('Add this solution as a new habit').uncheck();
  await coach.getByRole('button', { name: 'Save my solution' }).click();
  await coach.getByRole('button', { name: 'Close' }).click();
  await expect(gym.getByText('Go before work')).toBeVisible();

  // Right-hand column: to-do list and calendar reflect today's marks.
  const todo = page.getByRole('region', { name: 'To-do today' });
  await expect(todo.getByText('1/3')).toBeVisible();
  await expect(todo.getByRole('button', { name: 'Undo done for Walk 20 minutes' })).toBeVisible();
  const calendar = page.locator('.calendar');
  await expect(calendar.getByText('1 done')).toBeVisible();
  await expect(calendar.getByText('1 missed')).toBeVisible();
  await expect(calendar.locator('.calendar__day.is-today')).toHaveClass(/calendar__day--mixed/);

  // Dashboard reflects what was saved.
  // Red at a missed 0, a shade towards green after a done day.
  const challenges = page.getByRole('region', { name: 'Challenges' });
  const heatOf = (name) => challenges.getByRole('button', { name }).locator('.climb-habits__meta');
  await expect(heatOf(/^Gym/)).toHaveAttribute('data-heat', '0');
  await expect(heatOf(/^Walk/)).toHaveAttribute('data-heat', '3');
  await expect(page.locator('.climber[data-heat="0"]')).toBeVisible();
  await page.locator('.app-shell__side').screenshot({ path: '/tmp/shot-side.png' });

  // The Progress page: everything in one place, and an emptied calendar.
  await nav(page, 'Progress').click();
  const record = page.getByRole('region', { name: 'Record' });
  await expect(record.getByText('Missed', { exact: true }).last()).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-progress.png', fullPage: true });
  await page.getByRole('button', { name: 'Reset calendar' }).click();
  await page.screenshot({ path: '/tmp/shot-reset.png' });
  await page
    .getByRole('dialog', { name: 'Reset the calendar?' })
    .getByRole('button', { name: 'Reset calendar' })
    .click();
  await expect(calendar.getByText('0 done')).toBeVisible();
  await expect(record.getByText('Missed', { exact: true }).last()).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-after-reset.png', fullPage: true });
  await page.getByRole('button', { name: 'Undo reset' }).click();
  await expect(calendar.getByText('1 done')).toBeVisible();

  await expect(page.getByTestId('total-completed')).toHaveText('1');
  await expect(page.getByTestId('total-missed')).toHaveText('1');
  await expect(page.locator('.totals').getByText('50%')).toBeVisible();

  // Data persists across sign-out / sign-in.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Show tracked habits (2)' }).click();
  await expect(
    page.locator('.track-list').getByRole('listitem', { name: 'Gym' }).getByText('Go before work'),
  ).toBeVisible();

  // Habit detail shows the history with the reflection.
  await page.locator('.track-list').getByRole('link', { name: 'Gym' }).click();
  await expect(page.getByRole('heading', { name: 'Gym' })).toBeVisible();
  await expect(page.getByText('Go before work')).toBeVisible();
});

test('a user cannot open another user’s habit', async ({ browser }) => {
  const ownerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  await register(owner, uniqueEmail('owner'));
  await createHabit(owner, 'Private habit');
  await owner.getByRole('link', { name: 'Private habit' }).click();
  const habitUrl = new URL(owner.url()).pathname;

  const intruderContext = await browser.newContext();
  const intruder = await intruderContext.newPage();
  await register(intruder, uniqueEmail('intruder'));
  await intruder.goto(habitUrl);
  await expect(intruder.getByRole('alert')).toHaveText('Habit not found.');
  await expect(intruder.getByText('Private habit')).toHaveCount(0);

  // The owner deletes it: asked first, then it is gone from the list and the challenges.
  await owner.getByRole('button', { name: 'Delete Private habit' }).click();
  await owner.screenshot({ path: '/tmp/shot-delete.png' });
  await owner.getByRole('button', { name: 'Delete forever' }).click();
  await expect(owner.getByText('“Private habit” deleted.')).toBeVisible();
  await expect(owner).toHaveURL(/\/habits$/);
  await expect(owner.getByText(/You don’t have any habits yet/)).toBeVisible();
  await expect(owner.getByRole('button', { name: /Private habit/ })).toHaveCount(0);

  await ownerContext.close();
  await intruderContext.close();
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('habit with steps: add steps, tick them off, habit is done', async ({ page }) => {
  await register(page, uniqueEmail('steps'));
  await page.getByRole('button', { name: 'Create a habit' }).click();
  const dialog = page.getByRole('dialog', { name: 'New habit' });
  await dialog.getByLabel('Name').fill('Read 10 pages');
  await dialog.getByRole('button', { name: 'Suggest steps' }).click();
  await expect(dialog.getByLabel('Step 1', { exact: true })).toHaveValue(
    'Put my phone in another room',
  );
  await dialog.getByRole('button', { name: 'Remove step 3' }).click();
  await dialog.getByLabel('Target days', { exact: true }).fill('10');
  await dialog.getByRole('button', { name: 'Create habit' }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole('listitem', { name: 'Read 10 pages' });
  await expect(row.getByText('0/2 steps')).toBeVisible();
  await row.getByRole('checkbox', { name: 'Put my phone in another room' }).check();
  await expect(row.getByText('1/2 steps')).toBeVisible();
  await row.getByRole('checkbox', { name: 'Read' }).check();
  await expect(
    page.getByText('“Read 10 pages” marked done and moved to tracked habits.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show tracked habits (1)' }).click();
  await expect(row.getByRole('button', { name: /Done/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');

  // Ticks are saved: they survive a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Show tracked habits (1)' }).click();
  await expect(
    page.getByRole('listitem', { name: 'Read 10 pages' }).getByText('2/2 steps'),
  ).toBeVisible();
});

test('categories: give up, reduce and plans from ideas', async ({ page }) => {
  await register(page, uniqueEmail('categories'));
  const tabs = page.getByRole('navigation', { name: 'Categories' });
  const fromIdea = async (tab, idea, submit) => {
    await tabs.getByRole('button', { name: new RegExp(`^${tab}`) }).click();
    await page.getByRole('button', { name: new RegExp(`^${idea}`) }).click();
    const form = page.getByRole('dialog');
    await form.getByRole('button', { name: submit }).click();
    await expect(form).toBeHidden();
  };

  // Give up a habit: stayed free counts a day free.
  await tabs.getByRole('button', { name: /^Give up/ }).click();
  await expect(page.getByRole('button', { name: /^Smoking\s*Replace with/ })).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-ideas.png' });
  await fromIdea('Give up', 'Scrolling on my phone in bed', 'Start the challenge');
  const read = page.getByRole('listitem', { name: 'Read 10 pages instead' });
  await expect(read.getByText('Scrolling on my phone in bed')).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-swap.png' });
  await read.getByRole('button', { name: 'Log craving' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'I resisted it' }).click();
  await expect(read.getByText('1 craving resisted this week (1 today)')).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-giveup.png', fullPage: true });
  await read.getByRole('button', { name: /^Emergency/ }).click();
  const help = page.getByRole('dialog', { name: 'Emergency' });
  await help.getByRole('button', { name: 'Start 3 minutes of support' }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/tmp/shot-emergency.png' });
  await help.getByRole('button', { name: /I resisted/ }).click();
  await help.getByRole('button', { name: 'Close' }).last().click();
  await expect(read.getByText('2 cravings resisted this week (2 today)')).toBeVisible();
  await read.getByRole('button', { name: 'Stayed free' }).click();
  await expect(page.getByText('“Read 10 pages instead” marked stayed free')).toBeVisible();

  // Reduce: today's limit and a counter.
  await fromIdea('Reduce', 'Coffee', 'Start reducing');
  const challenges = page.getByRole('region', { name: 'Challenges' });
  const coffeeRow = challenges.getByRole('button', { name: /^Coffee/ });
  await expect(coffeeRow).toContainText('0/5 cups');
  await expect(coffeeRow).toContainText('today’s limit 5, goal 1');
  const coffee = page.getByRole('listitem', { name: 'Coffee' });
  await expect(coffee.getByText('5 cups left today')).toBeVisible();
  await coffee.getByRole('button', { name: 'One more cups' }).click();
  await coffee.getByRole('button', { name: 'One more cups' }).click();
  await expect(coffee.getByText('3 cups left today')).toBeVisible();
  await expect(coffeeRow).toContainText('2/5 cups');
  await page.screenshot({ path: '/tmp/shot-reduce.png', fullPage: true });
  await page.reload();
  await expect(
    page.getByRole('listitem', { name: 'Coffee' }).getByText('3 cups left today'),
  ).toBeVisible();

  // Plans: tasks from the template, tick one off.
  await fromIdea('Plans', 'Moving house', 'Create plan');
  const plan = page.getByRole('listitem', { name: 'Moving house' });
  const bar = plan.getByRole('progressbar', { name: 'Moving house: tasks done' });
  await expect(bar).toHaveAttribute('aria-valuemax', '7');
  await plan.getByRole('checkbox', { name: /Declutter and donate/ }).check();
  await expect(bar).toHaveAttribute('aria-valuenow', '1');

  // All tab shows every category with counts.
  await tabs.getByRole('button', { name: /^All/ }).click();
  await expect(tabs.getByRole('button', { name: /^All\s*3$/ })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Coffee' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Moving house' })).toBeVisible();

  // All tasks done: the plan leaves Today and is in the record.
  while ((await plan.getByRole('checkbox', { checked: false }).count()) > 0) {
    const open = await plan.getByRole('checkbox', { checked: false }).count();
    await plan.getByRole('checkbox', { checked: false }).first().click();
    await expect(plan.getByRole('checkbox', { checked: false })).toHaveCount(open - 1);
  }
  await expect(page.getByText(/Plan completed: “Moving house”/)).toBeVisible();
  await expect(plan).toHaveCount(0);
  await nav(page, 'Progress').click();
  const record = page.getByRole('region', { name: 'Record' });
  await expect(record.getByRole('link', { name: 'Moving house' })).toBeVisible();
  await expect(record.getByText('Completed', { exact: true })).toBeVisible();
  await record.screenshot({ path: '/tmp/shot-record.png' });
});

test('appearance: dark mode and a custom colour are saved to the account', async ({ page }) => {
  await register(page, uniqueEmail('theme'));
  await page.getByRole('link', { name: 'Appearance' }).click();
  await page.getByText('Dark', { exact: true }).click();
  await page.getByText('Sunrise energy').click();
  await page.getByLabel('Main colour').fill('#2255aa');
  await page.getByRole('button', { name: 'Save appearance' }).click();
  await expect(page.getByText('Appearance saved.')).toBeVisible();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.getByRole('radio', { name: /Sunrise energy/ })).toBeChecked();
  await expect(page.getByLabel('Main colour')).toHaveValue('#2255aa');
});

test('arranging the lists: hide, drag, and it stays after a reload', async ({ page }) => {
  await register(page, uniqueEmail('arrange'));
  await createHabit(page, 'Stretch', async () => {
    await page.getByLabel('Target days', { exact: true }).fill('1');
  });
  await nav(page, 'Today').click();
  await page.getByRole('button', { name: 'Arrange lists' }).click();
  const dialog = page.getByRole('dialog', { name: 'Arrange lists' });
  // A tick counts even when the mouse slips a little.
  const box = dialog.getByRole('checkbox', { name: 'Show Your climb' });
  const at = await box.boundingBox();
  await page.mouse.move(at.x + 5, at.y + 8);
  await page.mouse.down();
  await page.mouse.move(at.x + 11, at.y + 9, { steps: 4 });
  await page.mouse.up();
  await expect(box).not.toBeChecked();
  await dialog
    .getByRole('listitem')
    .filter({ hasText: 'Calendar' })
    .locator('.arrange__grip')
    .dragTo(dialog.getByRole('listitem').filter({ hasText: 'To-do' }));
  await page.screenshot({ path: '/tmp/shot-arrange.png' });
  await dialog.getByRole('button', { name: 'Finished' }).click();
  const right = page.locator('.today-layout__side .side-list:not([hidden])');
  await expect(right.first()).toHaveAttribute('data-list', 'calendar');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(right.first()).toHaveAttribute('data-list', 'calendar');
  await expect(page.getByRole('region', { name: 'Your climb' })).toBeHidden();

  // Hide and show on the list itself.
  await page.getByRole('button', { name: 'Hide Awards' }).click();
  await expect(page.getByRole('region', { name: 'Awards' })).toBeHidden();
  await page.screenshot({ path: '/tmp/shot-hidden.png', fullPage: true });
  await page.getByRole('button', { name: 'Show Awards' }).click();
  await expect(page.getByRole('region', { name: 'Awards' })).toBeVisible();
  // Everything on the right hidden: the middle gets the room.
  for (const name of ['To-do', 'Missed', 'Awards', 'Calendar', 'Achievements'])
    await page.getByRole('button', { name: `Hide ${name}` }).click();
  await page.screenshot({ path: '/tmp/shot-allhidden.png', fullPage: true });

  // Finishing a habit still gets its pop-up, without the mountain.
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Habit completed!' })).toBeVisible();
});

test('achieved habit: leaves the challenges, cannot be recorded, takes another round', async ({
  page,
}) => {
  await register(page, uniqueEmail('achieved'));
  await createHabit(page, 'Drink water', async () => {
    await page.getByLabel('Target days', { exact: true }).fill('1');
  });
  const side = page.getByRole('complementary', { name: 'Your climbs' });
  const challenge = side.getByRole('button', { name: /Drink water/ });
  await expect(challenge).toBeVisible(); // straight after creating it

  await nav(page, 'Today').click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const popup = page.getByRole('dialog', { name: 'Habit completed!' });
  await expect(popup).toBeVisible({ timeout: 12000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/shot-popup.png' });
  await popup.getByRole('button', { name: 'Close' }).click();
  await expect(challenge).toBeHidden();
  await expect(side.getByText(/The mountain is free/)).toBeVisible();
  await page.getByRole('button', { name: 'Show tracked habits (1)' }).click();
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeHidden();
  await page.screenshot({ path: '/tmp/shot-today.png', fullPage: true });

  // The same name is refused, with the reason next to the field.
  await side.getByRole('link', { name: 'Add a new habit' }).click();
  await page.getByLabel('Name').fill('drink WATER');
  await page.getByRole('button', { name: 'Create habit' }).click();
  await expect(page.getByText(/You already achieved “Drink water”/).first()).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-name.png' });

  // Another round, then a bigger target.
  await nav(page, 'Today').click();
  await page.getByRole('button', { name: 'Take another round of Drink water' }).click();
  await expect(challenge).toContainText('0/1');
  await expect(side.getByText('Step 0 of 1', { exact: true })).toBeVisible();
  // Today was counted in round 1; another day counts for round 2 everywhere.
  await expect(page.getByText(/Counted in round 1/)).toBeHidden();
  await page.getByRole('button', { name: 'Show tracked habits (1)' }).click();
  await expect(page.getByText(/Counted in round 1/)).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-round2.png', fullPage: true });
  await expect(side.getByText('Level 2 of 2')).toBeVisible(); // one level up
  await expect(page.getByRole('region', { name: 'Awards' })).toBeVisible();
  await expect(page.locator('.calendar').getByText('0 done')).toBeVisible(); // reset
  const yesterday = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-');
  });
  await page.goto(`/?date=${yesterday}`);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  // Completed again; a bigger target goes on from the day already done.
  await expect(popup).toBeVisible({ timeout: 12000 });
  await popup.getByRole('button', { name: 'Set a bigger target' }).click();
  await popup.getByLabel('New target days').fill('5');
  await expect(popup.getByText('5 − 1 = 4 days to go')).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-bigger.png' });
  await popup.getByRole('button', { name: 'Save new target' }).click();
  await expect(popup).toBeHidden();
  await expect(challenge).toContainText('1/5');
  await expect(side.getByText('Step 1 of 5', { exact: true })).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-after.png', fullPage: true });
});

test('completing a solution leads back to the main habit', async ({ page }) => {
  await register(page, uniqueEmail('solution'));
  await createHabit(page, 'Gym', async () => {
    await page.getByRole('button', { name: '+ Be healthier' }).click();
    await page.getByRole('button', { name: '+ My own goal' }).click();
    await page.getByRole('textbox', { name: 'Goal 2' }).fill('Climb a real mountain');
    await page.screenshot({ path: '/tmp/shot-goal-form.png' });
    await page.getByLabel('Target days', { exact: true }).fill('20');
  });
  await nav(page, 'Today').click();
  await page.getByRole('button', { name: 'Missed', exact: true }).click();
  const coach = page.getByRole('dialog', { name: 'Mind coach' });
  await expect(coach.getByText('Climb a real mountain')).toBeVisible();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: '/tmp/shot-goal-coach.png' });
  await coach.getByRole('button', { name: 'Find a solution' }).click();
  await coach.getByRole('button', { name: 'No time' }).click();
  await coach.getByRole('button', { name: 'Skip' }).click();
  await coach.getByRole('button', { name: 'Save without a solution' }).click();
  await expect(coach.getByText(/Your reflection is saved/)).toBeVisible();
  await page.screenshot({ path: '/tmp/shot-coach-without.png' });
  await coach.getByRole('button', { name: 'Pick your own solution' }).click();
  await coach
    .getByLabel('My solution for next time')
    .fill('Wake up 15 minutes earlier and do it first');
  await page.screenshot({ path: '/tmp/shot-coach-own.png' });
  await coach.getByRole('button', { name: 'Save my solution' }).click();
  await expect(coach.getByText(/Thanks for being honest/)).toBeVisible();
  await coach.getByRole('button', { name: 'Close' }).click();

  const missed = page.getByRole('region', { name: 'Missed' });
  await expect(missed.getByRole('listitem', { name: 'Gym' })).toBeVisible();

  // Its own tab, between Habits and Give up.
  const tabs = page.getByRole('navigation', { name: 'Categories' });
  await tabs.getByRole('button', { name: /^Solutions\s*1$/ }).click();
  const row = page.getByRole('listitem', { name: /^Wake up 15 minutes earlier/ });
  await row.getByRole('button', { name: 'Done', exact: true }).click();
  const popup = page.getByRole('dialog', { name: 'Solution completed!' });
  await expect(popup).toBeVisible({ timeout: 12000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/shot-solution.png' });
  await popup.getByRole('button', { name: 'Close' }).click();
  await expect(popup).toBeHidden();
  const challenges = page.getByRole('region', { name: 'Challenges' });
  await expect(challenges.getByRole('button', { name: /Gym/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Gym is overcome: it leaves the Missed list.
  await expect(missed.getByText('Nothing to overcome. Keep going!')).toBeVisible();
  // Not an achievement: it is under the completed solutions.
  await expect(page.getByRole('region', { name: 'Achievements' })).not.toContainText('Wake up');
  await tabs.getByRole('button', { name: /^Solutions/ }).click();
  await expect(page.getByRole('region', { name: 'Completed solutions' })).toContainText('Wake up');
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/shot-solutions-tab.png' });
});
