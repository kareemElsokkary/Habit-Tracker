-- The score counts days in the order they were marked, so a miss always takes
-- 1 off the current score, also when it is filled in for an earlier date.
-- marked_at changes only when the status changes, not when a reflection is edited.
ALTER TABLE habit_entries ADD COLUMN IF NOT EXISTS marked_at TIMESTAMPTZ;
UPDATE habit_entries SET marked_at = created_at WHERE marked_at IS NULL;
ALTER TABLE habit_entries
  ALTER COLUMN marked_at SET DEFAULT now(),
  ALTER COLUMN marked_at SET NOT NULL;
