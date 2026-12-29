# MVP Development Tasks

This backlog turns the MVP requirements into a practical implementation sequence. Complete tasks in order where dependencies apply. Update statuses as work progresses.

**Status legend:** `[ ]` Not started · `[x]` Completed

## Phase 0 — Repository foundation

- [x] **T-001: Initialize the project**
  - Create the frontend and backend project structure.
  - Configure npm scripts for development, testing, and build as appropriate.
  - Add `.gitignore` and `.env.example`.
  - **Done when:** a new developer can install dependencies and understand how to start the project.

- [x] **T-002: Establish code quality checks**
  - Add a formatter/linter and basic test runner.
  - Add scripts to run checks.
  - **Done when:** checks can be run consistently from documented commands.

## Phase 1 — Backend and persistence

- [x] **T-003: Set up PostgreSQL and migrations**
  - Create initial migrations for users, habits, and habit entries.
  - Add foreign keys, required fields, and unique `(habit_id, entry_date)` constraint.
  - **Done when:** the schema can be created from migrations on a clean database.

- [x] **T-004: Implement authentication**
  - Add registration, login, and logout/session handling.
  - Hash passwords securely.
  - **Done when:** authenticated identity is available to protected API routes and invalid credentials are rejected.

- [x] **T-005: Implement habit management API**
  - Add list, create, get, update, and archive operations.
  - Validate input and enforce ownership.
  - **Done when:** a user can manage only their own habits and API tests cover success and failure cases.

- [x] **T-006: Implement daily tracking and reflection API**
  - Add create/update behavior for a habit entry by date.
  - Support `completed` and `missed` statuses.
  - Store optional failure reason and recovery strategy.
  - **Done when:** repeated submissions update the same daily record and duplicate records cannot be created.

- [x] **T-007: Implement dashboard summary API**
  - Calculate completed and missed counts for a requested date range.
  - Restrict results to the authenticated user.
  - **Done when:** summary values match the underlying entries in automated tests.

## Phase 2 — Frontend MVP

- [x] **T-008: Build authentication screens**
  - Create registration and login forms with validation and useful errors.
  - **Done when:** users can authenticate through the UI.

- [x] **T-009: Build habit management screens**
  - Show the user's habits.
  - Add create and edit forms and an archive action.
  - **Done when:** users can manage habits without calling the API manually.

- [x] **T-010: Build daily tracking flow**
  - Allow users to select a date and mark a scheduled habit completed or missed.
  - **Done when:** the UI reflects the saved status and prevents confusing duplicate actions.

- [x] **T-011: Build failure reflection flow**
  - Provide optional reason and recovery strategy fields for missed habits.
  - **Done when:** reflection data is saved, editable, and private to its owner.

- [x] **T-012: Build progress dashboard**
  - Display completion and missed counts for a selected period.
  - Include loading, error, and empty states.
  - **Done when:** displayed values match the dashboard API.

## Phase 3 — Quality and release readiness

- [x] **T-013: Add end-to-end tests**
  - Cover registration/login, habit creation, daily tracking, reflection, and dashboard.
  - **Done when:** the critical MVP journey passes in the test environment.

- [x] **T-014: Review security and privacy**
  - Test authentication, ownership checks, validation, and secret handling.
  - Review logs and data exposure.
  - **Done when:** identified high-priority issues are resolved or documented.

- [x] **T-015: Document setup and deployment**
  - Complete README setup instructions and environment variable documentation.
  - Document database migration and deployment steps.
  - **Done when:** another developer can set up the project using the documentation.

## MVP release checklist

- [x] A user can create and manage a habit.
- [x] A user can record a completed or missed habit for a date.
- [x] A user can optionally add a failure reason and recovery strategy.
- [x] A user can view accurate progress statistics.
- [x] Users cannot access one another's private data.
- [x] Automated tests cover the critical flows.
- [ ] Setup instructions are verified on a developer machine (verified in a Linux environment with PostgreSQL 16; still to be confirmed on Windows).

## Implementation notes

- Monorepo with npm workspaces: `src/shared`, `src/backend`, `src/frontend` (see ARCHITECTURE.md §3).
- Decisions for PRD §10 open questions: email/password with cookie sessions; daily, weekday and times-per-week schedules; the user's local calendar date (see README "Key product decisions").
- Extra API routes beyond the original proposal: `GET /tracking/:date`, `DELETE /habits/:id/entries/:date`, `GET /auth/me`.
- Security review results and follow-ups are in `docs/SECURITY_REVIEW.md`.
- Post-MVP addition (Dec 2026): a right-hand column on the Today screen with a to-do list and a month calendar overview, modelled on the reference app in `E:\claude-projects\habit-tracker`. Backed by the new `GET /calendar/:month` endpoint.
- Post-MVP addition (Dec 2026): a **New habit** button on the Today screen that opens the habit form in an accessible pop-up (focus trap, Escape to close), modelled on the reference app.
- Post-MVP change (Dec 2026): the optional target end date is replaced by an optional **target days** counter (`habits.target_days`, migration 002), with progress shown as completed/target days. The old `target_end_date` column is kept unused; dropping it needs explicit approval.
- Post-MVP addition (Dec 2026): a **mind coach** after a miss, modelled on the reference app's coach (reason → trigger → plan, with next-time ideas and a recurring-reason hint). It replaces the inline reflection form and adds `habit_entries.failure_category` (migration 003). The rules are built in (`src/shared/src/missCoach.js`); no AI service is used.
- Post-MVP addition (Dec 2026): habit **steps**: an editor in the habit form with Suggest steps, a daily checklist on Today that marks the habit done once every step is ticked, and the new `habit_steps` and `step_checks` tables (migration 004). A Progress card in the Today screen's right column combines every habit into one big gradient ring, while habit rows keep a progress bar. Habits marked done or missed leave the Today list, and a "Show tracked habits" toggle brings them back.
- Post-MVP addition (Dec 2026): **categories** (Habits, Try something new, Give up, Reduce, Plans) as tabs on the Today screen, modelled on the reference app, with ideas to start from, `habits.kind`/`details`, and the new `reduce_logs` and `plan_items` tables (migration 005).
- Post-MVP change (Dec 2026): **score**: each missed day takes 0.5 off the progress score (`score = max(0, done − 0.5 × missed)`), used for target progress.
- Post-MVP addition (Dec 2026): **Appearance** page with three themes, light/dark/device mode and custom colours, saved per account (`users.theme`, migration 006). Colours are worked out in `src/shared/src/theme.js`, which keeps text at 4.5:1 contrast or better.
- Post-MVP addition (Dec 2026): **Your climbs**: one climb per habit on the left of every page, drawn as the move logo's climber on a rock mountain with a trail of ledges to a star flag (`ClimbScene.jsx`, image `src/frontend/src/assets/climber.png` cut from the logo); he waits on the Done/Missed buttons and walks to the mountain when clicked (`Walker.jsx`); one step up per done entry and one step down per miss (`GET /climb`, `src/shared/src/climb.js`).
- Post-MVP addition (Dec 2026): **demo account** for testing: `npm run db:seed` creates or resets `demo@move.test` with five weeks of sample data in every category (`src/backend/src/db/seed.js`). Password from `DEMO_PASSWORD`, otherwise generated; only the demo account is touched; refuses to run in production.
- Post-MVP addition (Dec 2026): **sound effects** (`src/frontend/src/sound/sounds.js`, Web Audio, no files): Done chime, footsteps during the walk, fanfare at the top; on/off switch saved per device.
- Post-MVP change (Dec 2026): climbs follow the **progress score** and the **target days** (levels of up to 10 steps up to the target); top message; **Awards** (first spark, 50%, 80%, completed) under the climb; **Habits** list above it; **Achievements** under the calendar, and achieved habits leave the progress ring (`src/shared/src/climb.js`).
- Post-MVP change (Dec 2026): completing a habit's target **resets its climb** (rounds) and shows a "Ready for a new challenge?" pop-up; the left list is titled **Challenges**.
- Post-MVP change (Dec 2026): a habit that reaches its target is **achieved** (`habits.completions`, `habits.achieved`, migrations 007–009, with each entry's `round`): it leaves the challenges and the daily list and can't be recorded until **Take another round** (`POST /habits/:id/rounds`) or a new target. Active habits can't share a **name**.
- Post-MVP change (Dec 2026): **bigger target** goes on from the days done, each round starts **one level higher**, **Awards** replace the Progress ring on Today, and completing a habit clears its days from the **calendar** (history kept).
- Post-MVP change (Dec 2026): the **mind coach** opens with a kick-off whistle and adds the chosen solution as a new habit (once by default); the **Progress ring** is back, under the climb.
- Post-MVP change (Dec 2026): clicking a **to-do** marks it done; **reduce goals** count good days towards a target worked out from their plan (`reduceTargetDays`).
- Post-MVP change (Dec 2026): **give up** follows the reference app: cravings (migration 010), Emergency, yesterday's question, fitting replacement ideas and programs (`src/shared/src/giveup.js`); **Try something new** removed (existing data kept); Challenges shows a reduce goal's amount today.
- Post-MVP change (Dec 2026), requested by the product owner: **AI ideas** in the mind coach (`ideaService.js`, sent only on a button press, with a notice; off without `ANTHROPIC_API_KEY`), and habits made there are **solutions** below the habit they are for (migration 011).
- Post-MVP change (Dec 2026): **Solutions** tab on Today; completing a solution points back to the main habit and isn't an achievement.
- Post-MVP change (Dec 2026): habits have **goals** (`details.goals`), shown on the habit and by the mind coach after a miss.
- Post-MVP change (Dec 2026): a missed day now takes **1** (was 0.5) off the score, counted day by day and never below 0; after a miss the score is red in Challenges.
- Post-MVP change (Dec 2026): **Progress** page with progress, calendar, achievements and the full record; **Reset calendar** with undo (migration 012).
- Post-MVP change (Dec 2026): the score, climb and rings go from red to green, one shade per done or missed day (`heat`).
- Fix (Dec 2026): a miss on an earlier day didn't lower the score; days now count in the order they are marked (migration 013). Six score colours with their meaning, and a hint about +1/−1 for the first habit.
- Post-MVP change (Dec 2026): new habits start with 30 target days, or **Every day, no end date**.
- Post-MVP change (Dec 2026): emojis for habits to give up or reduce; the calendar uses the score colours.
- Post-MVP change (Dec 2026): the climber is drawn with joints and moods; messages are notifications; awards can be clicked and celebrate when earned.
- Dec 2026: five test accounts in different situations (`npm run db:seed:test`).
- Post-MVP change (Dec 2026): habits can be **deleted** for good, after a confirmation (`DELETE /habits/:habitId`).
- Post-MVP change (Dec 2026): Give up shows the good habit first, with the bad habit it replaces crossed out.
- Post-MVP change (Dec 2026): **Missed** list under To-do today with the reason and a way to overcome it (`GET /missed`).
- Post-MVP change (Dec 2026): a completed plan leaves Today and goes to the record.
- Post-MVP change (Dec 2026): the side lists can be shown, hidden and sorted (migration 014, `/settings/layout`).

## Explicitly deferred

- AI-generated recommendations.
- Friend sharing and social features.
- Penalties, rewards, and gamification.
- Notifications and wearable integrations.
- Advanced analytics.
