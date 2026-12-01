import { supabase } from './supabase';
import type { AlmaDB, Person, Team, Match, Season, PlayWindow, Division, Announcement, Document, FAQ, PaymentRecord, DuesRecord } from '../types';

// Fetch the active season
export async function fetchSeason() {
  const { data, error } = await supabase
    .from('seasons')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  return data;
}

// Fetch the season for a specific league
export async function fetchSeasonByLeague(leagueId: string) {
  const { data, error } = await supabase
    .from('seasons')
    .select('*')
    .eq('league_id', leagueId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  return data;
}

// Fetch all leagues
export async function fetchLeagues() {
  const { data, error } = await supabase
    .from('leagues')
    .select('*')
    .order('name');
  if (error) throw error;
  return data || [];
}

// Fetch league admins for a league
export async function fetchLeagueAdmins(leagueId: string) {
  const { data, error } = await supabase
    .from('league_admins')
    .select('*')
    .eq('league_id', leagueId);
  if (error) throw error;
  return data || [];
}

// Find which league a user admins
export async function fetchUserLeagues(userId: string) {
  const { data, error } = await supabase
    .from('league_admins')
    .select('league_id')
    .eq('user_id', userId);
  if (error) { console.warn('fetchUserLeagues error:', error); return []; }
  console.log('fetchUserLeagues for', userId, '→', data);
  return (data || []).map(d => d.league_id);
}

// Find the season a user belongs to (via their team)
export async function fetchUserSeason(userId: string) {
  const { data, error } = await supabase
    .from('team_members')
    .select('team:teams!inner(season_id)')
    .eq('user_id', userId)
    .limit(1)
    .single();
  if (error) return null;
  return (data as any)?.team?.season_id || null;
}

// Create a new league (superadmin only)
export async function createLeague(name: string, city: string) {
  const { data, error } = await supabase
    .from('leagues')
    .insert({ name, city })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Add a league admin
export async function addLeagueAdmin(leagueId: string, userId: string) {
  const { error } = await supabase
    .from('league_admins')
    .insert({ league_id: leagueId, user_id: userId });
  if (error) throw error;
}

// Remove a league admin
export async function removeLeagueAdmin(leagueId: string, userId: string) {
  const { error } = await supabase
    .from('league_admins')
    .delete()
    .eq('league_id', leagueId)
    .eq('user_id', userId);
  if (error) throw error;
}

// Fetch play windows for a season
export async function fetchPlayWindows(seasonId: string) {
  const { data, error } = await supabase
    .from('play_windows')
    .select('*')
    .eq('season_id', seasonId);
  if (error) throw error;
  return data;
}

// Fetch all teams for a season
export async function fetchTeams(seasonId: string) {
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .eq('season_id', seasonId);
  if (error) throw error;
  return data;
}

// Fetch all team members (with profile data)
export async function fetchTeamMembers(seasonId: string) {
  const { data, error } = await supabase
    .from('team_members')
    .select(`
      *,
      team:teams!inner(season_id),
      profile:profiles(*)
    `)
    .eq('team.season_id', seasonId);
  if (error) throw error;
  return data;
}

// Fetch all matches for a season
export async function fetchMatches(seasonId: string) {
  const { data, error } = await supabase
    .from('matches')
    .select(`
      *,
      seats:match_seats(*),
      result:match_results(*),
      plan:match_plans(*)
    `)
    .eq('season_id', seasonId);
  if (error) throw error;
  return data;
}

// Fetch all profiles
export async function fetchProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*');
  if (error) throw error;
  return data;
}

// Fetch slot availability for a season
export async function fetchSlotAvailability(seasonId: string) {
  const { data, error } = await supabase
    .from('slot_availability')
    .select('*')
    .eq('season_id', seasonId);
  if (error) throw error;
  return data;
}

// Fetch documents
export async function fetchDocuments() {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Fetch FAQs
export async function fetchFAQs() {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data;
}

// Fetch announcements for a season
export async function fetchAnnouncements(seasonId: string) {
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .eq('season_id', seasonId)
    .order('date', { ascending: false });
  if (error) throw error;
  return data;
}

// ── Mutations ────────────────────────────────────────────────────────────────

export async function upsertMatchSeat(matchId: string, side: string, seatIndex: number, userId: string | null) {
  if (userId) {
    const { error } = await supabase
      .from('match_seats')
      .upsert({ match_id: matchId, side, seat_index: seatIndex, user_id: userId }, { onConflict: 'match_id,side,seat_index' });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('match_seats')
      .delete()
      .eq('match_id', matchId)
      .eq('side', side)
      .eq('seat_index', seatIndex);
    if (error) throw error;
  }
}

export async function upsertMatchResult(matchId: string, homeScore: number, awayScore: number, enteredBy: string, forfeitSide?: string) {
  const { error } = await supabase
    .from('match_results')
    .upsert({
      match_id: matchId,
      home_score: homeScore,
      away_score: awayScore,
      entered_by: enteredBy,
      entered_at: new Date().toISOString(),
      forfeit_side: forfeitSide || null,
    }, { onConflict: 'match_id' });
  if (error) throw error;

  // Also update match status
  const { error: matchError } = await supabase
    .from('matches')
    .update({ status: 'final' })
    .eq('id', matchId);
  if (matchError) throw matchError;
}

export async function upsertMatchPlan(matchId: string, whenText: string, whereText: string, setBy: string) {
  const { error } = await supabase
    .from('match_plans')
    .upsert({
      match_id: matchId,
      when_text: whenText,
      where_text: whereText,
      set_by: setBy,
      set_at: new Date().toISOString(),
    }, { onConflict: 'match_id' });
  if (error) throw error;
}

export async function updateProfile(userId: string, patch: Partial<Person>) {
  const { error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', userId);
  if (error) throw error;
}

export async function upsertSlotAvailability(userId: string, seasonId: string, week: number, slotId: string, value: string | null) {
  if (value) {
    const { error } = await supabase
      .from('slot_availability')
      .upsert({ user_id: userId, season_id: seasonId, week, slot_id: slotId, value }, { onConflict: 'user_id,season_id,week,slot_id' });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('slot_availability')
      .delete()
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('week', week)
      .eq('slot_id', slotId);
    if (error) throw error;
  }
}

export async function upsertSlotNote(userId: string, seasonId: string, week: number, slotId: string, note: string) {
  const { error } = await supabase
    .from('slot_availability')
    .update({ note: note || null })
    .eq('user_id', userId)
    .eq('season_id', seasonId)
    .eq('week', week)
    .eq('slot_id', slotId);
  if (error) throw error;
}

// Delete all user data (profile, team memberships, seat assignments, availability)
export async function deleteUserData(userId: string) {
  // Remove from all teams
  await supabase.from('team_members').delete().eq('user_id', userId);
  // Remove seat assignments
  await supabase.from('match_seats').delete().eq('user_id', userId);
  // Remove availability
  await supabase.from('slot_availability').delete().eq('user_id', userId);
  // Remove push tokens
  await supabase.from('push_tokens').delete().eq('user_id', userId);
  // Delete profile (personal data: name, email, phone, etc.)
  const { error } = await supabase.from('profiles').delete().eq('id', userId);
  if (error) throw error;
}

export async function joinTeam(teamId: string, userId: string) {
  // Check if already on this team
  const { data: existing } = await supabase
    .from('team_members')
    .select('id')
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing) return; // already a member

  // Remove from any other teams
  await supabase.from('team_members').delete().eq('user_id', userId);
  // Add to new team
  const { error } = await supabase
    .from('team_members')
    .insert({ team_id: teamId, user_id: userId, team_role: 'player' });
  if (error) throw error;
}

export async function updateTeamMemberRole(teamId: string, userId: string, teamRole: 'captain' | 'player') {
  const { error } = await supabase
    .from('team_members')
    .update({ team_role: teamRole })
    .eq('team_id', teamId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function removeTeamMember(teamId: string, userId: string) {
  const { error } = await supabase
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', userId);
  if (error) throw error;
}

// ── Team creation ────────────────────────────────────────────────────────────

// Look up a team by its join code (works without auth for sign-up flow)
export async function fetchTeamByCode(code: string) {
  const { data, error } = await supabase
    .from('teams')
    .select('id, name, short_name, code')
    .eq('code', code)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createTeam(seasonId: string, name: string, shortName: string, homeVenue: string, code: string) {
  const { data, error } = await supabase
    .from('teams')
    .insert({
      season_id: seasonId,
      name,
      short_name: shortName,
      home_venue: homeVenue,
      code,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ── Away Rosters ─────────────────────────────────────────────────────────────

export async function fetchAwayRosters(seasonId: string) {
  const { data, error } = await supabase
    .from('away_rosters')
    .select('*')
    .eq('season_id', seasonId);
  if (error) throw error;
  return data;
}

export async function upsertAwayRoster(teamId: string, seasonId: string, week: number, userIds: string[]) {
  // Try update first, then insert if no row exists
  const { data } = await supabase.from('away_rosters').select('id').eq('team_id', teamId).eq('season_id', seasonId).eq('week', week).maybeSingle();
  if (data) {
    const { error } = await supabase.from('away_rosters').update({ user_ids: userIds }).eq('team_id', teamId).eq('season_id', seasonId).eq('week', week);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('away_rosters').insert({ team_id: teamId, season_id: seasonId, week, user_ids: userIds, alternate_ids: [] });
    if (error) throw error;
  }
}

export async function upsertAwayAlternates(teamId: string, seasonId: string, week: number, alternateIds: string[]) {
  const { data } = await supabase.from('away_rosters').select('id').eq('team_id', teamId).eq('season_id', seasonId).eq('week', week).maybeSingle();
  if (data) {
    const { error } = await supabase.from('away_rosters').update({ alternate_ids: alternateIds }).eq('team_id', teamId).eq('season_id', seasonId).eq('week', week);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('away_rosters').insert({ team_id: teamId, season_id: seasonId, week, user_ids: [], alternate_ids: alternateIds });
    if (error) throw error;
  }
}

export async function updateSeason(seasonId: string, patch: Record<string, any>) {
  const { error } = await supabase
    .from('seasons')
    .update(patch)
    .eq('id', seasonId);
  if (error) throw error;
}

export async function deleteSeason(seasonId: string) {
  // Delete related data first (play_windows, matches, etc. should cascade via FK)
  await supabase.from('play_windows').delete().eq('season_id', seasonId);
  await supabase.from('slot_availability').delete().eq('season_id', seasonId);
  await supabase.from('announcements').delete().eq('season_id', seasonId);
  // Teams and their members, matches, etc.
  const { data: teams } = await supabase.from('teams').select('id').eq('season_id', seasonId);
  if (teams?.length) {
    const teamIds = teams.map(t => t.id);
    await supabase.from('away_rosters').delete().in('team_id', teamIds);
    // match_seats, match_results, match_plans cascade from matches
    const { data: matches } = await supabase.from('matches').select('id').eq('season_id', seasonId);
    if (matches?.length) {
      const matchIds = matches.map(m => m.id);
      await supabase.from('match_seats').delete().in('match_id', matchIds);
      await supabase.from('match_results').delete().in('match_id', matchIds);
      await supabase.from('match_plans').delete().in('match_id', matchIds);
    }
    await supabase.from('matches').delete().eq('season_id', seasonId);
    await supabase.from('team_members').delete().in('team_id', teamIds);
    await supabase.from('teams').delete().eq('season_id', seasonId);
  }
  const { error } = await supabase.from('seasons').delete().eq('id', seasonId);
  if (error) throw error;
}

export async function createSeason(leagueId: string, params: { name: string; start_date: string; end_date: string; week_count: number; published: boolean; skip_weeks?: string[] }) {
  const { data, error } = await supabase
    .from('seasons')
    .insert({ league_id: leagueId, ...params, skip_weeks: params.skip_weeks || [] })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function upsertPlayWindows(seasonId: string, windows: { id: string; days: number[]; start: string; end: string }[]) {
  // Delete existing windows for this season, then insert new ones
  await supabase.from('play_windows').delete().eq('season_id', seasonId);
  if (windows.length) {
    const rows = windows.map(w => ({
      season_id: seasonId,
      days: w.days,
      start_time: w.start,
      end_time: w.end,
    }));
    const { error } = await supabase.from('play_windows').insert(rows);
    if (error) throw error;
  }
}

// ── Schedule finalization ────────────────────────────────────────────────────

export async function insertMatches(seasonId: string, matches: { week: number; table: number; homeTeamId: string; awayTeamId: string }[]) {
  const rows = matches.map(m => ({
    season_id: seasonId,
    week: m.week,
    table_num: m.table,
    home_team_id: m.homeTeamId,
    away_team_id: m.awayTeamId,
    match_type: 'tournament',
    status: 'open',
  }));
  const { data, error } = await supabase
    .from('matches')
    .insert(rows)
    .select('id, week, table_num, home_team_id, away_team_id');
  if (error) throw error;
  return data;
}

// Create 3 playoff matches for the top 2 teams (called once all regular scores are in)
export async function createPlayoffMatches(seasonId: string, playoffWeek: number, homeTeamId: string, awayTeamId: string) {
  // Check if playoff matches already exist
  const { data: existing } = await supabase.from('matches').select('id').eq('season_id', seasonId).eq('week', playoffWeek);
  if (existing && existing.length > 0) return existing;

  const rows = [1, 2, 3].map(table => ({
    season_id: seasonId,
    week: playoffWeek,
    table_num: table,
    home_team_id: homeTeamId,
    away_team_id: awayTeamId,
    match_type: 'playoff',
    status: 'open',
  }));
  const { data, error } = await supabase.from('matches').insert(rows).select('id, week, table_num, home_team_id, away_team_id');
  if (error) throw error;
  return data;
}

export async function upsertMatchResultWithShortHanded(
  matchId: string, homeScore: number, awayScore: number,
  byUid: string, shortHandedSide: string, isEdit = false
) {
  const row: any = {
    match_id: matchId,
    home_score: homeScore,
    away_score: awayScore,
    short_handed: shortHandedSide,
  };
  if (isEdit) {
    row.edited_by = byUid;
    row.edited_at = new Date().toISOString();
  } else {
    row.entered_by = byUid;
    row.entered_at = new Date().toISOString();
  }
  const { error } = await supabase
    .from('match_results')
    .upsert(row, { onConflict: 'match_id' });
  if (error) throw error;
  await supabase.from('matches').update({ status: 'final' }).eq('id', matchId);
}

export async function upsertMatchResultWithEdit(
  matchId: string, homeScore: number, awayScore: number,
  editedBy: string, forfeitSide?: string
) {
  // Use update (not upsert) to preserve existing short_handed flag
  const { error } = await supabase
    .from('match_results')
    .update({
      home_score: homeScore,
      away_score: awayScore,
      edited_by: editedBy,
      edited_at: new Date().toISOString(),
      forfeit_side: forfeitSide || null,
    })
    .eq('match_id', matchId);
  if (error) throw error;

  const { error: matchError } = await supabase
    .from('matches')
    .update({ status: 'final' })
    .eq('id', matchId);
  if (matchError) throw matchError;
}

// ── Push notification helpers ─────────────────────────────

async function sendPushToUser(userId: string, title: string, body: string, data?: Record<string, string>) {
  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('token')
    .eq('user_id', userId);
  if (!tokens?.length) return;

  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      tokens.map(t => ({
        to: t.token,
        sound: 'default',
        title,
        body,
        data,
      }))
    ),
  });
}

async function sendPushToUsers(userIds: string[], title: string, body: string, data?: Record<string, string>) {
  if (!userIds.length) return;
  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('token')
    .in('user_id', userIds);
  if (!tokens?.length) return;

  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      tokens.map(t => ({
        to: t.token,
        sound: 'default',
        title,
        body,
        data,
      }))
    ),
  });
}

async function getFirstName(userId: string): Promise<string> {
  const { data } = await supabase.from('profiles').select('name').eq('id', userId).single();
  return data?.name?.split(' ')[0] || 'Player';
}

// ── Notification #1: Player selected/seated ──────────────

export async function sendSeatNotification(userId: string, week: number, table: number, oppName: string, isHome: boolean) {
  const firstName = await getFirstName(userId);
  if (isHome) {
    await sendPushToUser(userId,
      `You're playing Week ${week}! 🀄`,
      `${firstName}, you're playing Week ${week} — HOME match against the ${oppName}! Talk to your partner about match details and propose in the app!`,
      { screen: 'schedule' },
    );
  } else {
    await sendPushToUser(userId,
      `You're playing Week ${week}! 🀄`,
      `${firstName}, you're playing Week ${week} — AWAY match against the ${oppName}! Check the proposed match times in the app and take your seat.`,
      { screen: 'schedule' },
    );
  }
}

// ── Notification #1b: Away roster selection ───────────────

export async function sendRosterSelectionNotification(userId: string, week: number, oppName: string) {
  const firstName = await getFirstName(userId);
  await sendPushToUser(userId,
    `You're playing Week ${week}! 🀄`,
    `${firstName}, you've been selected for Week ${week} — AWAY match against the ${oppName}! Check the proposed match times in the app and take your seat.`,
    { screen: 'schedule' },
  );
}

// ── Notification #2: Match confirmed (all 4 seated + details) ──

export async function sendMatchConfirmedNotification(
  matchId: string, week: number, table: number,
  homeSeats: string[], awaySeats: string[],
  oppNameForHome: string, oppNameForAway: string,
  when: string, where: string,
) {
  const allPlayers = [...homeSeats, ...awaySeats].filter(Boolean);
  if (allPlayers.length < 4) return;

  for (const uid of allPlayers) {
    const firstName = await getFirstName(uid);
    const isHome = homeSeats.includes(uid);
    const partnerUid = isHome
      ? homeSeats.find(u => u !== uid)
      : awaySeats.find(u => u !== uid);
    const partnerName = partnerUid ? await getFirstName(partnerUid) : 'your partner';
    const oppName = isHome ? oppNameForHome : oppNameForAway;

    await sendPushToUser(uid,
      `Match Confirmed! 🀄`,
      `You're all set! You're playing with ${partnerName} against the ${oppName} on ${when} at ${where}. Tap to view your match.`,
      { screen: 'match', matchId },
    );
  }
}

// ── Notification #3: Match details changed ───────────────

export async function sendMatchChangedNotification(
  matchId: string, seatedPlayerIds: string[],
  oppName: string, when: string, where: string,
) {
  if (!seatedPlayerIds.length) return;
  for (const uid of seatedPlayerIds) {
    await sendPushToUser(uid,
      `Match Update!`,
      `Your match against the ${oppName} has moved to ${where} on ${when}. Tap to view the match.`,
      { screen: 'match', matchId },
    );
  }
}

// ── Notification #5: Away match proposed ─────────────────

export async function sendMatchProposedNotification(
  awayRosterIds: string[], seatedAwayIds: string[],
  week: number, oppName: string, when: string,
) {
  // Only notify away roster players who haven't taken a seat yet
  const unseated = awayRosterIds.filter(uid => !seatedAwayIds.includes(uid));
  if (!unseated.length) return;
  await sendPushToUsers(unseated,
    `Match Proposed! 🀄`,
    `The ${oppName} have proposed a match for ${when}! Check your schedule and take a seat.`,
    { screen: 'schedule' },
  );
}
