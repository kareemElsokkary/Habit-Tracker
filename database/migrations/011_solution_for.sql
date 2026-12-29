-- A habit made in the mind coach is a solution for the habit that was missed.
ALTER TABLE habits
  ADD COLUMN IF NOT EXISTS solution_for UUID REFERENCES habits (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS habits_solution_for_idx ON habits (solution_for);

-- Solutions made before this change say so in the description the coach wrote.
UPDATE habits s
   SET solution_for = (
         SELECT p.id FROM habits p
          WHERE p.user_id = s.user_id AND p.id <> s.id AND p.created_at < s.created_at
            AND s.description = 'My plan after missing “' || p.name || '”.'
          ORDER BY p.is_archived, p.created_at LIMIT 1)
 WHERE s.solution_for IS NULL AND s.description LIKE 'My plan after missing “%';
