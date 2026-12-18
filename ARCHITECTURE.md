# Architecture

## 1. Purpose

This document describes the proposed technical architecture for the Habit Tracker MVP. It is a starting design, not a claim that all components have already been implemented.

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

## 3. Proposed repository layout

```text
habit-tracker/
├── README.md
├── AGENTS.md
├── PRD.md
├── ARCHITECTURE.md
├── TASKS.md
├── package.json
├── .env.example
├── .gitignore
├── src/
│   ├── frontend/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── styles/
│   ├── backend/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── repositories/
│   │   └── config/
│   └── shared/
│       └── validation/
├── database/
│   ├── migrations/
│   └── seeds/
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

The structure can be adjusted as the codebase grows. Avoid creating empty layers that add complexity without a real need.

## 4. Main components and responsibilities

### React frontend

- Render registration/login, habit list, habit editor, daily tracking, reflection, and dashboard screens.
- Perform basic client-side validation for usability.
- Call backend APIs through a small API/service layer.
- Display loading, empty, success, and error states.
- Never make authorization decisions solely in the browser.

### Express backend

- Expose versioned JSON API endpoints.
- Validate request parameters and bodies.
- Authenticate requests and authorize access to user-owned resources.
- Apply business rules, including one entry per habit per date.
- Return consistent HTTP status codes and error responses.

### PostgreSQL

- Persist users, habits, and dated habit entries.
- Enforce relationships and uniqueness constraints.
- Use migrations to manage schema changes.
- Store timestamps consistently and define the user's time zone/date behavior explicitly.

## 5. Proposed data model

### users

| Column | Type (proposed) | Notes |
|---|---|---|
| id | UUID | Primary key |
| email | VARCHAR | Unique, required |
| password_hash | VARCHAR | Store a secure hash, never a plain password |
| created_at | TIMESTAMPTZ | Creation time |

### habits

| Column | Type (proposed) | Notes |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Foreign key to users |
| name | VARCHAR | Required |
| description | TEXT | Optional |
| schedule | JSONB or normalized schedule table | Choose based on schedule complexity |
| target_end_date | DATE | Optional |
| is_archived | BOOLEAN | Defaults to false |
| created_at | TIMESTAMPTZ | Creation time |
| updated_at | TIMESTAMPTZ | Last update |

### habit_entries

| Column | Type (proposed) | Notes |
|---|---|---|
| id | UUID | Primary key |
| habit_id | UUID | Foreign key to habits |
| entry_date | DATE | Date in the user's chosen time zone |
| status | VARCHAR | `completed` or `missed` |
| failure_reason | TEXT | Optional |
| recovery_strategy | TEXT | Optional |
| created_at | TIMESTAMPTZ | Creation time |
| updated_at | TIMESTAMPTZ | Last update |

Add a unique constraint on `(habit_id, entry_date)` to prevent duplicate daily records. Ownership must be verified through the habit's `user_id` for every entry operation.

## 6. Proposed API

All routes are illustrative until implemented. Prefix API routes with `/api/v1`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register an account |
| POST | `/auth/login` | Authenticate |
| POST | `/auth/logout` | End a session |
| GET | `/habits` | List current user's habits |
| POST | `/habits` | Create a habit |
| GET | `/habits/:habitId` | Get one owned habit |
| PATCH | `/habits/:habitId` | Update an owned habit |
| POST | `/habits/:habitId/archive` | Archive a habit |
| PUT | `/habits/:habitId/entries/:date` | Create or update a dated entry |
| GET | `/habits/:habitId/entries` | List entries for a habit |
| GET | `/dashboard/summary` | Get progress summary |

Use consistent response shapes and document validation/error responses when implementing each endpoint.

## 7. Security and privacy

- Hash passwords with a suitable password-hashing algorithm.
- Use secure session or token handling; choose and document the approach before implementation.
- Require authentication for private application routes.
- Check resource ownership on every read and write.
- Use parameterized SQL or a reputable data access library.
- Validate input on the server.
- Keep secrets in environment variables and out of version control.
- Use HTTPS in deployed environments.
- Avoid logging passwords, tokens, or sensitive reflection content.

## 8. Testing strategy

- **Unit tests:** Validate business rules, schedule/date helpers, and summary calculations.
- **Integration tests:** Exercise API routes and database behavior.
- **End-to-end tests:** Verify core user journeys in a browser.
- **Security-focused tests:** Check unauthenticated access, cross-user access, invalid input, and duplicate daily entries.

## 9. Configuration

Use environment variables for environment-specific settings. Maintain `.env.example` with placeholder values only. Do not commit `.env`.

Expected configuration may include database connection details, session/token secrets, frontend origin, and runtime environment. Final names should match the implementation.

## 10. Future extension: AI recommendations

AI is not part of the MVP. A future AI module should be isolated behind a backend service interface. It must:
- Be opt-in and clearly explain what data is shared.
- Send only the minimum necessary information.
- Avoid exposing credentials or other users' data.
- Treat AI output as suggestions, not authoritative instructions.
- Handle provider errors, latency, rate limits, and cost controls.
