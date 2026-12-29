-- Store completion dates so changing target_days doesn't retroactively
-- un-complete rounds.  The array is ordered oldest-first; each entry is
-- the ISO date string when the target was reached in that round.
ALTER TABLE habits ADD COLUMN IF NOT EXISTS completions JSONB NOT NULL DEFAULT '[]';
