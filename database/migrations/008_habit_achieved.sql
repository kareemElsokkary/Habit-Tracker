-- A habit that reaches its target days is achieved: it moves to Achievements
-- and can't be recorded until its owner takes another round.
ALTER TABLE habits ADD COLUMN IF NOT EXISTS achieved BOOLEAN NOT NULL DEFAULT false;

-- Habits that reached their target before completions were stored: replay
-- their entries (done +1, missed -0.5, never below 0; back to 0 on reaching
-- the target) to find the completion days. No entries are changed.
DO $$
DECLARE
  h RECORD;
  e RECORD;
  done INT;
  missed INT;
  found JSONB;
BEGIN
  FOR h IN
    SELECT id, target_days FROM habits
     WHERE target_days IS NOT NULL AND kind <> 'plan' AND completions = '[]'::jsonb
  LOOP
    done := 0;
    missed := 0;
    found := '[]'::jsonb;
    FOR e IN
      SELECT entry_date, status FROM habit_entries WHERE habit_id = h.id ORDER BY entry_date
    LOOP
      IF e.status = 'completed' THEN done := done + 1; ELSE missed := missed + 1; END IF;
      IF done - 0.5 * missed >= h.target_days THEN
        found := found || jsonb_build_array(to_char(e.entry_date, 'YYYY-MM-DD'));
        done := 0;
        missed := 0;
      END IF;
    END LOOP;
    IF jsonb_array_length(found) > 0 THEN
      UPDATE habits SET completions = found WHERE id = h.id;
    END IF;
  END LOOP;
END $$;

-- Completed habits are achieved, except where the target was raised since
-- (then there are fewer done days than the completed rounds would need).
UPDATE habits h
   SET achieved = true
 WHERE jsonb_array_length(h.completions) > 0
   AND h.target_days IS NOT NULL
   AND (SELECT count(*) FROM habit_entries e
         WHERE e.habit_id = h.id AND e.status = 'completed'
           AND e.entry_date <= (h.completions ->> -1)::date)
       >= h.target_days * jsonb_array_length(h.completions);
