# Instructions for AI Coding Agents

These instructions apply to AI coding agents working in this repository. Read this file and the relevant project documentation before changing code.

## 1. Understand the project first

Before implementation:

1. Read `README.md`, `PRD.md`, `ARCHITECTURE.md`, and `TASKS.md`.
2. Inspect the existing repository and identify the current framework, scripts, and conventions.
3. Confirm which task is in scope.
4. If requirements conflict or are unclear, explain the ambiguity and ask before making a consequential assumption.

## 2. Product boundaries

- The product is move, a personal habit tracker.
- Prioritize the MVP described in `PRD.md`.
- Do not introduce AI recommendations, social sharing, penalties, subscriptions, or other post-MVP features unless explicitly requested.
- Do not silently change acceptance criteria or expand task scope.

## 3. Technology choices

- Use JavaScript (ES6+) unless the existing project establishes another choice.
- Planned stack: React frontend, Node.js/Express backend, PostgreSQL database.
- Follow the actual dependencies and versions in `package.json`; do not assume a library is installed.
- Prefer small, focused modules and clear separation between UI, business logic, API, and persistence.

## 4. Coding standards

- Use clear, descriptive names.
- Keep functions and components focused.
- Avoid duplicated logic and unnecessary abstractions.
- Validate and normalize untrusted input at system boundaries.
- Handle loading, empty, success, and error states in user-facing flows.
- Make interfaces responsive and accessible (semantic HTML, labels, keyboard support).
- Do not add dependencies without explaining why they are needed.
- Do not leave placeholder code, fake data, or TODOs presented as completed functionality.

## 5. Security and privacy

- Never hardcode secrets, tokens, passwords, or production credentials.
- Read configuration from environment variables and document required keys in `.env.example`.
- Ensure users can access only their own habits and habit entries.
- Enforce authorization on the backend, not only in the frontend.
- Use parameterized database queries or a safe ORM/query builder.
- Avoid logging sensitive reflection text or credentials.
- Do not transmit user data to third-party AI services without explicit product approval and appropriate user notice/consent.

## 6. Testing and verification

- Add or update tests for every meaningful behavior change.
- Test validation failures, authorization boundaries, and relevant edge cases.
- Run the relevant test, lint, and build scripts available in `package.json`.
- Never claim tests passed unless they were actually run and passed.
- If a command cannot be run, state why and list what remains unverified.

## 7. Change discipline

- Make the smallest complete change that satisfies the task.
- Do not overwrite unrelated user changes.
- Do not delete files or alter database data without explicit approval.
- Update documentation when behavior, setup, API contracts, or architecture changes.
- Before finishing, summarize files changed, behavior delivered, tests run, and known limitations.

## 8. Definition of done

A task is complete only when:
- Its acceptance criteria are met.
- Relevant tests are added or updated.
- Available checks have been run.
- Security and authorization implications have been considered.
- Documentation is updated where necessary.
