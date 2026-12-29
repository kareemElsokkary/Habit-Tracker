# move API reference (v1)

Base path: `/api/v1`. All requests and responses use JSON.

## Conventions

- **Authentication:** a session cookie (`move_session`, `HttpOnly`, `SameSite=Lax`, `Secure` in production) is set by register/login and required by every endpoint except `/health`, `/auth/register` and `/auth/login`.
- **Writes** (`POST`, `PUT`, `PATCH`, `DELETE`) must send `Content-Type: application/json`, even with no body; otherwise `415`. This is a CSRF defence.
- **Dates** are calendar dates in the user's local calendar, formatted `YYYY-MM-DD`.
- **Ownership:** a habit that does not exist and a habit owned by someone else both return the same `404`, so other users' data is never revealed.
- **Errors** share one shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fields": { "name": "Give your habit a name." }
  }
}
```

| Status | Codes                                                                         |
| ------ | ----------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_DATE`, `FUTURE`, `NOT_SCHEDULED` |
| 401    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                                      |
| 404    | `NOT_FOUND`                                                                   |
| 409    | `EMAIL_TAKEN`, `ARCHIVED`                                                     |
| 413    | `PAYLOAD_TOO_LARGE` (body over 16 KB)                                         |
| 415    | `UNSUPPORTED_MEDIA_TYPE`                                                      |
| 429    | `TOO_MANY_REQUESTS` (register/login rate limit)                               |
| 500    | `INTERNAL_ERROR`                                                              |

## Objects

**User:** `{ id, email, createdAt }`

**Habit:**

```json
{
  "id": "uuid",
  "kind": "habit",
  "name": "Walk 20 minutes",
  "description": "Optional text or null",
  "schedule": { "type": "daily" },
  "targetDays": "66 or null (ongoing)",
  "completedDays": 8,
  "missedDays": 1,
  "score": 7.5,
  "details": {},
  "steps": [{ "id": "uuid", "title": "Warm up" }],
  "items": [],
  "isArchived": false,
  "createdAt": "ISO timestamp",
  "updatedAt": "ISO timestamp"
}
```

`schedule` is one of:

- `{ "type": "daily" }`
- `{ "type": "weekdays", "days": [1, 3, 5] }`: ISO weekdays, 1 = Monday … 7 = Sunday
- `{ "type": "times_per_week", "count": 3 }`: 1–7, can be done on any day
- `{ "type": "once" }`: set automatically for **new things to try** and **plans**

`kind` is the category, fixed when the habit is created:

| kind     | Shown as | Schedule | `details`                                                                                                    |
| -------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `habit`  | Habits   | any      | `{}`                                                                                                         |
| `giveup` | Give up  | `daily`  | `{ badHabit, goals[], triggers: { when, why?, emotions[], situations[] }, place?, program? }`                |
| `reduce` | Reduce   | `daily`  | `{ unit, start, target, step, every, from }`: the daily limit drops by `step` every `every` days from `from` |
| `plan`   | Plans    | `once`   | `{ category, startDate, endDate? }`, plus `items` (tasks: `{ id, title, dueDate, doneOn }`, up to 50)        |

Steps apply to `habit` only; `targetDays` to `habit` and `giveup` only.

**Score:** counted within the current round in the order the days were marked: a done day adds 1, a missed day takes 1 off, and it never goes below 0 (a miss at 0 changes nothing). Progress towards `targetDays` uses the score, so a habit with 8 done days and 1 miss shows 7/66 days.

**Entry:** `{ id, habitId, date, status: "completed" | "missed", failureCategory, failureReason, recoveryStrategy, createdAt, updatedAt }`.
The reflection fields are only kept when `status` is `missed`:

- `failureCategory` is the main reason picked in the mind coach: `tired`, `no_time`, `forgot`, `motivation`, `unexpected`, `unwell` or `other` (or `null`).
- `failureReason` is what triggered it, in the user's words.
- `recoveryStrategy` is the plan for next time.

## Endpoints

### Auth

| Method | Path             | Body                                         | Success                            |
| ------ | ---------------- | -------------------------------------------- | ---------------------------------- |
| POST   | `/auth/register` | `{ email, password }` (password 8–128 chars) | `201 { user }` + cookie            |
| POST   | `/auth/login`    | `{ email, password }`                        | `200 { user }` + cookie            |
| POST   | `/auth/logout`   | none                                         | `204`, session deleted server-side |
| GET    | `/auth/me`       | none                                         | `200 { user }`                     |

Emails are trimmed and lowercased. A wrong password and an unknown email return the same `401`.

### Habits

| Method | Path                             | Notes                                                                                                                                |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/habits?includeArchived=true`   | `200 { habits }`. Archived habits are hidden by default.                                                                             |
| POST   | `/habits`                        | Body: `{ name, description?, schedule, targetDays?, steps? }`. Returns `201 { habit }`.                                              |
| GET    | `/habits/:habitId`               | `200 { habit }`                                                                                                                      |
| PATCH  | `/habits/:habitId`               | Any subset of the create fields. Returns `200 { habit }`.                                                                            |
| POST   | `/habits/:habitId/archive`       | `200 { habit }`. Archived habits can't be tracked.                                                                                   |
| DELETE | `/habits/:habitId`               | Deletes the habit for good, with its entries, steps, logs, cravings and tasks. Its solutions stay as habits of their own. `204`      |
| POST   | `/habits/:habitId/rounds`        | Take an achieved habit on again. Returns `200 { habit }`, or `409 NOT_ACHIEVED` while a round is going.                              |
| PUT    | `/habits/:habitId/amounts/:date` | Reduce goals only. Body `{ amount }` (0 or more, one decimal). The day counts as done at or under that day's limit, missed above it. |
| PUT    | `/habits/:habitId/items/:itemId` | Plans only. Body `{ done: true, date }` or `{ done: false }`. Returns `200 { item }`.                                                |

Limits: name 1–100 characters, description up to 500. `targetDays` is an optional whole number from 1 to 1000: the number of completed days the user wants to reach. `null` means an ongoing habit. `completedDays`, `missedDays` and `score` are read-only (see **Score** above). `kind` is required for anything other than a plain habit (default `habit`) and can't be changed later. `steps` is an optional ordered list of up to 10 steps (`{ id?, title }`, title up to 100 characters; blank titles are ignored). On update, sending `steps` replaces the list: steps sent back with their `id` keep it, along with their ticks, and steps left out are deleted. Leaving `steps` out of a PATCH keeps them unchanged.

### Entries (daily tracking and reflection)

| Method | Path                               | Notes                                                                                                                                                                   |
| ------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/habits/:habitId/entries/:date`   | Body: `{ status, failureCategory?, failureReason?, recoveryStrategy? }`. Returns `201` when created, `200` when updated. There is at most one entry per habit and date. |
| DELETE | `/habits/:habitId/entries/:date`   | `204`, or `404` if there was no entry.                                                                                                                                  |
| GET    | `/habits/:habitId/entries?from&to` | `200 { entries }`, newest first. The range is optional.                                                                                                                 |

Date rules for `PUT`:

- The date must be valid.
- It can't be in the future. The server allows up to the current UTC date + 1 day, which covers every time zone.
- It must be a scheduled weekday for `weekdays` habits.
- The habit must not be archived (`409`).

Reflection texts are limited to 1,000 characters each.

### Steps (ticking a habit's steps for a day)

| Method | Path                                          | Notes                                                                                                                  |
| ------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/habits/:habitId/steps/:stepId/checks/:date` | Tick a step. Same date rules as entries. Returns `200 { stepId, date, checked: true }`, and ticking twice is harmless. |
| DELETE | `/habits/:habitId/steps/:stepId/checks/:date` | Untick a step. Returns `200 { …, checked: false }`.                                                                    |

A step that doesn't belong to the habit, or a habit that isn't the user's, returns `404`.

### Progress

| Method | Path                         | Notes                                                                                                                                                                                                                                       |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/tracking/:date`            | Everything the Today screen needs (see below).                                                                                                                                                                                              |
| GET    | `/dashboard/summary?from&to` | Counts for an inclusive range of at most 366 days (see below).                                                                                                                                                                              |
| GET    | `/calendar/:month`           | Done/missed counts for every day of a month, `YYYY-MM` (see below).                                                                                                                                                                         |
| GET    | `/record?status=&offset=`    | Everything recorded, newest day first, 30 at a time: `{ total, entries }`. `status` is `completed` or `missed`.                                                                                                                             |
| GET    | `/missed`                    | Up to 5 active habits (not reduce goals or plans) whose last marked day was missed and that have no solution completed since then, latest first: `{ missed: [{ habit, entry, solution }] }`. `solution` is the open solution habit or null. |
| POST   | `/calendar/reset`            | Empties the calendar: it only shows days recorded or changed from now on. Entries are kept. `204`                                                                                                                                           |
| DELETE | `/calendar/reset`            | Shows all days in the calendar again. `204`                                                                                                                                                                                                 |

`/tracking/:date` returns `{ date, weekStart, weekEnd, habits: [{ habit, entry, checkedStepIds, trackable, week }] }` for active habits. `checkedStepIds` lists the habit's steps ticked on that date.

- `trackable` is `{ ok: true }`, or `{ ok: false, reason, message }`.
- `week` is `{ completed, target }` for times-per-week habits (Monday–Sunday week), otherwise `null`.

`/dashboard/summary` returns:

```json
{
  "from": "2026-12-12",
  "to": "2026-12-18",
  "totals": { "completed": 8, "missed": 2, "tracked": 10, "completionRate": 80 },
  "habits": [
    {
      "habitId": "uuid",
      "name": "Walk",
      "isArchived": false,
      "completed": 6,
      "missed": 1,
      "completionRate": 85.7
    }
  ]
}
```

`completionRate` is the percentage of tracked entries that were completed, rounded to 0.1. It is `null` when nothing was tracked. Archived habits are included only if they have entries in the range.

### Achieved habits and names

- An achieved habit can't be recorded: entries, amounts and step checks return `409 ACHIEVED`, except on the day that reached the goal. Undoing that day reopens the round. `targetDays` can only be raised (`400` otherwise), which goes on with the same round: its days still count.
- Reduce goals have a calculated `targetDays`: the days until the limit reaches the goal, plus one. `/climb?date=` also returns their plan as `reduce`, with `reduce.today`: the amount logged on `date` (the user's today).
- `POST /habits/:habitId/ideas` asks the AI for ideas after a miss: `{ category?, trigger? }`, returns `{ ideas: [{ title, why }], note }`. `503 AI_NOT_CONFIGURED` without a key, `502 AI_UNAVAILABLE` when it fails, `429` above 20 an hour.
- `POST /habits` accepts `solutionFor`: the id of your habit this one is a solution for. Habits and climbs return `solutionFor: { id, name } | null`.
- `POST /habits/:habitId/cravings/:date` logs a craving on a give-up habit: `{ intensity: 1–5, trigger?, note? }`, returns `201 { craving }`. `/tracking/:date` adds `giveUp.cravings` `{ today, thisWeek, lastWeek, weaker }` and `giveUp.yesterday` (the date, if it has no answer yet).
- The category `new` (Try something new) was removed: it can't be created and is left out of `/tracking` and `/climb`; existing ones are still listed by `/habits`.
- `/calendar/:month` leaves out the days of completed rounds and the days recorded before the last reset (`resetAt`, or null). `/dashboard/summary` and `/habits/:habitId/entries` keep them.
- `level` goes on across rounds: each round starts one level above the last one's end.
- Each entry has a `round`: the round it was recorded in, whatever its date. Entries of finished rounds can't be changed or deleted (`409 PAST_ROUND`), except for the reflection on a missed day.
- `/tracking/:date` leaves achieved habits out, except on days they were recorded.
- Give-up and reduce habits can have `details.emoji`, one of the listed emojis; for a give-up habit it belongs to the bad habit. `/climb` and `/record` send the emoji that fits the habit's name (`emoji`), and `/climb` sends the `badHabit` it replaces.
- Plans have `completedOn`: the day the last task was done, or null. A completed plan is in `/record` (`status: completed`), and in `/tracking/:date` only on that day.
- Plain habits can have `details.goals`: up to 6 texts of 120 characters.
- Creating or renaming a habit to the name of another active habit returns `409 NAME_TAKEN` with `fields.name`.

### Climb

| Method | Path     | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/climb` | `200 { climbs: [{ habitId, name, kind, targetDays, achieved, round, completions, score, lastMissed, heat, roundDone, roundMissed, done, missed, level, levels, stepInLevel, stepsInLevel, atTop, achievedOn, awards: { firstSpark, halfway, eighty, completed } }] }`: one climb per active habit (plans excluded), oldest first. Position = the progress score (done +1, missed −1, never below 0). With target days the climb is split into levels of up to 10 steps; reaching the target makes the habit **achieved** (`achieved: true`, at the top) and adds the date to `completions`, until a new round starts at 0. `heat` is the colour of the score, 0 (red, critical) to 5 (dark green, excellent), or null before the first marked day (`levels` is null without a target). `score`, `roundDone`, `roundMissed` and `awards` are for the current round; `done` and `missed` are all-time; `achievedOn` is the latest completion. |

### Settings

| Method | Path               | Notes                                                                                                                                                                                                                                                                          |
| ------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/settings/theme`  | `200 { theme }`. The default theme if none is saved.                                                                                                                                                                                                                           |
| PUT    | `/settings/theme`  | Body `{ preset, mode, colors }`: `preset` is `fresh`, `classic` or `sunrise`; `mode` is `light`, `dark` or `system`; `colors` may set `primary`, `done`, `missed`, `win` to `#rrggbb` (or `null` to use the theme's). Returns `200 { theme }`; `400` with `fields` if invalid. |
| GET    | `/settings/layout` | `200 { layout: { left, right, hidden } }`: the order of the side lists and the hidden ones.                                                                                                                                                                                    |
| PUT    | `/settings/layout` | Body as above. Lists left out go to the end of their side. `400` for unknown lists.                                                                                                                                                                                            |

### Health

`GET /health` returns `200 { "status": "ok" }` and needs no authentication.

`/calendar/:month` returns one entry per day of the month (days with nothing tracked have zero counts) plus month totals. Entries of archived habits are included, because they are part of the history:

```json
{
  "month": "2026-12",
  "days": [{ "date": "2026-12-01", "completed": 2, "missed": 1 }],
  "totals": { "completed": 73, "missed": 13, "tracked": 86, "completionRate": 84.9 }
}
```

An invalid month returns `400` with `fields.month`.
