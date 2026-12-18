# MVP Development Tasks

This backlog turns the MVP requirements into a practical implementation sequence. Complete tasks in order where dependencies apply. Update statuses as work progresses.

**Status legend:** `[ ]` Not started · `[x]` Completed

## Phase 0 — Repository foundation

- [ ] **T-001: Initialize the project**
  - Create the frontend and backend project structure.
  - Configure npm scripts for development, testing, and build as appropriate.
  - Add `.gitignore` and `.env.example`.
  - **Done when:** a new developer can install dependencies and understand how to start the project.

- [ ] **T-002: Establish code quality checks**
  - Add a formatter/linter and basic test runner.
  - Add scripts to run checks.
  - **Done when:** checks can be run consistently from documented commands.

## Phase 1 — Backend and persistence

- [ ] **T-003: Set up PostgreSQL and migrations**
  - Create initial migrations for users, habits, and habit entries.
  - Add foreign keys, required fields, and unique `(habit_id, entry_date)` constraint.
  - **Done when:** the schema can be created from migrations on a clean database.

- [ ] **T-004: Implement authentication**
  - Add registration, login, and logout/session handling.
  - Hash passwords securely.
  - **Done when:** authenticated identity is available to protected API routes and invalid credentials are rejected.

- [ ] **T-005: Implement habit management API**
  - Add list, create, get, update, and archive operations.
  - Validate input and enforce ownership.
  - **Done when:** a user can manage only their own habits and API tests cover success and failure cases.

- [ ] **T-006: Implement daily tracking and reflection API**
  - Add create/update behavior for a habit entry by date.
  - Support `completed` and `missed` statuses.
  - Store optional failure reason and recovery strategy.
  - **Done when:** repeated submissions update the same daily record and duplicate records cannot be created.

- [ ] **T-007: Implement dashboard summary API**
  - Calculate completed and missed counts for a requested date range.
  - Restrict results to the authenticated user.
  - **Done when:** summary values match the underlying entries in automated tests.

## Phase 2 — Frontend MVP

- [ ] **T-008: Build authentication screens**
  - Create registration and login forms with validation and useful errors.
  - **Done when:** users can authenticate through the UI.

- [ ] **T-009: Build habit management screens**
  - Show the user's habits.
  - Add create and edit forms and an archive action.
  - **Done when:** users can manage habits without calling the API manually.

- [ ] **T-010: Build daily tracking flow**
  - Allow users to select a date and mark a scheduled habit completed or missed.
  - **Done when:** the UI reflects the saved status and prevents confusing duplicate actions.

- [ ] **T-011: Build failure reflection flow**
  - Provide optional reason and recovery strategy fields for missed habits.
  - **Done when:** reflection data is saved, editable, and private to its owner.

- [ ] **T-012: Build progress dashboard**
  - Display completion and missed counts for a selected period.
  - Include loading, error, and empty states.
  - **Done when:** displayed values match the dashboard API.

## Phase 3 — Quality and release readiness

- [ ] **T-013: Add end-to-end tests**
  - Cover registration/login, habit creation, daily tracking, reflection, and dashboard.
  - **Done when:** the critical MVP journey passes in the test environment.

- [ ] **T-014: Review security and privacy**
  - Test authentication, ownership checks, validation, and secret handling.
  - Review logs and data exposure.
  - **Done when:** identified high-priority issues are resolved or documented.

- [ ] **T-015: Document setup and deployment**
  - Complete README setup instructions and environment variable documentation.
  - Document database migration and deployment steps.
  - **Done when:** another developer can set up the project using the documentation.

## MVP release checklist

- [ ] A user can create and manage a habit.
- [ ] A user can record a completed or missed habit for a date.
- [ ] A user can optionally add a failure reason and recovery strategy.
- [ ] A user can view accurate progress statistics.
- [ ] Users cannot access one another's private data.
- [ ] Automated tests cover the critical flows.
- [ ] Setup instructions are verified.

## Explicitly deferred

- AI-generated recommendations.
- Friend sharing and social features.
- Penalties, rewards, and gamification.
- Notifications and wearable integrations.
- Advanced analytics.
