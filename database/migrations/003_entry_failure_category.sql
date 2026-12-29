-- Store the main reason for a missed habit (picked in the mind coach), so the
-- app can spot recurring patterns. Free-text details stay in failure_reason and
-- the plan for next time in recovery_strategy. Adds a column; no data changes.

ALTER TABLE habit_entries
  ADD COLUMN failure_category VARCHAR(20)
    CHECK (failure_category IN ('tired', 'no_time', 'forgot', 'motivation', 'unexpected', 'unwell', 'other'));

-- Reflection fields, now including the reason, only apply to missed entries.
ALTER TABLE habit_entries DROP CONSTRAINT habit_entries_reflection_only_when_missed;
ALTER TABLE habit_entries ADD CONSTRAINT habit_entries_reflection_only_when_missed
  CHECK (
    status = 'missed'
    OR (failure_category IS NULL AND failure_reason IS NULL AND recovery_strategy IS NULL)
  );

CREATE INDEX habit_entries_habit_category_idx ON habit_entries (habit_id, failure_category)
  WHERE failure_category IS NOT NULL;
