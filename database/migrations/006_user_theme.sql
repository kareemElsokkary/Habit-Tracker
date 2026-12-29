-- Each user's chosen look: { preset, mode, colors }. NULL = the default theme.
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme JSONB;
