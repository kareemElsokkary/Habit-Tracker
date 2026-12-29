# move

A web application that helps people build positive habits, reduce unwanted ones, and stay consistent through daily tracking and reflection. _Small steps. Big changes._

## Project status

**Phase:** MVP implemented (T-001 to T-015 in [`TASKS.md`](./TASKS.md)).
**MVP principle:** the core habit-tracking experience comes first. AI recommendations are planned for a later phase.

## What the MVP does

- Register, sign in and sign out (email and password, server-side sessions).
- Create, view, edit and archive habits. A habit can be scheduled **every day**, on **specific weekdays**, or **N times per week**, with an optional target number of days to reach (for example 66). Each habit shows its progress, such as 8/66 days. Leave the target empty to keep a habit going.
- Mark each habit **done** or **missed** for any past or current date. There is one record per habit per day, and changing the status updates that record.
- **Give up** habits show your goals and triggers, days free, setbacks and the cravings you resisted, compared with last week. **Log craving** saves a craving's strength and trigger. If yesterday has no answer yet, the habit asks **How was yesterday?** The replacement ideas fit the bad habit and your feelings (fixed lists, no AI service). Two ready-made programs: **Quit smoking** (cigarettes not smoked, money saved, health) and **Social media detox** (hours won back).
- **Emergency** (the red button in the top bar and on each give-up habit) helps you through an urge: three minutes of slow breathing with your goals, your replacement, your progress and a distraction. "I slipped" shows your goals one at a time first.
- **To-do list:** click a habit in the to-do list to mark it done; **Undo** brings it back.
- **Reduce goals** climb like the other habits: every day at or under the limit is one day towards the target. The target is the number of days the plan needs to bring the limit down to your goal, plus the first day at it. Challenges shows **today's amount** against today's limit (2/5 cups), with the goal under the name; the days are in the climb and the ring.
- **Give up means replace:** the good habit is the one you see and mark (🚶 Take a 5-minute walk); the bad habit it replaces is crossed out below it (🚬 Smoking).
- **Emojis:** every habit to give up or reduce has an emoji (🚬 📱 🍬 …), shown wherever its name is. It follows from what you type, or pick one in the form.
- **Notifications:** messages (created, marked, one step up, award earned, errors) show in the corner for a few seconds; point at one to keep it, or close it. Errors in a form stay in the form.
- **The climber** sits on every open habit: happy on **Done** (he swings his legs, waves and cheers when you point at it), sad on **Missed**. When you click, he walks to the mountain, cheerful or with his head down, and climbs. With "reduce motion" on in your system he keeps still.
- **Awards** zoom and sparkle when you earn them. Click one to see what it is for.
- **Missed** (under To-do today): the habits whose last marked day was missed, with the reason. **Overcome** opens the mind coach at the solution; a solution saved as a habit appears in To-do today. The habit leaves the list when that solution is completed, or with its next done day.
- **Completed plans** leave the daily list with their last task and go to the **record**. On that day, **Show tracked habits** still shows the plan, to untick a task. Adding a task (Edit) brings it back.
- **Hide** on each list at the sides hides it; **+ name** under the lists shows it again. **Arrange lists** (on Today) does the same for all lists at once and changes their order, by dragging or with the arrows. It is saved to the account.
- **Delete a habit** on the Habits page or on the habit's own page. It asks first; the habit is gone for good with its days, reflections and awards. **Archive** stops a habit but keeps its record.
- **Goals:** when you create a habit you say why you want it (pick ideas or write your own, up to 6). The goals show on the habit, and the mind coach reminds you of them when you miss a day.
- When you mark a habit **missed**, a short **mind coach** pop-up asks what the main reason was, what triggered it, and what you'll try next time, with ideas for each reason. If the same reason keeps coming up, it points that out. The steps are optional, the day stays missed either way, and reflections can be edited and are private. The coach uses fixed rules built into the app. It is not an AI service and sends nothing outside the app. The solution you choose is added as a **new habit**: to do once, or as many times as you pick (or not at all, if you untick it).
- The mind coach has three buttons, **Save without a solution**, **AI suggestion** and **Pick your own solution**; the result shows under them. **AI suggestion** asks Claude (Anthropic) for ideas that fit the habit, your reason, the trigger and plans you already tried; **Pick your own solution** shows one field: pick a built-in idea from its list or write your own. The habit made from it is marked **Solution for …** and shown below the habit you missed. When you complete it, the pop-up says **Solution completed!** and suggests focusing on the main habit again. Solutions have their own tab between Habits and Give up; completed ones are listed there, not in Achievements.
  - To turn the AI on, put `ANTHROPIC_API_KEY` in `.env` (create a key at https://platform.claude.com/; usage is billed to that account) and restart the server. Without a key the built-in ideas are used.
  - Only pressing the button sends anything: the habit's name and goals (and what you give up), the reason, the trigger, how often it happened and up to 5 earlier plans. Not your e-mail address or other habits. At most 20 requests an hour per person.
- Give a habit optional **steps** (up to 10), such as "Put on running clothes → Warm up → Run". Add them yourself or use **Suggest steps**, which uses built-in rules based on the habit's name. On the Today screen, tick the steps off: ticking the last one marks the habit **Done**.
- Four **categories**, shown as tabs on the Today screen with a count each: **Habits**, **Give up** (replace a bad habit: goals, triggers and a replacement habit, tracked as "Stayed free" or "Slipped" with days-free milestones), **Reduce** (a daily limit that drops step by step, with a −/+ counter and the last 7 days) and **Plans** (a goal with dated tasks to tick off). Each tab has its own **+ New** button and **ideas to start from**; on **All**, the button asks which kind to add.
- **Your climbs** (left column, on every page):
  - **Challenges** list at the top: every habit that climbs (plans don't), with its progress (`12/30` days, or the level) and a trophy if it was achieved before. Click one to see its climb.
  - **Your climb**: the climber from the move logo on a snow-topped mountain (it always keeps the same colours). He stands at the habit's **progress score**, the same as the target bar: each **done** day is **one step up**, each **miss one step down**, never below the foot. With **target days**, the whole climb is the target, split into **levels of up to 10 steps** (30 days = 3 levels; 14 days = 10 + 4), and the top of the last level (with the star flag) is the target reached. When he reaches it, the habit is **achieved**: he stands on the summit (with a fanfare) and a pop-up offers **Add a new habit**, **Take another round** or **Set a bigger target**. The habit then leaves the challenges and the panel moves on to the next one, or invites you to add a new habit. Without a target, the climb goes on in levels of 10. Click the climber to cheer him on; hover over a ledge to see its step.
  - **Awards** in Today's right column, under the to-do list, for the chosen challenge's current round: **First spark** (first done day), **Halfway** (50% of the target), **80% there** and **Completed** (the target). Awards stay once earned; each completed round counts all four.
  - The climber **waits on each habit's Done/Missed buttons**, perks up at Done and looks worried at Missed; when you click, he hops off, **walks across the page to the mountain** and climbs (skipped if your device asks for reduced motion).
  - **Progress** ring under the climb: every challenge with target days as its own circle in one big ring (up to 5), with the overall percentage in the middle.
  - **Sounds:** a bright chime for Done, soft footsteps while he walks, a fanfare when he reaches a peak, and a football kick-off whistle with a cheering crowd when the mind coach opens; made in the browser (no audio files). **Sound on/off** is at the top of the climb card.
- **Achievements** (under the calendar on Today): a habit that reaches its target days moves here. It leaves the challenges, the daily list and the calendar, and can't be recorded (only the day that reached the goal can be undone). **Take another round** puts it back from step 0 as Round 2, 3, …; each round starts **one level higher** than the last one ended. **Set a bigger target** goes on with the same round instead: the new target must be bigger, and the days done still count (2 done, new target 10: 8 to go). The history is kept. Each recorded day belongs to the round it was recorded in, so a new round starts at 0 and counts every day you record from then on, including earlier dates; days counted in a finished round can't be changed or counted again.
- **Unique names:** two active habits can't share a name (capitals and extra spaces are ignored). Achieved habits keep their name; archived ones free it.
- **Appearance** (top bar): pick a theme (**Fresh growth**, **Move classic** or **Sunrise energy**), **light**, **dark** or **same as my device**, and your own colours for the main colour, done, missed and wins. Changes show straight away and **Save** keeps them on your account. Text stays readable whatever you pick: a too-light colour is darkened where it's used for text.
- **Score:** every done day adds 1 and every missed day takes **1** off (never below 0). Points count in the order you mark the days, so a miss filled in for an earlier day also takes 1 off. The colour shows how it is going: **red** (critical), **orange** (needs attention), **yellow** (warning), **lime** (improving), **light green** (good), **dark green** (excellent). Every done day moves it one shade towards green, every miss one shade towards red (a miss at 0 is always red). A hint explains the points while you create your first habit. Challenges, **Your climb** and the rings in **Progress** all use it. Target progress uses the score.
- A new habit starts with **30 target days**. Change the number, or choose **Every day, no end date** to keep the habit going.
- Progress towards a habit's target days is shown as a **bar** under the habit (for example 34/66 days).
- Once you mark a habit **Done** or **Missed**, it leaves the Today list so only what's left to do remains. **Show tracked habits** brings marked habits back to change, undo or edit a reflection.
- Add a habit straight from the Today screen with the **New habit** button, which opens a pop-up form, or from the Habits page.
- **Progress** (in the top menu): your progress for a period, the calendar, your achievements and the **record** of every day you marked, newest first.
- **Reset calendar** (under the calendar) empties all months; it starts again with the next day you record. Nothing is deleted: scores, achievements and the record stay, and **Undo reset** brings the days back.
- On the Today screen, a right-hand column shows a **to-do list** for the selected day (what's left, plus what you've marked, with Undo) and a **calendar overview** of the month. Days use the score colours: dark green when all was done, red when all was missed, and a shade in between for a mixed day. Click a day to open it.
- See **progress** for a date range: done and missed counts, the completion rate, and a per-habit breakdown.

## Brand palette ("Fresh growth")

Each colour has one job, so people learn what it means at a glance.

| Color       | Hex       | Use                                                 |
| ----------- | --------- | --------------------------------------------------- |
| Forest      | `#0E3B3A` | Headings, text and the top bar                      |
| Teal        | `#0F766E` | Main buttons, links and selected states             |
| Bright teal | `#14B8A6` | Decoration only: the end of progress gradients      |
| Lime        | `#B5E550` | Done: done buttons and progress bars                |
| Sage        | `#5E7C76` | Missed and over the limit: calm, never alarming red |
| Sun         | `#FFD23F` | Wins only: targets reached and milestone goals      |
| Mist        | `#EFFAF6` | Page background and light fills                     |
| White       | `#FFFFFF` | Cards and content surfaces                          |

Lime and sun always carry forest text; teal and sage carry white text. Progress bars and the big ring use a lime → teal gradient. The palette is defined as CSS custom properties in `src/frontend/src/styles/global.css`.

## Technology

| Layer    | Choice                                                                                        |
| -------- | --------------------------------------------------------------------------------------------- |
| Frontend | React 19, React Router 7, Vite 8, Lexend (self-hosted via Fontsource)                         |
| Backend  | Node.js (20+), Express 5, `pg`, `helmet`, `express-rate-limit`                                |
| Database | PostgreSQL 13+ (uses the built-in `gen_random_uuid()`)                                        |
| Tests    | Vitest (unit, API integration with Supertest, React Testing Library), Playwright (end-to-end) |
| Quality  | ESLint 10, Prettier 3                                                                         |

Exact versions are in each `package.json`.

## Repository structure

The repository is an npm workspaces monorepo with three packages:

```text
move/
├── package.json             root scripts and workspaces
├── .env.example             documented configuration keys
├── database/migrations/     SQL migrations, applied in filename order
├── docs/                    API reference and security review
├── src/
│   ├── shared/   (@move/shared)    validation, schedule and date rules used by both sides
│   ├── backend/  (@move/backend)   Express API: routes → services → repositories
│   │   └── test/                   API integration tests against real PostgreSQL
│   └── frontend/ (@move/frontend)  React app: pages, components, API client
│       └── src/test/               component tests
└── tests/e2e/               Playwright end-to-end journey
```

## Getting started

### Prerequisites

- Node.js 20.19 or newer (current LTS recommended) and npm
- PostgreSQL 13 or newer, running locally or reachable over the network
- Git

### 1. Install dependencies

```bash
npm install
```

### 2. Create the databases

Create one database for the app and a **separate, disposable** one for tests. The tests drop and recreate its schema on every run.

```bash
createdb habit_tracker
createdb habit_tracker_test
```

On Windows you can use pgAdmin or `psql -U postgres -c "CREATE DATABASE habit_tracker;"`.

### 3. Configure the environment

```bash
cp .env.example .env      # Windows: copy .env.example .env
```

Edit `.env` and set `DATABASE_URL` and `TEST_DATABASE_URL` with your PostgreSQL user and password. `.env` is git-ignored. Never commit it.

### 4. Run the migrations

```bash
npm run db:migrate
```

### 5. (Optional) Create the demo account for testing

```bash
npm run db:seed
```

This creates **one** test account, `demo@move.test`, with about five weeks of sample data: four habits (one with steps), two habits to give up (one with the Quit smoking program), a reduce goal and a plan with tasks. It includes done and missed days with mind-coach reflections, so the climbs, rings, calendar and progress pages all have something to show.

- **Password:** set `DEMO_PASSWORD` in `.env` to choose it. If it isn't set, a random password is generated and shown once in the terminal.
- **Reset:** running it again rebuilds the demo account from scratch (and sets the password again). It only ever touches the demo account; other accounts are never read or changed.
- It refuses to run with `NODE_ENV=production`.

#### Five more test accounts

```bash
npm run db:seed:test
```

| Account           | Situation                                                                 |
| ----------------- | ------------------------------------------------------------------------- |
| `test1@move.test` | New user: nothing yet (first-habit hint, empty pages)                     |
| `test2@move.test` | Doing great: green scores, one Done away from finishing a habit           |
| `test3@move.test` | Having a hard time: red and orange scores, reflections, an open solution  |
| `test4@move.test` | Bad habits: five to give up and five to reduce, each in its own situation |
| `test5@move.test` | Experienced user: achievements, a second round, a plan, dark mode         |

They all have the same password (`DEMO_PASSWORD`, or a generated one shown in the terminal). Running the command again resets only these five accounts. To reset just one, name it: `npm run db:seed:test -- test4`.

### 6. Start the app in development

```bash
npm run dev
```

This runs the API on <http://localhost:3000> and the React dev server on <http://localhost:5173>. Open the second one. The dev server proxies `/api` to the API, so the session cookie works on one origin.

### Production-style run

```bash
npm run build                       # builds src/frontend/dist
# in .env: NODE_ENV=production and SERVE_FRONTEND=true
npm start                           # Express serves the API and the built app on PORT
```

Serve over HTTPS in production. With `NODE_ENV=production` the session cookie is marked `Secure`. Behind a reverse proxy, also set `TRUST_PROXY=true`.

## Scripts

| Command                           | What it does                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | API (auto-restarts on change) and the Vite dev server                                               |
| `npm run build`                   | Production build of the frontend                                                                    |
| `npm start`                       | Starts the API (and the built frontend if `SERVE_FRONTEND=true`)                                    |
| `npm run db:migrate`              | Applies pending SQL migrations to `DATABASE_URL`                                                    |
| `npm run db:seed`                 | Creates or resets the demo account `demo@move.test` with sample data (not in production)            |
| `npm run db:seed:test`            | Creates or resets the five test accounts `test1@move.test` to `test5@move.test` (not in production) |
| `npm test`                        | Unit, API integration and component tests. The backend tests need `TEST_DATABASE_URL`.              |
| `npm run test:e2e`                | Playwright end-to-end tests (see below)                                                             |
| `npm run lint`                    | ESLint                                                                                              |
| `npm run format` / `format:check` | Prettier write / check                                                                              |
| `npm run check`                   | Lint, format check, tests and build                                                                 |

### Running the tests

Both test commands read `TEST_DATABASE_URL` from your `.env`. A variable set in your shell takes priority.

```bash
npm test
npx playwright install chromium   # once, for the end-to-end tests
npm run test:e2e
```

To run the end-to-end tests against a different database, set `E2E_DATABASE_URL`. The Playwright config builds the app, migrates that database and starts the server on port 3100. If you'd rather use a Chrome you already have, set `PLAYWRIGHT_CHROMIUM_PATH` to its executable.

## Key product decisions (from PRD §10)

- **Authentication:** email and password, with an `HttpOnly` cookie session stored in PostgreSQL.
- **Schedules:** daily, specific weekdays, or N times per week. Weekday habits can only be tracked on their scheduled days. Times-per-week habits can be tracked on any day and show "x of N this week" (Monday to Sunday).
- **Dates:** tracking uses the user's local calendar date, sent by the browser as `YYYY-MM-DD`. Future dates are rejected. The server allows up to UTC today + 1 day, which covers every time zone. Past dates can be filled in.

## Documentation

- [`PRD.md`](./PRD.md): product scope, users, requirements and acceptance criteria.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md): system design and technical boundaries.
- [`docs/API.md`](./docs/API.md): REST API reference.
- [`docs/SECURITY_REVIEW.md`](./docs/SECURITY_REVIEW.md): security controls and known limitations.
- [`AGENTS.md`](./AGENTS.md): instructions for AI coding agents.
- [`TASKS.md`](./TASKS.md): MVP implementation backlog and status.

## Development principles

1. Keep the MVP small and deliver a working end-to-end flow.
2. Read the existing code and documentation before making changes.
3. Validate input on the server; never rely only on frontend validation.
4. Never commit secrets, credentials, or real `.env` files.
5. Add or update tests for behavior changes.
6. Prefer accessible, understandable interfaces and maintainable code.
7. Do not add AI features until the core MVP is stable, unless the product scope is explicitly changed.

## Security and privacy

Habit reflections may contain personal information. move stores only what it needs and restricts each user's data to their own account. It makes no third-party requests and sends no data to AI providers. See [`docs/SECURITY_REVIEW.md`](./docs/SECURITY_REVIEW.md).
