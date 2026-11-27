-- Add skip_weeks column to seasons (array of Monday ISO dates for weeks off)
ALTER TABLE seasons ADD COLUMN IF NOT EXISTS skip_weeks JSONB NOT NULL DEFAULT '[]'::jsonb;
