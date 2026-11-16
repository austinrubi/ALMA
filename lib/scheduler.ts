import type { Match, Team } from '../types';

/**
 * Round-robin schedule for exactly 8 teams over 8 weeks.
 * - Weeks 1–7: full round-robin (each team plays every other team once)
 * - Week 8 (Playoffs): top 2 teams by standings face off
 * - 3 tables per matchup
 *
 * Uses the "circle method": fix team 0, rotate the rest.
 * 7 rounds cover all unique pairings. Week 8 is left as a placeholder
 * and resolved at finalization time based on standings.
 */

export interface WeekMatchup {
  home: string;   // team id
  away: string;   // team id
}

export interface GeneratedSchedule {
  weeks: WeekMatchup[][];  // weeks[weekIndex] = array of 4 matchups
}

/**
 * Generate a balanced round-robin schedule for 8 teams.
 * Weeks 1–7: full round-robin. Week 8: playoff placeholder (top 2 TBD).
 */
export function generateRoundRobin(teamIds: string[]): GeneratedSchedule {
  if (teamIds.length !== 8) {
    throw new Error(`Expected exactly 8 teams, got ${teamIds.length}`);
  }

  const n = teamIds.length;
  // Circle method: fix team 0, rotate positions 1-7
  const fixed = 0;
  const rotating = Array.from({ length: n - 1 }, (_, i) => i + 1);

  const rounds: WeekMatchup[][] = [];

  for (let round = 0; round < n - 1; round++) {
    const matchups: WeekMatchup[] = [];
    // Pair fixed with first in rotating array
    matchups.push({ home: teamIds[fixed], away: teamIds[rotating[0]] });

    // Pair remaining from outside in: indices 1..6 → (1,6), (2,5), (3,4)
    const half = rotating.length;  // 7
    for (let i = 1; i < Math.ceil(half / 2) + 1; i++) {
      const j = half - i;  // mirror index
      if (i >= j) break;   // don't pair same index
      matchups.push({ home: teamIds[rotating[i]], away: teamIds[rotating[j]] });
    }

    rounds.push(matchups);

    // Rotate: move last element to front
    rotating.unshift(rotating.pop()!);
  }

  // We now have 7 rounds covering all unique pairings.
  // Week 8 (Playoffs): placeholder using first two teams.
  // The actual playoff matchup is determined by standings at the end of week 7.
  // For preview purposes, use the first two team IDs.
  const playoffRound: WeekMatchup[] = [
    { home: teamIds[0], away: teamIds[1] },
  ];
  rounds.push(playoffRound);

  // Balance home/away for weeks 1-7 only (playoff is separate)
  const regularSeason = balanceHomeAway(rounds.slice(0, 7), teamIds);
  return { weeks: [...regularSeason, playoffRound] };
}

/**
 * Adjust home/away assignments to be as balanced as possible.
 * With 7 weeks, perfect balance isn't possible (3.5 each), so we aim for
 * each team hosting 3 or 4 times.
 *
 * Strategy: flip matchups where the home team has too many homes
 * until no team hosts more than ceil(weeks/2) times.
 */
function balanceHomeAway(weeks: WeekMatchup[][], teamIds: string[]): WeekMatchup[][] {
  const result = weeks.map(w => w.map(m => ({ ...m })));
  const target = Math.ceil(weeks.length / 2); // 4 for 7 weeks

  const recount = () => {
    const hc = new Map<string, number>();
    teamIds.forEach(id => hc.set(id, 0));
    for (const week of result) {
      for (const m of week) {
        hc.set(m.home, (hc.get(m.home) || 0) + 1);
      }
    }
    return hc;
  };

  for (let pass = 0; pass < 20; pass++) {
    const hc = recount();
    let balanced = true;
    for (const id of teamIds) {
      if (hc.get(id) !== target) { balanced = false; break; }
    }
    if (balanced) break;

    // Find the team with the most excess home games
    let worstTeam = '';
    let worstExcess = 0;
    for (const id of teamIds) {
      const excess = (hc.get(id) || 0) - target;
      if (excess > worstExcess) { worstExcess = excess; worstTeam = id; }
    }
    if (!worstTeam) break;

    // Find a matchup where worstTeam is home and the opponent has fewer than target homes
    let flipped = false;
    for (const week of result) {
      for (const m of week) {
        if (m.home === worstTeam && (hc.get(m.away) || 0) < target) {
          const tmp = m.home;
          m.home = m.away;
          m.away = tmp;
          flipped = true;
          break;
        }
      }
      if (flipped) break;
    }
    if (!flipped) break; // can't improve further
  }

  return result;
}

/**
 * Convert a generated schedule into Match objects.
 */
export function scheduleToMatches(schedule: GeneratedSchedule): Match[] {
  const matches: Match[] = [];
  let mid = 1;

  for (let w = 0; w < schedule.weeks.length; w++) {
    const week = w + 1;
    for (const matchup of schedule.weeks[w]) {
      for (let table = 1; table <= 3; table++) {
        matches.push({
          id: `m${mid++}`,
          week,
          table,
          type: 'tournament',
          home: matchup.home,
          away: matchup.away,
          seats: { home: [null, null], away: [null, null] },
          status: 'open',
          result: null,
        });
      }
    }
  }

  return matches;
}

/**
 * Swap two matchups in the schedule preview.
 * weekA/matchIdxA <-> weekB/matchIdxB
 */
export function swapMatchups(
  schedule: GeneratedSchedule,
  weekA: number,
  matchIdxA: number,
  weekB: number,
  matchIdxB: number,
): GeneratedSchedule {
  const weeks = schedule.weeks.map(w => w.map(m => ({ ...m })));
  const tmp = weeks[weekA][matchIdxA];
  weeks[weekA][matchIdxA] = weeks[weekB][matchIdxB];
  weeks[weekB][matchIdxB] = tmp;
  return { weeks };
}

/**
 * Flip home/away for a specific matchup.
 */
export function flipHomeAway(
  schedule: GeneratedSchedule,
  weekIdx: number,
  matchIdx: number,
): GeneratedSchedule {
  const weeks = schedule.weeks.map(w => w.map(m => ({ ...m })));
  const m = weeks[weekIdx][matchIdx];
  const tmp = m.home;
  m.home = m.away;
  m.away = tmp;
  return { weeks };
}
