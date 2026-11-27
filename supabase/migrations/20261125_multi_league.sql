-- ============================================================
-- Multi-League Migration
-- ============================================================

-- 1. Create leagues table
CREATE TABLE IF NOT EXISTS leagues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Create league_admins table (which users can admin which leagues)
CREATE TABLE IF NOT EXISTS league_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(league_id, user_id)
);

-- 3. Add league_id to seasons
ALTER TABLE seasons ADD COLUMN IF NOT EXISTS league_id UUID REFERENCES leagues(id);

-- 4. Add superadmin flag to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT false;

-- 5. Create a default league for existing data
INSERT INTO leagues (id, name, city) VALUES
  ('00000000-0000-0000-0000-000000000100', 'Atlanta League', 'Atlanta');

-- 6. Migrate existing seasons to the default league
UPDATE seasons SET league_id = '00000000-0000-0000-0000-000000000100' WHERE league_id IS NULL;

-- 7. Make league_id NOT NULL now that existing data is migrated
ALTER TABLE seasons ALTER COLUMN league_id SET NOT NULL;

-- 8. Set your account as superadmin (replace with your actual user ID)
-- You'll need to run this separately with your real user ID:
-- UPDATE profiles SET is_superadmin = true WHERE email = 'rubingeraustin@gmail.com';

-- 9. Make the existing admin a league admin for Atlanta
-- INSERT INTO league_admins (league_id, user_id)
-- SELECT '00000000-0000-0000-0000-000000000100', id FROM auth.users WHERE email = 'info@almamahj.com';

-- 10. RLS policies for leagues
ALTER TABLE leagues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read leagues" ON leagues FOR SELECT USING (true);
CREATE POLICY "Superadmins can manage leagues" ON leagues FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_superadmin = true)
);

-- 11. RLS policies for league_admins
ALTER TABLE league_admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read league_admins" ON league_admins FOR SELECT USING (true);
CREATE POLICY "Superadmins can manage league_admins" ON league_admins FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_superadmin = true)
);

-- 12. Create index for fast season lookups by league
CREATE INDEX IF NOT EXISTS idx_seasons_league ON seasons(league_id);
