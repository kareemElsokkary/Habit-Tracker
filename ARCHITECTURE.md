# Architecture

## 1. Purpose

This document describes the technical architecture of the move MVP as implemented. Sections note where the implementation refined the original proposal.

## 2. High-level architecture

```text
                 Browser
                    |
                    v
          React Frontend (UI)
                    |
              HTTPS / JSON
                    |
                    v
        Node.js + Express API
          |       |        |
          v       v        v
      Auth     Services  Validation
                    |
                    v
             Data Access Layer
                    |
                    v
              PostgreSQL
```

The frontend handles presentation and user interaction. The backend owns business rules, authentication, authorization, validation, and database access.

## 3. Repository layout

The repository is an npm workspaces monorepo. Shared rules live in their own package so the API and the UI validate input identically.

```text
move/
├── package.json                 workspaces + root scripts
├── eslint.config.js, .prettierrc.json, playwright.config.js
├── database/migrations/         forward-only SQL migrations
├── docs/                        API.md, SECURITY_REVIEW.md
├── src/
│   ├── shared/                  @move/shared
│   │   ├── src/dates.js         calendar-date arithmetic (UTC, date-only)
│   │   ├── src/schedule.js      schedule validation + "is scheduled on"
│   │   ├── src/validation.js    habit/entry/auth/range validators, trackability rules
│   │   ├── src/missCoach.js     mind-coach reasons, triggers, next-time ideas, pattern hint
│   │   ├── src/stepSuggestions.js  keyword rules for "Suggest steps"
│   │   └── test/
│   ├── backend/                 @move/backend
│   │   ├── src/app.js           Express app factory (dependency-injected db + clock)
│   │   ├── src/server.js        process entry point
│   │   ├── src/config/          environment loading
│   │   ├── src/db/              pg pool, migration runner
│   │   ├── src/middleware/      session loading, auth guard, JSON guard, errors
│   │   ├── src/routes/          HTTP layer (thin)
│   │   ├── src/services/        business rules
│   │   ├── src/repositories/    parameterized SQL
│   │   ├── src/lib/             crypto (scrypt, tokens), HttpError
│   │   └── test/                API integration tests (real PostgreSQL)
│   └── frontend/                @move/frontend
│       ├── src/api/             fetch client
│       ├── src/auth/            session context
│       ├── src/components/      layout, forms, steps editor/checklist, progress ring, week strip, to-do list, calendar, modal, mind coach
│       ├── src/pages/           Today, Habits, Habit detail/editor, Progress, auth
│       ├── src/styles/          global.css with brand custom properties
│       └── src/test/            component tests
└── tests/e2e/                   Playwright journeys
```

Controllers were folded into thin route handlers. There are no seed files: a fresh account is the intended starting state.

## 4. Main components and responsibilities

### React frontend

- Render registration/login, habit list, habit editor, daily tracking, reflection, and dashboard screens.
- Perform basic client-side validation for usability.
- Call backend APIs through a small API/service layer.
- Display loading, empty, success, and error states.
- Define the brand palette as shared CSS custom properties when frontend styles are added.
- Never make authorization decisions solely in the browser.

### Express backend

- Expose versioned JSON API endpoints (`/api/v1`).
- In production, optionally serve the built React app (`SERVE_FRONTEND=true`) so the UI and API share one origin.
- Validate request parameters and bodies.
- Authenticate requests and authorize access to user-owned resources.
- Apply business rules, including one entry per habit per date.
- Return consistent HTTP status codes and error responses.

### PostgreSQL

- Persist users, habits, and dated habit entries.
- Enforce relationships and uniqueness constraints.
- Use migrations to manage schema changes.
- Store timestamps consistently and define the user's time zone/date behavior explicitly.

## 5. Data model

### users

| Column        | Type (proposed) | Notes                                                                 |
| ------------- | --------------- | --------------------------------------------------------------------- |
| id            | UUID            | Primary key                                                           |
| email         | VARCHAR         | Unique, required                                                      |
| password_hash | VARCHAR         | Store a secure hash, never a plain password                           |
| theme         | JSONB           | Appearance `{ preset, mode, colors }`, NULL = default (migration 006) |
| created_at    | TIMESTAMPTZ     | Creation time                                                         |

### sessions

| Column     | Type        | Notes                                                             |
| ---------- | ----------- | ----------------------------------------------------------------- |
| token_hash | CHAR(64)    | Primary key, SHA-256 of the cookie token (raw token never stored) |
| user_id    | UUID        | Foreign key to users, cascade delete                              |
| expires_at | TIMESTAMPTZ | Session expiry (default 14 days)                                  |
| created_at | TIMESTAMPTZ | Creation time                                                     |

### habits

| Column          | Type (proposed)                    | Notes                                                                                   |
| --------------- | ---------------------------------- | --------------------------------------------------------------------------------------- |
| id              | UUID                               | Primary key                                                                             |
| user_id         | UUID                               | Foreign key to users                                                                    |
| name            | VARCHAR                            | Required                                                                                |
| description     | TEXT                               | Optional                                                                                |
| schedule        | JSONB or normalized schedule table | Choose based on schedule complexity                                                     |
| target_days     | INTEGER                            | Optional goal: completed days to reach (1–1000). NULL = ongoing. Added in migration 002 |
| target_end_date | DATE                               | Deprecated (migration 002): kept so no data is lost, no longer read or written          |
| kind            | VARCHAR(10)                        | habit, new, giveup, reduce or plan. Fixed after creation (migration 005)                |
| details         | JSONB                              | Category-specific settings, validated in `src/shared/src/validation.js` (migration 005) |
| is_archived     | BOOLEAN                            | Defaults to false                                                                       |
| created_at      | TIMESTAMPTZ                        | Creation time                                                                           |
| updated_at      | TIMESTAMPTZ                        | Last update                                                                             |

### habit_entries

| Column            | Type (proposed) | Notes                                                                              |
| ----------------- | --------------- | ---------------------------------------------------------------------------------- |
| id                | UUID            | Primary key                                                                        |
| habit_id          | UUID            | Foreign key to habits                                                              |
| entry_date        | DATE            | Date in the user's chosen time zone                                                |
| status            | VARCHAR         | `completed` or `missed`                                                            |
| failure_category  | VARCHAR(20)     | Optional main reason picked in the mind coach (CHECK list). Added in migration 003 |
| failure_reason    | VARCHAR(1000)   | Optional: what triggered the miss                                                  |
| recovery_strategy | VARCHAR(1000)   | Optional: plan for next time                                                       |
| created_at        | TIMESTAMPTZ     | Creation time                                                                      |
| updated_at        | TIMESTAMPTZ     | Last update                                                                        |

A unique constraint on `(habit_id, entry_date)` prevents duplicate daily records; writes use `INSERT … ON CONFLICT DO UPDATE`. Ownership is verified through the habit's `user_id` for every entry operation, in SQL.

### habit_steps and step_checks (migration 004)

| Column                 | Type         | Notes                                                         |
| ---------------------- | ------------ | ------------------------------------------------------------- |
| habit_steps.id         | UUID         | Primary key                                                   |
| habit_steps.habit_id   | UUID         | Foreign key to habits, cascade delete                         |
| habit_steps.position   | SMALLINT     | Order within the habit                                        |
| habit_steps.title      | VARCHAR(100) | Step description                                              |
| step_checks.step_id    | UUID         | Foreign key to habit_steps, cascade delete                    |
| step_checks.check_date | DATE         | Day the step was ticked; primary key is (step_id, check_date) |

### reduce_logs and plan_items (migration 005)

| Column               | Type         | Notes                                                     |
| -------------------- | ------------ | --------------------------------------------------------- |
| reduce_logs.habit_id | UUID         | Foreign key to habits, cascade delete                     |
| reduce_logs.log_date | DATE         | Primary key is (habit_id, log_date)                       |
| reduce_logs.amount   | NUMERIC(9,1) | Amount logged that day; also sets that day's entry status |
| plan_items.id        | UUID         | Primary key                                               |
| plan_items.habit_id  | UUID         | Foreign key to habits, cascade delete                     |
| plan_items.position  | SMALLINT     | Order within the plan                                     |
| plan_items.title     | VARCHAR(120) | Task                                                      |
| plan_items.due_date  | DATE         | Optional                                                  |
| plan_items.done_on   | DATE         | Day the task was ticked, or NULL                          |

**Score** is computed in SQL from `habit_entries` (`completed_days`, `missed_days`) and counted in the current round in the order the days were marked (`marked_at`): +1 done, −1 missed, never below 0.

### Date and time-zone behaviour

Tracking dates are plain calendar dates in the user's local calendar; the browser decides "today". The server cannot know the user's time zone, so it accepts dates up to UTC today + 1 day (covering UTC+14) and rejects later dates as future. `DATE` columns are returned as strings (pg type parser) to avoid time-zone shifts.

## 6. API

All routes are prefixed with `/api/v1`. Full request/response details are in [`docs/API.md`](./docs/API.md).

| Method     | Endpoint                                      | Purpose                                                                 |
| ---------- | --------------------------------------------- | ----------------------------------------------------------------------- |
| POST       | `/auth/register`                              | Register an account and start a session                                 |
| POST       | `/auth/login`                                 | Authenticate                                                            |
| POST       | `/auth/logout`                                | End a session                                                           |
| GET        | `/auth/me`                                    | Current user (session check)                                            |
| GET        | `/habits`                                     | List current user's habits (`?includeArchived=true`)                    |
| POST       | `/habits`                                     | Create a habit                                                          |
| GET        | `/habits/:habitId`                            | Get one owned habit                                                     |
| PATCH      | `/habits/:habitId`                            | Update an owned habit                                                   |
| POST       | `/habits/:habitId/archive`                    | Archive a habit                                                         |
| PUT        | `/habits/:habitId/entries/:date`              | Create or update a dated entry (with optional reflection)               |
| DELETE     | `/habits/:habitId`                            | Delete a habit and everything recorded for it                           |
| DELETE     | `/habits/:habitId/entries/:date`              | Clear a dated entry                                                     |
| GET        | `/habits/:habitId/entries`                    | List entries for a habit (`?from&to`)                                   |
| PUT/DELETE | `/habits/:habitId/steps/:stepId/checks/:date` | Tick / untick a step for a day                                          |
| GET        | `/tracking/:date`                             | Active habits with trackability, entry and weekly progress for one date |
| GET        | `/dashboard/summary`                          | Completed/missed counts for `?from&to`                                  |
| GET        | `/calendar/:month`                            | Per-day completed/missed counts for a month (Today screen calendar)     |
| GET        | `/health`                                     | Liveness check                                                          |

`/tracking/:date` and the `DELETE` entry route were added beyond the original proposal: the first avoids N+1 requests on the Today screen, the second lets users undo a mistaken mark.

## 7. Security and privacy

- Hash passwords with scrypt (Node built-in) and rate-limit register/login.
- Sessions: random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production); only its SHA-256 hash is stored. Writes must be `application/json` (CSRF defence). See [`docs/SECURITY_REVIEW.md`](./docs/SECURITY_REVIEW.md).
- Require authentication for private application routes.
- Check resource ownership on every read and write.
- Use parameterized SQL or a reputable data access library.
- Validate input on the server.
- Keep secrets in environment variables and out of version control.
- Use HTTPS in deployed environments.
- Avoid logging passwords, tokens, or sensitive reflection content.

## 8. Testing strategy

- **Unit tests** (`src/shared/test`): business rules, schedule/date helpers, validation.
- **Integration tests** (`src/backend/test`): API routes against a real PostgreSQL database rebuilt from migrations on each run.
- **Component tests** (`src/frontend/src/test`): screens with a mocked API, including validation, empty and error states.
- **End-to-end tests** (`tests/e2e`): core user journey in a real browser against the full stack.
- **Security-focused tests:** Check unauthenticated access, cross-user access, invalid input, and duplicate daily entries.

## 9. Configuration

Use environment variables for environment-specific settings. Maintain `.env.example` with placeholder values only. Do not commit `.env`.

Keys: `NODE_ENV`, `PORT`, `DATABASE_URL`, `TEST_DATABASE_URL`, `SESSION_TTL_DAYS`, `COOKIE_SECURE`, `AUTH_RATE_LIMIT`, `TRUST_PROXY`, `SERVE_FRONTEND` (all documented in `.env.example`). No session secret is needed because sessions are random tokens looked up in the database.

## 10. Future extension: AI recommendations

AI was not part of the MVP. The first AI feature (ideas in the mind coach) lives in `src/backend/src/services/ideaService.js`. Any AI module must:

- Be opt-in and clearly explain what data is shared.
- Send only the minimum necessary information.
- Avoid exposing credentials or other users' data.
- Treat AI output as suggestions, not authoritative instructions.
- Handle provider errors, latency, rate limits, and cost controls.
