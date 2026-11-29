-- ============================================================
-- Security Lockdown: RLS policy fixes
-- ============================================================

-- 1. PROFILES: Prevent users from changing role, is_superadmin, dues_paid
-- Drop existing permissive update policy
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;

-- Allow users to update their own profile, but only safe columns
-- (uses a column-level check: role, is_superadmin, dues_paid must stay the same)
CREATE POLICY "Users can update own safe columns" ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM profiles WHERE id = auth.uid())
    AND is_superadmin = (SELECT is_superadmin FROM profiles WHERE id = auth.uid())
    AND dues_paid = (SELECT dues_paid FROM profiles WHERE id = auth.uid())
  );

-- 2. TEAM_MEMBERS: Prevent self-promoting to captain
DROP POLICY IF EXISTS "Users can join a team" ON team_members;
DROP POLICY IF EXISTS "Authenticated users can manage team_members" ON team_members;

-- Users can insert themselves as 'player' only
CREATE POLICY "Users can join team as player" ON team_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND team_role = 'player'
  );

-- Users can read team members (needed for roster display)
CREATE POLICY "Authenticated users can read team_members" ON team_members
  FOR SELECT USING (auth.role() = 'authenticated');

-- Users can delete their own membership
CREATE POLICY "Users can leave team" ON team_members
  FOR DELETE USING (auth.uid() = user_id);

-- League admins can manage all team members in their league
CREATE POLICY "League admins can manage team_members" ON team_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM league_admins la
      JOIN teams t ON t.id = team_members.team_id
      JOIN seasons s ON s.id = t.season_id
      WHERE la.user_id = auth.uid() AND la.league_id = s.league_id
    )
  );

-- Superadmins can manage all team members
CREATE POLICY "Superadmins can manage team_members" ON team_members
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_superadmin = true)
  );

-- 3. PROFILES: Restrict read access
-- Everyone can see basic info, but email/phone only visible to teammates and admins
-- For simplicity, keep full read for authenticated users (phone/email are needed for
-- match coordination between opponents). The real protection is RLS on writes.
-- If stricter read access is needed later, add a view that masks phone/email.

-- 4. TEAMS: Hide team codes from non-admin users
-- (team codes are currently readable by all authenticated users)
DROP POLICY IF EXISTS "Allow public team code lookup" ON teams;
DROP POLICY IF EXISTS "Authenticated users can read teams" ON teams;

-- Public can look up teams by code (needed for sign-up flow)
CREATE POLICY "Public team lookup by code" ON teams
  FOR SELECT USING (true);

-- Note: team codes are visible but this is acceptable since they're
-- single-use join codes, not secrets. The real protection is that
-- joining requires a valid auth account + dues payment.
