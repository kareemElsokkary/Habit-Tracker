# Habit Tracker

An AI-ready web application that helps people build positive habits, reduce unwanted habits, and improve consistency through daily tracking and reflection.

## Project status

**Phase:** MVP planning and initial repository setup  
**MVP principle:** Build the core habit-tracking experience first. AI recommendations are planned for a later phase.

## MVP goals

- Create, view, edit, and archive personal habits.
- Record daily completion status.
- Reflect on missed habits by recording a reason and a recovery strategy.
- View basic progress and consistency statistics.

## Planned technology

- **Frontend:** React
- **Backend:** Node.js with Express
- **Language:** JavaScript (ES6+)
- **Database:** PostgreSQL
- **Testing:** Unit, API integration, and end-to-end tests
- **Version control:** Git and GitHub

The exact framework versions and supporting libraries should be selected during implementation and recorded in `package.json`.

## Repository structure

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
├── docs/
└── src/
    ├── frontend/
    ├── backend/
    └── shared/
```

## Getting started

This repository currently contains project documentation and an initial root `package.json`. The application source code and runnable scripts will be added during implementation.

### Prerequisites

- Node.js LTS and npm
- Git
- PostgreSQL (when database integration is implemented)
- A code editor such as Visual Studio Code

### Install dependencies

```bash
npm install
```

### Run the application

Run commands will be added to `package.json` as the frontend and backend are implemented. See `TASKS.md` for the planned implementation sequence.

## Product and engineering documentation

- [`PRD.md`](./PRD.md) — product scope, users, requirements, and acceptance criteria.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — proposed system design and technical boundaries.
- [`AGENTS.md`](./AGENTS.md) — instructions for AI coding agents.
- [`TASKS.md`](./TASKS.md) — ordered MVP implementation backlog.

## Development principles

1. Keep the MVP small and deliver a working end-to-end flow.
2. Read the existing code and documentation before making changes.
3. Validate input on the server; never rely only on frontend validation.
4. Never commit secrets, credentials, or real `.env` files.
5. Add or update tests for behavior changes.
6. Prefer accessible, understandable interfaces and maintainable code.
7. Do not add AI features until the core MVP is stable, unless the product scope is explicitly changed.

## Security and privacy

Habit reflections may contain personal information. Store only what is needed, restrict each user's data to their own account, and do not send reflection content to an AI provider without clear user notice and consent.
