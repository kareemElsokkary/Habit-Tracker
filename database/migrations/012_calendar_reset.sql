-- "Reset calendar": the calendar only shows days recorded after this moment.
-- The recorded days themselves are kept. NULL = never reset.
ALTER TABLE users ADD COLUMN IF NOT EXISTS calendar_reset_at TIMESTAMPTZ;
