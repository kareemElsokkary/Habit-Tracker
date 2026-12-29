-- Habit categories ("kinds"): habit, new (try something new), giveup, reduce, plan.
-- Category-specific settings live in habits.details (validated by the app):
--   new    { tryDate }
--   giveup { badHabit, goals[], triggers { when, why, emotions[], situations[] }, place }
--   reduce { unit, start, target, step, every, from }
--   plan   { category, startDate, endDate }
-- Existing habits become kind 'habit' with empty details; no data is changed.

ALTER TABLE habits
  ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'habit'
    CHECK (kind IN ('habit', 'new', 'giveup', 'reduce', 'plan')),
  ADD COLUMN details JSONB NOT NULL DEFAULT '{}'::jsonb;

-- New things and plans happen once.
ALTER TABLE habits DROP CONSTRAINT habits_schedule_check;
ALTER TABLE habits ADD CONSTRAINT habits_schedule_check
  CHECK (schedule ->> 'type' IN ('daily', 'weekdays', 'times_per_week', 'once'));

CREATE INDEX habits_user_kind_idx ON habits (user_id, kind);

-- Reduce goals: the amount logged per day.
CREATE TABLE reduce_logs (
  habit_id   UUID NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  log_date   DATE NOT NULL,
  amount     NUMERIC(9, 1) NOT NULL CHECK (amount >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (habit_id, log_date)
);

-- Plans: dated tasks, each ticked off once.
CREATE TABLE plan_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id   UUID NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  position   SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 99),
  title      VARCHAR(120) NOT NULL CHECK (length(btrim(title)) > 0),
  due_date   DATE,
  done_on    DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX plan_items_habit_idx ON plan_items (habit_id, position);
