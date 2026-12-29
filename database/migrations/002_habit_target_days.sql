-- Replace the optional target end date with an optional target number of
-- completed days (e.g. "66 days to make it a routine"). NULL = ongoing habit.
--
-- target_end_date is kept, unused, so no existing data is lost. It can be
-- dropped in a later migration once that is explicitly approved.

ALTER TABLE habits
  ADD COLUMN target_days INTEGER CHECK (target_days BETWEEN 1 AND 1000);

COMMENT ON COLUMN habits.target_end_date IS 'Deprecated: replaced by target_days, no longer read or written.';
