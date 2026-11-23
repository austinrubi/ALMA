import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!;

// Update these once images are uploaded to Supabase Storage or a CDN
const LOGO_URL = 'https://scqpsifwmtkxooubhyiy.supabase.co/storage/v1/object/public/logo%20%2B%20peacock/alma-logo.png';
const PEACOCK_URL = 'https://scqpsifwmtkxooubhyiy.supabase.co/storage/v1/object/public/logo%20%2B%20peacock/peacock.png';
const SCHEDULE_URL = 'alma://schedule';

// ── Supabase helper ──────────────────────────────────────
async function supabaseFetch(path: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
    },
  });
  return res.json();
}

// ── Template helpers ─────────────────────────────────────
function todoItem(text: string, done: boolean) {
  const icon = done
    ? '<span style="color:#47745c;font-size:18px">&#10003;</span>'
    : '<span style="color:#c0392b;font-size:18px">&#9744;</span>';
  const style = done
    ? 'color:#47745c'
    : 'color:#15375b;font-weight:bold';
  return `<p style="margin:6px 0;font-size:14px;line-height:1.5">${icon} <span style="${style}">${text}</span></p>`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return 'To be announced';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'To be announced';
  return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function weekStartDate(seasonStart: string, week: number): Date {
  const start = new Date(seasonStart + 'T00:00:00');
  return new Date(start.getTime() + (week - 1) * 7 * 86400000);
}

function fmtShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ── Template rendering ───────────────────────────────────
function renderPlayerEmail(vars: {
  player_first_name: string;
  team_name: string;
  todo_html: string;
  match_rows_html: string;
  deadline_rows_html: string;
}) {
  return PLAYER_TEMPLATE
    .replace(/\{\{logo_url\}\}/g, LOGO_URL)
    .replace(/\{\{peacock_url\}\}/g, PEACOCK_URL)
    .replace(/\{\{schedule_url\}\}/g, SCHEDULE_URL)
    .replace(/\{\{player_first_name\}\}/g, vars.player_first_name)
    .replace(/\{\{team_name\}\}/g, vars.team_name)
    .replace(/\{\{todo_html\}\}/g, vars.todo_html)
    .replace(/\{\{match_rows_html\}\}/g, vars.match_rows_html)
    .replace(/\{\{deadline_rows_html\}\}/g, vars.deadline_rows_html);
}

function renderCaptainEmail(vars: {
  captain_first_name: string;
  todo_html: string;
  season_rows_html: string;
  deadline_rows_html: string;
}) {
  return CAPTAIN_TEMPLATE
    .replace(/\{\{logo_url\}\}/g, LOGO_URL)
    .replace(/\{\{peacock_url\}\}/g, PEACOCK_URL)
    .replace(/\{\{schedule_url\}\}/g, SCHEDULE_URL)
    .replace(/\{\{captain_first_name\}\}/g, vars.captain_first_name)
    .replace(/\{\{todo_html\}\}/g, vars.todo_html)
    .replace(/\{\{season_rows_html\}\}/g, vars.season_rows_html)
    .replace(/\{\{deadline_rows_html\}\}/g, vars.deadline_rows_html);
}

// ── Main handler ─────────────────────────────────────────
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
      // 1. Get active season
      const seasons = await supabaseFetch('seasons?order=created_at.desc&limit=1');
      if (!seasons.length) return Response.json({ error: 'No active season' });
      const season = seasons[0];

      // 2. Compute current week
      const start = new Date(season.start_date + 'T00:00:00Z');
      const now = new Date();
      const diffWeeks = Math.floor((now.getTime() - start.getTime()) / (7 * 86400000));
      const currentWeek = Math.max(1, Math.min(diffWeeks + 1, season.week_count));

      // 3. Fetch all data
      const [matches, teams, teamMembers, profiles, playWindows] = await Promise.all([
        supabaseFetch(`matches?season_id=eq.${season.id}&select=*,result:match_results(*),plan:match_plans(*),seats:match_seats(*)`),
        supabaseFetch(`teams?season_id=eq.${season.id}`),
        supabaseFetch(`team_members?select=*,team:teams!inner(season_id)&team.season_id=eq.${season.id}`),
        supabaseFetch('profiles?select=id,name,email,role'),
        supabaseFetch(`play_windows?season_id=eq.${season.id}`),
      ]);

      // 4. Build lookups
      const teamById: Record<string, any> = {};
      for (const t of teams) teamById[t.id] = t;

      const userTeam: Record<string, string> = {};
      const teamCaptains: Record<string, string[]> = {};
      const teamRoster: Record<string, string[]> = {};
      for (const tm of teamMembers) {
        userTeam[tm.user_id] = tm.team_id;
        if (!teamRoster[tm.team_id]) teamRoster[tm.team_id] = [];
        teamRoster[tm.team_id].push(tm.user_id);
        if (tm.team_role === 'captain') {
          if (!teamCaptains[tm.team_id]) teamCaptains[tm.team_id] = [];
          teamCaptains[tm.team_id].push(tm.user_id);
        }
      }

      const profileById: Record<string, any> = {};
      for (const p of profiles) profileById[p.id] = p;

      // 5. Build per-team match data grouped by week
      type MatchInfo = {
        week: number;
        table: number;
        homeTeamId: string;
        awayTeamId: string;
        status: string;
        planWhen: string | null;
        planWhere: string | null;
        homeSeated: string[];
        awaySeated: string[];
      };

      const allMatches: MatchInfo[] = matches.map((m: any) => {
        const plan = Array.isArray(m.plan) ? m.plan[0] : m.plan;
        const result = Array.isArray(m.result) ? m.result[0] : m.result;
        const seats = Array.isArray(m.seats) ? m.seats : (m.seats ? [m.seats] : []);
        return {
          week: m.week,
          table: m.table_num,
          homeTeamId: m.home_team_id,
          awayTeamId: m.away_team_id,
          status: result ? 'final' : m.status || 'open',
          planWhen: plan?.when_text || null,
          planWhere: plan?.where_text || null,
          homeSeated: seats.filter((s: any) => s.side === 'home' && s.user_id).map((s: any) => s.user_id),
          awaySeated: seats.filter((s: any) => s.side === 'away' && s.user_id).map((s: any) => s.user_id),
        };
      });

      // Group matches by team
      const matchesByTeam: Record<string, MatchInfo[]> = {};
      for (const m of allMatches) {
        if (!matchesByTeam[m.homeTeamId]) matchesByTeam[m.homeTeamId] = [];
        if (!matchesByTeam[m.awayTeamId]) matchesByTeam[m.awayTeamId] = [];
        matchesByTeam[m.homeTeamId].push(m);
        matchesByTeam[m.awayTeamId].push(m);
      }

      // 6. Build and send emails
      const sent: { email: string; type: string }[] = [];
      const errors: { email: string; error: string }[] = [];

      let sendCount = 0;
      for (const userId of Object.keys(userTeam)) {
        const profile = profileById[userId];
        if (!profile?.email) continue;
        // Skip test/example emails
        if (profile.email.endsWith('@example.com')) continue;

        const teamId = userTeam[userId];
        const team = teamById[teamId];
        if (!team) continue;

        const isCaptain = (teamCaptains[teamId] || []).includes(userId);
        const firstName = profile.name?.split(' ')[0] || 'Player';
        const teamMatches = (matchesByTeam[teamId] || []).sort((a, b) => a.week - b.week || a.table - b.table);

        // Build per-week matchup info
        const weekMatchups: Record<number, { oppId: string; isHome: boolean; tables: MatchInfo[] }> = {};
        for (const m of teamMatches) {
          if (!weekMatchups[m.week]) {
            weekMatchups[m.week] = {
              oppId: m.homeTeamId === teamId ? m.awayTeamId : m.homeTeamId,
              isHome: m.homeTeamId === teamId,
              tables: [],
            };
          }
          weekMatchups[m.week].tables.push(m);
        }

        let html: string;
        let subject: string;

        if (isCaptain) {
          // ── Captain email ──────────────────────────────
          subject = `ALMA Captain's Check-In — Week ${currentWeek}`;

          // To-do list
          const todos: string[] = [];
          const wk = weekMatchups[currentWeek];
          if (wk) {
            const proposed = wk.tables.filter(t => !!t.planWhen).length;
            const mySeated = wk.tables.reduce((n, t) => {
              const s = wk.isHome ? t.homeSeated : t.awaySeated;
              return n + s.length;
            }, 0);
            const scored = wk.tables.filter(t => t.status === 'final').length;
            const total = wk.tables.length;

            if (wk.isHome) {
              todos.push(todoItem(`Propose match dates for Week ${currentWeek} (${proposed}/${total} done)`, proposed === total));
            }
            todos.push(todoItem(`Seat your players for Week ${currentWeek} (${mySeated}/${total * 2} seated)`, mySeated >= total * 2));
            todos.push(todoItem(`Log scores for Week ${currentWeek} (${scored}/${total} logged)`, scored === total));
          }
          const todo_html = todos.join('');

          // Season-at-a-glance rows
          let season_rows_html = '';
          for (let w = 1; w <= season.week_count; w++) {
            const wm = weekMatchups[w];
            if (!wm) continue;
            const oppName = teamById[wm.oppId]?.short_name || 'TBD';
            const proposed = wm.tables.filter(t => !!t.planWhen).length;
            const mySeated = wm.tables.reduce((n, t) => n + (wm.isHome ? t.homeSeated : t.awaySeated).length, 0);
            const oppSeated = wm.tables.reduce((n, t) => n + (wm.isHome ? t.awaySeated : t.homeSeated).length, 0);
            const total = wm.tables.length;
            const bg = w === currentWeek ? '#edf3eb' : (w % 2 === 0 ? '#f9f9f9' : '#fff');
            const bold = w === currentWeek ? 'font-weight:bold;' : '';
            season_rows_html += `<tr style="background:${bg}">
              <td style="padding:6px 8px;${bold}">${w}${w === currentWeek ? ' ◂' : ''}</td>
              <td style="padding:6px 8px">${wm.isHome ? 'Home' : 'Away'}</td>
              <td style="padding:6px 8px;text-align:left">${oppName}</td>
              <td style="padding:6px 8px">${proposed}/${total}</td>
              <td style="padding:6px 8px">${mySeated}/${total * 2}</td>
              <td style="padding:6px 8px">${oppSeated}/${total * 2}</td>
            </tr>`;
          }

          // Deadline rows
          let deadline_rows_html = '';
          for (let w = currentWeek; w <= Math.min(currentWeek + 3, season.week_count); w++) {
            const wm = weekMatchups[w];
            if (!wm) continue;
            const ws = weekStartDate(season.start_date, w);
            const proposeBy = new Date(ws.getTime() - 14 * 86400000); // 2 weeks before
            const seatBy = new Date(ws.getTime() - 2 * 86400000); // 2 days before
            deadline_rows_html += `<tr style="background:${w % 2 === 0 ? '#f9f9f9' : '#fff'}">
              <td style="padding:6px 8px">${w}</td>
              <td style="padding:6px 8px">${fmtShortDate(proposeBy)}</td>
              <td style="padding:6px 8px">${fmtShortDate(seatBy)}</td>
            </tr>`;
          }

          html = renderCaptainEmail({
            captain_first_name: firstName,
            todo_html,
            season_rows_html,
            deadline_rows_html,
          });
        } else {
          // ── Player email ───────────────────────────────
          subject = `ALMA Player's Check-In — Week ${currentWeek}`;

          // To-do list
          const todos: string[] = [];
          const wk = weekMatchups[currentWeek];
          if (wk) {
            const mySeats = wk.tables.filter(t => {
              const s = wk.isHome ? t.homeSeated : t.awaySeated;
              return s.includes(userId);
            });
            const isSeated = mySeats.length > 0;
            todos.push(todoItem(`Take a seat for Week ${currentWeek}`, isSeated));
            if (isSeated) {
              const hasDate = mySeats.some(t => !!t.planWhen);
              todos.push(todoItem('Check your match date and time', hasDate));
            }
          }
          const todo_html = todos.join('');

          // Match rows — show matches the player is seated in, plus open seats
          let match_rows_html = '';
          for (let w = 1; w <= season.week_count; w++) {
            const wm = weekMatchups[w];
            if (!wm) continue;
            const oppName = teamById[wm.oppId]?.short_name || 'TBD';
            for (const t of wm.tables) {
              const mySeats = wm.isHome ? t.homeSeated : t.awaySeated;
              const isSeated = mySeats.includes(userId);
              const hasOpen = mySeats.length < 2;
              if (!isSeated && !hasOpen && w !== currentWeek) continue; // skip irrelevant rows
              const status = isSeated
                ? (t.status === 'final' ? '✓ Scored' : '✓ Seated')
                : hasOpen ? 'Open seat' : 'Full';
              const statusColor = isSeated ? '#47745c' : hasOpen ? '#204d75' : '#999';
              const bg = w === currentWeek ? '#edf3eb' : (w % 2 === 0 ? '#f9f9f9' : '#fff');
              match_rows_html += `<tr style="background:${bg}">
                <td style="padding:6px 8px">${w}</td>
                <td style="padding:6px 8px">${oppName} (Match ${t.table})</td>
                <td style="padding:6px 8px">${fmtDate(t.planWhen)}</td>
                <td style="padding:6px 8px;color:${statusColor};font-weight:bold">${status}</td>
              </tr>`;
            }
          }

          // Deadline rows
          let deadline_rows_html = '';
          for (let w = currentWeek; w <= Math.min(currentWeek + 3, season.week_count); w++) {
            const wm = weekMatchups[w];
            if (!wm) continue;
            const ws = weekStartDate(season.start_date, w);
            const seatBy = new Date(ws.getTime() - 2 * 86400000);
            deadline_rows_html += `<tr style="background:${w % 2 === 0 ? '#f9f9f9' : '#fff'}">
              <td style="padding:6px 8px">${w}</td>
              <td style="padding:6px 8px">Claim your seat</td>
              <td style="padding:6px 8px">${fmtShortDate(seatBy)}</td>
            </tr>`;
          }

          html = renderPlayerEmail({
            player_first_name: firstName,
            team_name: team.name || team.short_name,
            todo_html,
            match_rows_html,
            deadline_rows_html,
          });
        }

        // Rate limit: pause every 8 emails to stay under 10/sec
        if (sendCount > 0 && sendCount % 8 === 0) {
          await new Promise(r => setTimeout(r, 1100));
        }
        sendCount++;

        // Send via Resend
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'ALMA Mahjong <info@almamahj.com>',
            to: [profile.email],
            subject,
            html,
          }),
        });

        if (res.ok) {
          sent.push({ email: profile.email, type: isCaptain ? 'captain' : 'player' });
        } else {
          const err = await res.text();
          errors.push({ email: profile.email, error: err });
        }
      }

      return Response.json({
        sent: sent.length,
        errors: errors.length,
        week: currentWeek,
        details: { sent, errors },
      });
    } catch (err) {
      return Response.json({ error: (err as Error).message }, { status: 500 });
    }
  },
};

// ── Inlined templates ────────────────────────────────────

const PLAYER_TEMPLATE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALMA Player's Weekly Check-In</title></head><body style="margin:0;padding:0;background:#f4f6f3;font-family:Arial,Helvetica,sans-serif;color:#15375b"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f3"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#fff;border:2px solid #204d75;border-radius:20px"><tr><td align="center" style="padding:26px 24px 6px"><img src="{{logo_url}}" alt="ALMA — Team Up. Mahj On." width="150" style="display:block;width:150px;height:auto;border:0"></td></tr><tr><td align="center" style="padding:8px 28px 22px"><h1 style="font:normal 30px Georgia,serif;color:#173d64;margin:4px 0 10px">Hi {{player_first_name}}!</h1><p style="font:italic 21px Georgia,serif;color:#47745c;margin:0 0 12px">It's time for your weekly ALMA Player's Check-In!</p><p style="font-size:14px;line-height:1.6;margin:0">Here's what's happening with <strong>{{team_name}}</strong> and what you need to do to get ready to Mahj.</p></td></tr><tr><td style="padding:0 22px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf3eb;border-radius:12px"><tr><td style="padding:18px 20px"><h2 style="font-size:17px;letter-spacing:2px;text-align:center;color:#173d64;margin:0 0 12px">YOUR MAHJ TO-DO LIST</h2>{{todo_html}}</td></tr></table></td></tr><tr><td style="padding:0 22px 18px"><h2 style="font-size:17px;letter-spacing:1.5px;text-align:center;color:#173d64;margin:4px 0 12px">YOUR MATCHES AT A GLANCE</h2><table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:12px;text-align:left"><thead><tr style="background:#204d75;color:#fff"><th>Week</th><th>Opponent</th><th>Match Date &amp; Time</th><th>Your Status</th></tr></thead><tbody>{{match_rows_html}}</tbody></table><p style="font-size:12px;color:#64766c;line-height:1.5">Only your own match assignments and available opportunities are shown. Unscheduled matches display "To be announced."</p></td></tr><tr><td style="padding:0 22px 18px"><h2 style="font-size:16px;letter-spacing:1px;color:#173d64;margin:4px 0 10px">IMPORTANT DATES FOR YOU</h2><table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;text-align:left;font-size:13px"><thead><tr style="background:#dce8d9"><th>Week</th><th>What's Due</th><th>Deadline</th></tr></thead><tbody>{{deadline_rows_html}}</tbody></table></td></tr><tr><td style="padding:0 28px 10px"><h2 style="font-size:16px;letter-spacing:1px;color:#173d64;margin:0 0 12px">A FEW FRIENDLY REMINDERS</h2><p style="font-size:13px;line-height:1.6"><strong>Need a seat?</strong> Claim an available match in the ALMA app before the seating deadline.</p><p style="font-size:13px;line-height:1.6"><strong>Already seated?</strong> Double-check your match date, time and location in the app.</p><p style="font-size:13px;line-height:1.6"><strong>Plans changed?</strong> Let your captain know promptly and follow ALMA's substitution procedures.</p></td></tr><tr><td align="center" style="padding:16px 25px 20px"><a href="{{schedule_url}}" style="display:inline-block;background:#204d75;color:#fff;text-decoration:none;padding:15px 22px;border-radius:22px;font-weight:bold;letter-spacing:1px;font-size:13px">VIEW MY MATCHES IN THE ALMA APP</a></td></tr><tr><td align="center" style="padding:0 28px 30px"><p style="font:italic 14px/1.6 Georgia,serif">Thanks for being part of the ALMA community. We can't wait to see you at the tables!</p><img src="{{peacock_url}}" width="75" alt="ALMA peacock" style="display:block;width:75px;height:auto;border:0;margin:12px auto"><p style="font:20px Georgia,serif;color:#47745c;letter-spacing:3px;margin:8px 0">TEAM UP. MAHJ ON!</p><p style="font-size:12px;color:#64766c;margin:12px 0 0">The ALMA Mahjong Team</p></td></tr></table></td></tr></table></body></html>`;

const CAPTAIN_TEMPLATE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALMA Captain's Weekly Check-In</title></head><body style="margin:0;padding:0;background:#f4f6f3;font-family:Arial,Helvetica,sans-serif;color:#15375b"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f3"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#ffffff;border:2px solid #204d75;border-radius:20px"><tr><td align="center" style="padding:28px 25px 8px"><img src="{{logo_url}}" width="150" alt="ALMA — Team Up. Mahj On." style="display:block;width:150px;max-width:100%;height:auto;border:0"></td></tr><tr><td style="padding:8px 28px 18px;text-align:center"><h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.2;margin:4px 0 10px;color:#173d64;font-weight:normal">Hi {{captain_first_name}}!</h1><p style="font-family:Georgia,serif;font-size:21px;font-style:italic;color:#47745c;margin:0 0 10px">It's time for your weekly ALMA Captain's Check-In!</p><p style="font-size:14px;line-height:1.6;margin:0">Let's make sure your team is ready to Mahj! Here's your season snapshot, including match proposals and who's taken their seats.</p></td></tr><tr><td style="padding:0 22px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf3eb;border-radius:12px"><tr><td style="padding:18px 20px"><h2 style="font-size:17px;letter-spacing:2px;text-align:center;margin:0 0 12px;color:#173d64">YOUR MAHJ TO-DO LIST</h2>{{todo_html}}</td></tr></table></td></tr><tr><td style="padding:0 22px 16px"><h2 style="font-size:17px;letter-spacing:1.4px;text-align:center;margin:0 0 12px;color:#173d64">YOUR TEAM'S SEASON AT A GLANCE</h2><table width="100%" cellpadding="7" cellspacing="0" style="border-collapse:collapse;font-size:12px;text-align:center"><thead><tr style="background:#204d75;color:#ffffff"><th>Week</th><th>Home/Away</th><th style="text-align:left">Opponent</th><th>Proposed</th><th>Your Team Seated</th><th>Opponent Seated</th></tr></thead><tbody>{{season_rows_html}}</tbody></table></td></tr><tr><td style="padding:0 22px 18px"><h2 style="font-size:16px;letter-spacing:1px;margin:4px 0 10px;color:#173d64">DON'T MISS THESE DEADLINES!</h2><table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;text-align:left;font-size:13px"><thead><tr style="background:#dce8d9"><th>Week</th><th>Matches Proposed By</th><th>Players Seated By</th></tr></thead><tbody>{{deadline_rows_html}}</tbody></table></td></tr><tr><td style="padding:0 28px 10px"><h2 style="font-size:16px;letter-spacing:1px;margin:0 0 12px;color:#173d64">A FEW FRIENDLY REMINDERS</h2><p style="font-size:13px;line-height:1.5"><strong>Playing at Home?</strong> Your team proposes all three matches at least two weeks in advance. Keep an eye on open seats!</p><p style="font-size:13px;line-height:1.5"><strong>Playing Away?</strong> Once the home team proposes matches, make sure your players claim their seats.</p><p style="font-size:13px;line-height:1.5"><strong>Three Matches. Two Teams. Lots of Mahj!</strong> Let's keep those schedules moving.</p></td></tr><tr><td align="center" style="padding:16px 25px 20px"><a href="{{schedule_url}}" style="display:inline-block;background:#204d75;color:#ffffff;text-decoration:none;padding:15px 22px;border-radius:22px;font-weight:bold;letter-spacing:1px;font-size:13px">CHECK YOUR SCHEDULE IN THE ALMA APP</a></td></tr><tr><td align="center" style="padding:0 28px 30px"><p style="font-family:Georgia,serif;font-style:italic;font-size:14px;line-height:1.6">Thanks for being a captain and keeping your team in the game. We appreciate all you do to make ALMA such a fun community!</p><img src="{{peacock_url}}" width="75" alt="ALMA peacock" style="display:block;width:75px;height:auto;border:0;margin:12px auto"><p style="font-family:Georgia,serif;color:#47745c;letter-spacing:3px;font-size:20px;margin:8px 0">TEAM UP. MAHJ ON!</p><p style="font-size:12px;color:#64766c;margin:12px 0 0">The ALMA Mahjong Team</p></td></tr></table></td></tr></table></body></html>`;
