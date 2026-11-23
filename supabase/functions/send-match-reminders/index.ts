import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function supabaseFetch(path: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
    },
  });
  return res.json();
}

// This function handles 3 scheduled notification types:
// - Match reminder 24h before (all seated players)
// - Captain lineup reminder (roster incomplete near deadline)
// - Captain scheduling reminder (matches not proposed near deadline)

export default {
  async fetch(req: Request) {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
        },
      });
    }

    try {
      const seasons = await supabaseFetch('seasons?order=created_at.desc&limit=1');
      if (!seasons.length) return Response.json({ error: 'No active season' });
      const season = seasons[0];

      const start = new Date(season.start_date + 'T00:00:00Z');
      const now = new Date();
      const diffWeeks = Math.floor((now.getTime() - start.getTime()) / (7 * 86400000));
      const currentWeek = Math.max(1, Math.min(diffWeeks + 1, season.week_count));

      const [matches, teams, teamMembers, profiles, pushTokens] = await Promise.all([
        supabaseFetch(`matches?season_id=eq.${season.id}&select=*,result:match_results(*),plan:match_plans(*),seats:match_seats(*)`),
        supabaseFetch(`teams?season_id=eq.${season.id}`),
        supabaseFetch(`team_members?select=*,team:teams!inner(season_id)&team.season_id=eq.${season.id}`),
        supabaseFetch('profiles?select=id,name'),
        supabaseFetch('push_tokens?select=*'),
      ]);

      const teamById: Record<string, any> = {};
      for (const t of teams) teamById[t.id] = t;

      const profileById: Record<string, any> = {};
      for (const p of profiles) profileById[p.id] = p;

      const tokensByUser: Record<string, string[]> = {};
      for (const pt of pushTokens) {
        if (!tokensByUser[pt.user_id]) tokensByUser[pt.user_id] = [];
        tokensByUser[pt.user_id].push(pt.token);
      }

      const userTeam: Record<string, string> = {};
      const teamCaptains: Record<string, string[]> = {};
      for (const tm of teamMembers) {
        userTeam[tm.user_id] = tm.team_id;
        if (tm.team_role === 'captain') {
          if (!teamCaptains[tm.team_id]) teamCaptains[tm.team_id] = [];
          teamCaptains[tm.team_id].push(tm.user_id);
        }
      }

      const messages: { to: string; title: string; body: string }[] = [];

      // ── Match reminder: 24h before ─────────────────────
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const in23h = new Date(now.getTime() + 23 * 60 * 60 * 1000);

      for (const m of matches) {
        const plan = Array.isArray(m.plan) ? m.plan[0] : m.plan;
        const result = Array.isArray(m.result) ? m.result[0] : m.result;
        if (result) continue; // already scored
        if (!plan?.when_text) continue;

        const matchTime = new Date(plan.when_text);
        if (isNaN(matchTime.getTime())) continue;

        // Check if match is roughly 24h away (within a 1h window)
        if (matchTime < in23h || matchTime > tomorrow) continue;

        const seats = Array.isArray(m.seats) ? m.seats : (m.seats ? [m.seats] : []);
        const homeSeated = seats.filter((s: any) => s.side === 'home' && s.user_id).map((s: any) => s.user_id);
        const awaySeated = seats.filter((s: any) => s.side === 'away' && s.user_id).map((s: any) => s.user_id);
        const allSeated = [...homeSeated, ...awaySeated];

        const homeTeam = teamById[m.home_team_id];
        const awayTeam = teamById[m.away_team_id];
        const when = matchTime.toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
        const where = plan.where_text || 'TBD';

        for (const uid of allSeated) {
          const firstName = profileById[uid]?.name?.split(' ')[0] || 'Player';
          const isHome = homeSeated.includes(uid);
          const partnerUid = isHome
            ? homeSeated.find((u: string) => u !== uid)
            : awaySeated.find((u: string) => u !== uid);
          const partnerName = partnerUid ? (profileById[partnerUid]?.name?.split(' ')[0] || 'your partner') : 'your partner';
          const oppName = isHome ? awayTeam?.short_name : homeTeam?.short_name;

          const tokens = tokensByUser[uid];
          if (!tokens?.length) continue;
          for (const token of tokens) {
            messages.push({
              to: token,
              title: `Mahj tomorrow! 🀄`,
              body: `${firstName}, you're playing the ${oppName || 'TBD'} at ${where} at ${when} with ${partnerName}. See you at the table!`,
            });
          }
        }
      }

      // ── Captain lineup reminder ────────────────────────
      // For the current week: if fewer than 6 players selected, remind captains
      const matchesByTeam: Record<string, any[]> = {};
      for (const m of matches) {
        if (m.week !== currentWeek) continue;
        if (!matchesByTeam[m.home_team_id]) matchesByTeam[m.home_team_id] = [];
        if (!matchesByTeam[m.away_team_id]) matchesByTeam[m.away_team_id] = [];
        matchesByTeam[m.home_team_id].push(m);
        matchesByTeam[m.away_team_id].push(m);
      }

      for (const [teamId, captains] of Object.entries(teamCaptains)) {
        const teamMatches = matchesByTeam[teamId];
        if (!teamMatches?.length) continue;

        const isHome = teamMatches[0].home_team_id === teamId;
        const totalTables = teamMatches.length;
        const side = isHome ? 'home' : 'away';

        // Count seated players
        const seatedCount = teamMatches.reduce((n: number, m: any) => {
          const seats = Array.isArray(m.seats) ? m.seats : (m.seats ? [m.seats] : []);
          return n + seats.filter((s: any) => s.side === side && s.user_id).length;
        }, 0);

        const totalSeats = totalTables * 2;
        if (seatedCount < totalSeats) {
          const oppId = isHome ? teamMatches[0].away_team_id : teamMatches[0].home_team_id;
          const oppName = teamById[oppId]?.short_name || 'TBD';

          for (const captainId of captains) {
            const tokens = tokensByUser[captainId];
            if (!tokens?.length) continue;
            const firstName = profileById[captainId]?.name?.split(' ')[0] || 'Captain';
            for (const token of tokens) {
              messages.push({
                to: token,
                title: `Captain's Corner! 🀄`,
                body: `${firstName}, your Week ${currentWeek} lineup against the ${oppName} isn't complete (${seatedCount}/${totalSeats} seated). Select your players!`,
              });
            }
          }
        }

        // ── Captain scheduling reminder ──────────────────
        if (isHome) {
          const withPlan = teamMatches.filter((m: any) => {
            const plan = Array.isArray(m.plan) ? m.plan[0] : m.plan;
            return plan?.when_text;
          }).length;

          if (withPlan < totalTables) {
            const unproposed = totalTables - withPlan;
            for (const captainId of captains) {
              const tokens = tokensByUser[captainId];
              if (!tokens?.length) continue;
              for (const token of tokens) {
                messages.push({
                  to: token,
                  title: `Scheduling Reminder 🀄`,
                  body: `Your team still has ${unproposed} match${unproposed > 1 ? 'es' : ''} that need to be scheduled for Week ${currentWeek}. Let's get them on the calendar!`,
                });
              }
            }
          }
        }
      }

      // Send all messages via Expo Push API
      if (messages.length > 0) {
        for (let i = 0; i < messages.length; i += 100) {
          const chunk = messages.slice(i, i + 100);
          await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(chunk.map(m => ({
              to: m.to,
              sound: 'default',
              title: m.title,
              body: m.body,
            }))),
          });
        }
      }

      return Response.json({ sent: messages.length, week: currentWeek });
    } catch (err) {
      return Response.json({ error: (err as Error).message }, { status: 500 });
    }
  },
};
