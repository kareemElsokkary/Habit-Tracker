-- Give-up habits: cravings the user resisted, with their strength (1-5) and
-- what triggered them. Deleted together with the habit.
CREATE TABLE IF NOT EXISTS cravings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id     UUID NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  craving_date DATE NOT NULL,
  intensity    SMALLINT NOT NULL CHECK (intensity BETWEEN 1 AND 5),
  trigger      VARCHAR(60),
  note         VARCHAR(500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cravings_habit_date_idx ON cravings (habit_id, craving_date);
