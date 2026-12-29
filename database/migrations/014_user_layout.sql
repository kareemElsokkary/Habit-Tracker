-- Which side lists to show and in what order; NULL = the standard layout.
ALTER TABLE users ADD COLUMN IF NOT EXISTS layout JSONB;
