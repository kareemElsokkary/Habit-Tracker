-- move: initial schema (users, sessions, habits, habit_entries).
-- Requires PostgreSQL 13+ for the built-in gen_random_uuid().

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);
CREATE UNIQUE INDEX users_email_key ON users (email);

-- Server-side sessions. Only a SHA-256 hash of the session token is stored,
-- so a database leak does not expose usable session cookies.
CREATE TABLE sessions (
  token_hash  CHAR(64) PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE habits (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL CHECK (length(btrim(name)) > 0),
  description     VARCHAR(500),
  -- { "type": "daily" } | { "type": "weekdays", "days": [1..7] } | { "type": "times_per_week", "count": 1..7 }
  schedule        JSONB NOT NULL CHECK (schedule ->> 'type' IN ('daily', 'weekdays', 'times_per_week')),
  target_end_date DATE,
  is_archived     BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX habits_user_id_idx ON habits (user_id, is_archived);

CREATE TABLE habit_entries (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id          UUID NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  entry_date        DATE NOT NULL,
  status            VARCHAR(16) NOT NULL CHECK (status IN ('completed', 'missed')),
  failure_reason    VARCHAR(1000),
  recovery_strategy VARCHAR(1000),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT habit_entries_habit_date_key UNIQUE (habit_id, entry_date),
  CONSTRAINT habit_entries_reflection_only_when_missed
    CHECK (status = 'missed' OR (failure_reason IS NULL AND recovery_strategy IS NULL))
);
CREATE INDEX habit_entries_date_idx ON habit_entries (entry_date);
