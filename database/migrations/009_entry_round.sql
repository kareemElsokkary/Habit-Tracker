-- Each recorded day belongs to the round it was recorded in, whatever its
-- date. A new round starts at 0 and counts every day recorded from then on.
ALTER TABLE habit_entries ADD COLUMN IF NOT EXISTS round INTEGER NOT NULL DEFAULT 1 CHECK (round >= 1);

-- Give existing entries their round. Only the new column is written.
DO $$
DECLARE
  h RECORD;
  e RECORD;
  n INT;
  score NUMERIC;
  rounds_since TIMESTAMPTZ; -- when "Take another round" became available
  restarted BOOLEAN;
BEGIN
  SELECT applied_at INTO rounds_since FROM schema_migrations WHERE name = '008_habit_achieved.sql';
  rounds_since := COALESCE(rounds_since, now());

  FOR h IN
    SELECT id, target_days, completions, achieved FROM habits
     WHERE jsonb_array_length(completions) > 0
  LOOP
    n := jsonb_array_length(h.completions);

    -- By date: a round's days follow the previous completion.
    UPDATE habit_entries x
       SET round = LEAST(
             1 + (SELECT count(*) FROM jsonb_array_elements_text(h.completions) c
                   WHERE c::date < x.entry_date),
             CASE WHEN h.achieved THEN n ELSE n + 1 END)
     WHERE x.habit_id = h.id;
    CONTINUE WHEN h.achieved OR h.target_days IS NULL;

    -- Achieved before rounds existed and taken again since: the days recorded
    -- back then all belong to finished rounds.
    SELECT count(*) >= h.target_days * n INTO restarted
      FROM habit_entries
     WHERE habit_id = h.id AND status = 'completed' AND created_at < rounds_since
       AND entry_date <= (h.completions ->> -1)::date;
    IF restarted THEN
      UPDATE habit_entries SET round = n
       WHERE habit_id = h.id AND round > n AND created_at < rounds_since;
    END IF;

    -- Earlier dates recorded after the last round was completed belong to the
    -- new round; until now they were not counted.
    score := 0;
    FOR e IN
      SELECT id, status, created_at FROM habit_entries
       WHERE habit_id = h.id AND round = n ORDER BY created_at, entry_date
    LOOP
      IF score >= h.target_days THEN
        IF e.created_at >= rounds_since THEN
          UPDATE habit_entries SET round = n + 1 WHERE id = e.id;
        END IF;
      ELSE
        score := score + CASE WHEN e.status = 'completed' THEN 1 ELSE -0.5 END;
      END IF;
    END LOOP;
  END LOOP;
END $$;
