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

export async function joinTeam(teamId: string, userId: string) {
  // Remove from any existing team first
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
  const { error } = await supabase
    .from('away_rosters')
    .upsert({ team_id: teamId, season_id: seasonId, week, user_ids: userIds }, { onConflict: 'team_id,season_id,week' });
  if (error) throw error;
}

export async function upsertAwayAlternates(teamId: string, seasonId: string, week: number, alternateIds: string[]) {
  const { error } = await supabase
    .from('away_rosters')
    .upsert({ team_id: teamId, season_id: seasonId, week, alternate_ids: alternateIds }, { onConflict: 'team_id,season_id,week' });
  if (error) throw error;
}

export async function updateSeason(seasonId: string, patch: Record<string, any>) {
  const { error } = await supabase
    .from('seasons')
    .update(patch)
    .eq('id', seasonId);
  if (error) throw error;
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

export async function upsertMatchResultWithShortHanded(
  matchId: string, homeScore: number, awayScore: number,
  enteredBy: string, shortHandedSide: string
) {
  const { error } = await supabase
    .from('match_results')
    .update({
      home_score: homeScore,
      away_score: awayScore,
      short_handed: shortHandedSide,
    })
    .eq('match_id', matchId);
  if (error) throw error;
}

export async function upsertMatchResultWithEdit(
  matchId: string, homeScore: number, awayScore: number,
  editedBy: string, forfeitSide?: string
) {
  const { error } = await supabase
    .from('match_results')
    .upsert({
      match_id: matchId,
      home_score: homeScore,
      away_score: awayScore,
      edited_by: editedBy,
      edited_at: new Date().toISOString(),
      forfeit_side: forfeitSide || null,
    }, { onConflict: 'match_id' });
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
