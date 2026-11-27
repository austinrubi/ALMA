import type { Match, Team } from '../types';

/**
 * Schedule generator for ALMA leagues.
 * - Always 7 regular weeks + 1 playoff week = 8 weeks.
 * - Uses circle method for round-robin pairings (partial if N > 8).
 * - Each team hosts 3 or 4 times across the 7 regular weeks.
 * - 3 tables per matchup.
 * - Playoff: placeholder — top 2 by standings determined at season end.
 */

export interface WeekMatchup {
  home: string;
  away: string;
}

export interface GeneratedSchedule {
  weeks: WeekMatchup[][];
  weekCount: number;
}

const BYE = '__BYE__';
const REGULAR_WEEKS = 7;

/**
 * Generate a schedule: 7 regular rounds + 1 playoff round.
 */
export function generateRoundRobin(teamIds: string[]): GeneratedSchedule {
  if (teamIds.length < 2) {
    throw new Error(`Need at least 2 teams, got ${teamIds.length}`);
  }

  // If odd, add a BYE so everyone pairs each round
  const ids = [...teamIds];
  if (ids.length % 2 !== 0) {
    ids.push(BYE);
  }

  const n = ids.length;
  // Circle method: fix team 0, rotate positions 1..(n-1)
  const rotating = Array.from({ length: n - 1 }, (_, i) => i + 1);

  // Generate all possible rounds (n-1 for a full cycle)
  const allRounds: WeekMatchup[][] = [];

  for (let round = 0; round < n - 1; round++) {
    const matchups: WeekMatchup[] = [];

    // Pair fixed (0) with first in rotating
    if (ids[0] !== BYE && ids[rotating[0]] !== BYE) {
      matchups.push({ home: ids[0], away: ids[rotating[0]] });
    }

    // Pair remaining from outside in
    for (let i = 1; i < Math.ceil(rotating.length / 2) + 1; i++) {
      const j = rotating.length - i;
      if (i >= j) break;
      const h = ids[rotating[i]];
      const a = ids[rotating[j]];
      if (h !== BYE && a !== BYE) {
        matchups.push({ home: h, away: a });
      }
    }

    allRounds.push(matchups);

    // Rotate: move last element to front
    rotating.unshift(rotating.pop()!);
  }

  // Take only the first 7 rounds (or fewer if less available)
  const regularSeason = allRounds.slice(0, Math.min(REGULAR_WEEKS, allRounds.length));

  // Balance home/away: each team should host 3 or 4 of their 7 games
  const balanced = balanceHomeAway(regularSeason, teamIds);

  // Playoff round: TBD — determined by standings after week 7
  const playoffRound: WeekMatchup[] = [
    { home: '__TBD__', away: '__TBD__' },
  ];

  const weekCount = balanced.length + 1;
  return { weeks: [...balanced, playoffRound], weekCount };
}

/**
 * Balance home/away so each team hosts 3 or 4 times across 7 weeks.
 */
function balanceHomeAway(weeks: WeekMatchup[][], teamIds: string[]): WeekMatchup[][] {
  const result = weeks.map(w => w.map(m => ({ ...m })));

  // Count games per team to compute target
  const gameCount = new Map<string, number>();
  teamIds.forEach(id => gameCount.set(id, 0));
  for (const week of result) {
    for (const m of week) {
      gameCount.set(m.home, (gameCount.get(m.home) || 0) + 1);
      gameCount.set(m.away, (gameCount.get(m.away) || 0) + 1);
    }
  }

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

  // Target: each team hosts roughly half their games
  // For 7 games: 3 or 4 home. For fewer (bye weeks): floor(games/2) or ceil.
  const minHome = (id: string) => Math.floor((gameCount.get(id) || 0) / 2);
  const maxHome = (id: string) => Math.ceil((gameCount.get(id) || 0) / 2);

  // First pass: fix teams with too many home games
  for (let pass = 0; pass < 200; pass++) {
    const hc = recount();
    // Find a team that's over max or under min
    let overTeam = '';
    let underTeam = '';
    for (const id of teamIds) {
      const h = hc.get(id) || 0;
      if (h > maxHome(id) && !overTeam) overTeam = id;
      if (h < minHome(id) && !underTeam) underTeam = id;
    }

    if (!overTeam && !underTeam) break;

    // Try to flip a matchup where the over-team is home and opponent is under max
    let flipped = false;
    if (overTeam) {
      for (const week of result) {
        for (const m of week) {
          if (m.home === overTeam && (hc.get(m.away) || 0) < maxHome(m.away)) {
            const tmp = m.home;
            m.home = m.away;
            m.away = tmp;
            flipped = true;
            break;
          }
        }
        if (flipped) break;
      }
    }
    // If no over-team flip worked, try boosting an under-team
    if (!flipped && underTeam) {
      for (const week of result) {
        for (const m of week) {
          if (m.away === underTeam && (hc.get(m.home) || 0) > minHome(m.home)) {
            const tmp = m.home;
            m.home = m.away;
            m.away = tmp;
            flipped = true;
            break;
          }
        }
        if (flipped) break;
      }
    }
    if (!flipped) break;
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
  return { weeks, weekCount: schedule.weekCount };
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
  return { weeks, weekCount: schedule.weekCount };
}
