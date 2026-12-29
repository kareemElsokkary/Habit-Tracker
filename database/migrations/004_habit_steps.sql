-- Optional steps inside a habit (e.g. "Put on running clothes", "Warm up",
-- "Run") and which steps were ticked off on each day.

CREATE TABLE habit_steps (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id   UUID NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  position   SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 99),
  title      VARCHAR(100) NOT NULL CHECK (length(btrim(title)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX habit_steps_habit_idx ON habit_steps (habit_id, position);

CREATE TABLE step_checks (
  step_id    UUID NOT NULL REFERENCES habit_steps (id) ON DELETE CASCADE,
  check_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (step_id, check_date)
);
CREATE INDEX step_checks_date_idx ON step_checks (check_date);
