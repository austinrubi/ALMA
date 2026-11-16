import type { AlmaDB, Person, Team, Match, Season, Division, Announcement, Document, FAQ, PaymentRecord, DuesRecord, PlayWindow } from '../types';

const DIVISIONS: Division[] = [
  { id: 'div-atl', name: 'Atlanta League', region: 'Atlanta' },
];

const PEOPLE: Record<string, Person> = {
  u1:  { id: 'u1', name: 'Margaret Holloway',   initials: 'MH', tile: 'plum', email: 'margaret.holloway@example.com', phone: '(404) 555-0100', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'bone' },
  u2:  { id: 'u2', name: 'Caroline Pritchett',  initials: 'CP', tile: 'orchid', email: 'caroline.pritchett@example.com', phone: '(404) 555-0137', skill: 'Experienced', zip: '30319', area: 'Brookhaven', tint: 'sky' },
  u3:  { id: 'u3', name: 'Eleanor Vance',       initials: 'EV', tile: 'mum', email: 'eleanor.vance@example.com', phone: '(404) 555-0174', skill: 'Experienced', zip: '30327', area: 'Sandy Springs', tint: 'sage' },
  u4:  { id: 'u4', name: 'Beatrice Whitfield',  initials: 'BW', tile: 'bamboo', email: 'beatrice.whitfield@example.com', phone: '(404) 555-0211', skill: 'Experienced', zip: '30338', area: 'Dunwoody', tint: 'cream' },
  u5:  { id: 'u5', name: 'Vivian Locke',        initials: 'VL', tile: 'red', email: 'vivian.locke@example.com', phone: '(404) 555-0248', skill: 'Experienced', zip: '30075', area: 'Roswell', tint: 'sky' },
  u6:  { id: 'u6', name: 'Adelaide Quinn',      initials: 'AQ', tile: 'green', email: 'adelaide.quinn@example.com', phone: '(404) 555-0285', skill: 'Experienced', zip: '30030', area: 'Decatur', tint: 'bone' },
  u7:  { id: 'u7', name: 'Frances Eberhardt',   initials: 'FE', tile: 'flower', email: 'frances.eberhardt@example.com', phone: '(404) 555-0322', skill: 'Experienced', zip: '30307', area: 'Druid Hills', tint: 'sage' },
  u8:  { id: 'u8', name: 'Harriet Compton',     initials: 'HC', tile: 'spring', email: 'harriet.compton@example.com', phone: '(404) 555-0359', skill: 'Experienced', zip: '30306', area: 'Va-Highland', tint: 'cream' },
  u9:  { id: 'u9', name: 'Lillian Marchetti',   initials: 'LM', tile: 'plum', email: 'lillian.marchetti@example.com', phone: '(404) 555-0396', skill: 'Experienced', zip: '30316', area: 'East Atlanta', tint: 'sky' },
  u10: { id: 'u10', name: 'Penelope Strathmore', initials: 'PS', tile: 'orchid', email: 'penelope.strathmore@example.com', phone: '(404) 555-0433', skill: 'Experienced', zip: '30068', area: 'Marietta', tint: 'bone' },
  u11: { id: 'u11', name: 'Cornelia Boatwright', initials: 'CB', tile: 'mum', email: 'cornelia.boatwright@example.com', phone: '(404) 555-0470', skill: 'Experienced', zip: '30307', area: 'Inman Park', tint: 'sage' },
  u12: { id: 'u12', name: 'Augusta Reeves',      initials: 'AR', tile: 'bamboo', email: 'augusta.reeves@example.com', phone: '(404) 555-0507', skill: 'Experienced', zip: '30306', area: 'Morningside', tint: 'cream' },
  u13: { id: 'u13', name: 'Rosalind Tate',       initials: 'RT', tile: 'red', email: 'rosalind.tate@example.com', phone: '(404) 555-0544', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'bone' },
  u14: { id: 'u14', name: 'Mary-Beth Ainsworth', initials: 'MA', tile: 'green', email: 'mary-beth.ainsworth@example.com', phone: '(404) 555-0581', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'sky' },
  u15: { id: 'u15', name: 'Sallie Devereaux',    initials: 'SD', tile: 'flower', email: 'sallie.devereaux@example.com', phone: '(404) 555-0618', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'sage' },
  u16: { id: 'u16', name: 'Tabitha Lockridge',   initials: 'TL', tile: 'spring', email: 'tabitha.lockridge@example.com', phone: '(404) 555-0655', skill: 'Experienced', zip: '30327', area: 'Buckhead', tint: 'cream' },
  u17: { id: 'u17', name: 'Winnie Carmichael',   initials: 'WC', tile: 'plum', email: 'winnie.carmichael@example.com', phone: '(404) 555-0692', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'bone' },
  u18: { id: 'u18', name: 'Edith Calloway',      initials: 'EC', tile: 'orchid', email: 'edith.calloway@example.com', phone: '(404) 555-0729', skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: 'sky' },
  u19: { id: 'u19', name: 'Greta Mossbacher',    initials: 'GM', tile: 'mum', email: 'greta.mossbacher@example.com', phone: '(404) 555-0766', skill: 'Experienced', zip: '30327', area: 'Buckhead', tint: 'sage' },
  u20: { id: 'u20', name: 'Imogen Halliwell',    initials: 'IH', tile: 'bamboo', email: 'imogen.halliwell@example.com', phone: '(404) 555-0803', skill: 'Experienced', zip: '30319', area: 'Brookhaven', tint: 'bone' },
  u21: { id: 'u21', name: 'Josephine Karr',      initials: 'JK', tile: 'red', email: 'josephine.karr@example.com', phone: '(404) 555-0840', skill: 'Experienced', zip: '30319', area: 'Brookhaven', tint: 'sky' },
  u22: { id: 'u22', name: 'Delphine Forrest',    initials: 'DF', tile: 'green', email: 'delphine.forrest@example.com', phone: '(404) 555-0877', skill: 'Experienced', zip: '30319', area: 'Brookhaven', tint: 'sage' },
};

const TEAMS: Team[] = [
  { id: 't1', name: 'Jade Sparrows',    shortName: 'Sparrows',   captains: ['u1','u13'], divisionId: 'div-atl', points: 4980, prev: 2,  home: 'Cherokee Town Club',
    roster: ['u1','u13','u14','u15','u16','u17','u18','u19','u9','u10','u11'] },
  { id: 't2', name: 'Golden Bamboos',   shortName: 'Bamboos',    captains: ['u2','u20'], divisionId: 'div-atl', points: 5210, prev: 1,  home: 'Capital City Country Club',
    roster: ['u2','u20','u21','u22'] },
  { id: 't3', name: 'White Magnolias',  shortName: 'Magnolias',  captains: ['u3'], divisionId: 'div-atl', points: 5090, prev: 1,  home: 'The Cathedral Antique Show Hall',
    roster: ['u3'] },
  { id: 't4', name: 'Red Dragons',      shortName: 'Dragons',    captains: ['u4'], divisionId: 'div-atl', points: 4720, prev: -1, home: 'Dunwoody Country Club',
    roster: ['u4'] },
  { id: 't5', name: 'Silver Cranes',    shortName: 'Cranes',     captains: ['u5'], divisionId: 'div-atl', points: 4460, prev: 0,  home: 'Roswell Garden Club',
    roster: ['u5'] },
  { id: 't6', name: 'Pearl Doves',      shortName: 'Doves',      captains: ['u6'], divisionId: 'div-atl', points: 4210, prev: -1, home: 'Decatur Recreation Center',
    roster: ['u6'] },
  { id: 't7', name: 'Wild Orchids',     shortName: 'Orchids',    captains: ['u7'], divisionId: 'div-atl', points: 3980, prev: 1,  home: 'Druid Hills Golf Club',
    roster: ['u7'] },
  { id: 't8', name: 'Autumn Peonies',   shortName: 'Peonies',    captains: ['u8'], divisionId: 'div-atl', points: 3640, prev: -1, home: 'Frasier Center',
    roster: ['u8'] },
];

// Matches are empty until the admin generates and finalizes the schedule
const MATCHES: Match[] = [];

const ANNOUNCEMENTS: Announcement[] = [
  { id: 'a1', date: '2026-05-13', title: 'East Wind Open registration is open',
    body: 'The mid-season tournament returns to the Cathedral on June 12-14. Reserve your seat - first 64 in.' },
  { id: 'a2', date: '2026-05-11', title: 'Welcome our new members',
    body: 'Yuko and Renata join Marietta this week. Say hello when you see them at the table.' },
];

const DOCUMENTS: Document[] = [
  { id: 'd1', cat: 'Rules',   title: 'Tournament Rulebook · 2026 Season',     pages: 14, role: 'all',     updated: '2026-04-02' },
  { id: 'd2', cat: 'Rules',   title: 'Scoring Conventions',                    pages: 6,  role: 'all',     updated: '2026-04-02' },
  { id: 'd3', cat: 'Captain', title: 'Captain Handbook',                       pages: 22, role: 'captain', updated: '2026-04-10' },
  { id: 'd4', cat: 'Captain', title: 'Availability Email Templates',           pages: 3,  role: 'captain', updated: '2026-04-10' },
  { id: 'd5', cat: 'League',  title: 'Code of Conduct & Hold-Harmless',        pages: 4,  role: 'all',     updated: '2026-03-01' },
  { id: 'd6', cat: 'League',  title: 'Spring 2026 Season Packet',              pages: 18, role: 'all',     updated: '2026-03-25' },
  { id: 'd7', cat: 'League',  title: 'Atlanta League · Member Directory',      pages: 9,  role: 'all',     updated: '2026-05-01' },
  { id: 'd8', cat: 'Rules',   title: 'ALMA Scorecard',                         pages: 1,  role: 'all',     updated: '2026-09-15' },
];

const FAQS: FAQ[] = [
  { id: 'f1', cat: 'Scheduling', q: 'How many matches does my team play each week?',
    a: 'Each team plays 3 matches per week, with 2 players from each team in each match. Each player may participate in no more than 1 match per week.' },
  { id: 'f2', cat: 'Scheduling', q: 'When is the match play window for Atlanta?',
    a: 'In Atlanta, match play takes place on Tuesdays and Fridays between 8:00 AM and 3:00 PM.' },
  { id: 'f3', cat: 'Scheduling', q: 'When will a match be proposed?',
    a: 'The HOME TEAM will propose match times at least two weeks in advance. However, we strongly encourage teams to determine pairings and enter proposals at the beginning of the season.' },
  { id: 'f4', cat: 'Scheduling', q: 'How do we set the day and time of our match?',
    a: 'HOME TEAM steps:\n1. The captain reviews availability and creates the weekly team pairings.\n2. The captain communicates the pairings so each player knows their partner for the week.\n3. Partners agree on the match day, time, and location.\n4. One partner proposes the match in the ALMA app and enters the day, time, and location.\n\nAWAY TEAM steps for accepting matches:\n1. The captain selects the weekly roster based on player availability.\n2. The captain communicates the roster to the team.\n3. Rostered players check the app for match times proposed by the home team.\n4. Each player selects whichever proposed match works best for their schedule.\n\nNote: Teams can play some or all proposed matches at the same time and location, or use three separate times and locations.' },
  { id: 'f5', cat: 'Scheduling', q: "What if my team can't make any of the home team's proposed match times?",
    a: 'If your team cannot fill the slots proposed by the other team, there are five options:\n\n1. Use your one "Mahj-igan" for the season. Invite someone who is not an ALMA member to play for your team that week. Each team gets only one Mahj-igan per season.\n2. Add a player to your roster. Even after using your Mahj-igan, you may add new team members throughout the season.\n3. Contact the other team to ask whether additional times are available or whether they can adjust the proposed times.\n4. Play with three players ("Bob"). If one team can fill only one of its two seats, play continues with Bob. The team with two players receives a +15-point bonus. There is no Charleston under NMJL rules; deal for three players and begin play.\n5. Forfeit the match. The other team is awarded +75 points.' },
  { id: 'f6', cat: 'Scheduling', q: 'What if one of our opponents is late to a match or cancels on us?',
    a: 'For a late cancellation, play continues with Bob: deal for three players, do not Charleston, and award the other team +15 points.\n\nA player is considered late if they arrive 15 minutes after the proposed and accepted match start time. Play begins with Bob. When the fourth player arrives, they may join at the start of the next game. If all four players are present by the final round of play, no additional points are awarded for the earlier uneven table.' },
  { id: 'f7', cat: 'Scoring', q: 'Who logs the score?',
    a: 'One of the HOME team players MUST enter the score before leaving the table. After submission, only the captain can make changes.' },
  { id: 'f8', cat: 'Rules', q: 'What rules does ALMA use?',
    a: '• Match play follows NMJL rules using the standard NMJL card.\n• Another player may call a hand dead in accordance with NMJL rules.\n• Blank tiles are not used during matches.\n• Matches use only 8 jokers and 8 flowers.\n• Each match has 4 games, giving every player the opportunity to be the dealer.' },
  { id: 'f9', cat: 'Rules', q: 'Can I communicate with my partner?',
    a: 'Yes, you can talk and have fun with your partner, but you may not communicate anything that could influence a Mahjong decision. This includes words, groans, head shakes, or knowing looks about draws, discards, or your hand.' },
  { id: 'f10', cat: 'Rules', q: 'What happens if partners do communicate at the table?',
    a: '• First offense: Friendly warning.\n• Second offense in the same game: Formal warning, with a reminder that further disclosure may result in a dead hand.\n• Third offense in the same game: The player\'s hand may be declared dead.\n\nRepeated violations should be reported to almamahj@gmail.com.' },
];

const PAYMENTS_HISTORY: PaymentRecord[] = [
  { id: 'p1', season: 'Spring 2026', amount: 75, method: 'Square', status: 'Paid', date: '2026-03-18' },
  { id: 'p2', season: 'Fall 2025',   amount: 75, method: 'Square', status: 'Paid', date: '2025-09-04' },
  { id: 'p3', season: 'Spring 2025', amount: 75, method: 'Square', status: 'Paid', date: '2025-03-12' },
];

function expandWeeklyAnswers(base: Record<string, Record<string, string>>, weeks = 8): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  const uids = Object.keys(base);
  uids.forEach((uid, ui) => {
    const mine: Record<string, string> = {};
    for (let w = 1; w <= weeks; w++) {
      const slotIds = Object.keys(base[uid]);
      slotIds.forEach((slotId, si) => {
        if (w >= 6 && (ui + si + w) % 4 === 0) return;
        const flip = (ui * 3 + si * 5 + w * 7) % 11 === 0;
        const v = base[uid][slotId];
        mine[`w${w}-${slotId}`] = flip ? (v === 'yes' ? 'no' : 'yes') : v;
      });
    }
    out[uid] = mine;
  });
  return out;
}

const SEASON: Season = {
  id: 'local-season',
  name: 'Spring 2026',
  startDate: '2026-04-28',
  endDate: '2026-06-16',
  weekCount: 8,
  currentWeek: 1,
  fee: 75,
  forfeitPoints: 75,
  weekWinBonus: 50,
  shortHandedBonus: 15,
  proposeByWeeksOut: 2,
  acceptByWeeksOut: 1,
  playWindows: [
    { id: 'pw1', days: [2, 3], start: '09:00', end: '15:00' },
    { id: 'pw2', days: [6],    start: '10:00', end: '14:00' },
  ],
  published: false,
  scheduleFinalized: false,
  awayRoster: {},
  awayAlternates: {},
  slotAvailability: expandWeeklyAnswers({
    u1:  { 'pw1-2': 'yes', 'pw1-3': 'yes', 'pw2-6': 'yes' },
    u2:  { 'pw1-2': 'yes', 'pw1-3': 'no',  'pw2-6': 'yes' },
    u3:  { 'pw1-2': 'no',  'pw1-3': 'yes', 'pw2-6': 'yes' },
    u4:  { 'pw1-2': 'yes', 'pw1-3': 'yes', 'pw2-6': 'no'  },
    u5:  { 'pw1-2': 'yes', 'pw1-3': 'no',  'pw2-6': 'no'  },
    u13: { 'pw1-2': 'yes', 'pw1-3': 'no',  'pw2-6': 'yes' },
    u14: { 'pw1-2': 'no',  'pw1-3': 'yes', 'pw2-6': 'yes' },
    u15: { 'pw1-2': 'yes', 'pw1-3': 'yes', 'pw2-6': 'no'  },
    u16: { 'pw1-2': 'yes', 'pw1-3': 'no',  'pw2-6': 'no'  },
    u17: { 'pw1-2': 'yes', 'pw1-3': 'yes', 'pw2-6': 'yes' },
    u18: { 'pw1-2': 'no',  'pw1-3': 'yes', 'pw2-6': 'yes' },
    u19: { 'pw1-2': 'yes', 'pw1-3': 'yes', 'pw2-6': 'no'  },
  }),
};

// Substitutes — use fixed UUIDs so they persist to Supabase match_seats
PEOPLE['00000000-0000-0000-0000-000000000001'] = { id: '00000000-0000-0000-0000-000000000001', name: 'The Majigan', initials: 'MJ', tile: 'joker', sub: true,
  note: 'Guest player · not a league member', email: '', phone: '', skill: 'Guest', area: '' };
PEOPLE['00000000-0000-0000-0000-000000000002'] = { id: '00000000-0000-0000-0000-000000000002', name: 'Bob', initials: 'B', tile: 'blank', sub: true,
  note: 'Empty seat · three at the table', email: '', phone: '', skill: '-', area: '' };

// Admin account
PEOPLE.admin1 = { id: 'admin1', name: 'ALMA Admin', initials: 'AA', tile: 'flower', email: 'info@almamahj.com', phone: '', skill: '-',
  zip: '', area: '', tint: 'sky', title: 'League administrator' };

const ADMIN_USER   = 'admin1';
const CAPTAIN_USER = 'u1';
const PLAYER_USER  = 'u15';

const TEAM_CODES: Record<string, string> = {
  t1: 'SPAR-4471', t2: 'BAMB-2903', t3: 'MAGN-7714', t4: 'DRAG-5182',
  t5: 'CRAN-6340', t6: 'DOVE-8125', t7: 'ORCH-3097', t8: 'PEON-9256',
};

// Fill rosters to 8 players each
const firstNames = ['Genevieve','Cecilia','Marguerite','Ophelia','Clementine','Rosamund','Theodora','Arabella','Millicent','Prudence','Wilhelmina','Constance','Georgiana','Henrietta','Evangeline','Dorothea','Cordelia','Philippa','Seraphina','Antonia','Isadora','Lavinia','Octavia','Bernadette','Guinevere','Hortense','Josepha','Katharine','Leonora','Matilda','Nadine','Odette'];
const lastNames  = ['Ashford','Berkeley','Chamberlain','Delacroix','Ellsworth','Fairbanks','Grantham','Harrington','Ingram','Kingsley','Ledbetter','Montague','Northcott','Ormsby','Prescott','Radcliffe','Sedgwick','Thornbury','Underwood','Vandergriff','Winthrop','Yardley'];
const tints = ['bone','cream','sky','sage'];

let n = 0;
TEAMS.forEach(team => {
  while (team.roster.length < 8) {
    const id = `${team.id}-f${team.roster.length}`;
    const fn = firstNames[n % firstNames.length];
    const ln = lastNames[(n + team.roster.length) % lastNames.length];
    const tiles = ['plum','orchid','mum','bamboo','red','green','flower','spring'];
    PEOPLE[id] = {
      id, name: `${fn} ${ln}`, initials: (fn[0] + ln[0]).toUpperCase(),
      tile: tiles[n % tiles.length],
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}@example.com`,
      phone: `(404) 555-${String(1000 + n).slice(-4)}`,
      skill: 'Experienced', zip: '30305', area: 'Buckhead', tint: tints[n % tints.length],
    };
    SEASON.slotAvailability[id] = expandWeeklyAnswers({ [id]: {
      'pw1-2': n % 4 === 1 ? 'no' : 'yes', 'pw1-3': n % 3 === 0 ? 'no' : 'yes', 'pw2-6': n % 5 === 2 ? 'no' : 'yes',
    } }, SEASON.weekCount)[id];
    team.roster.push(id);
    n++;
  }
});

// Build dues
const DUES: Record<string, DuesRecord> = {};
const unpaid = ['u19', 'u21', 'u22'];
const manual = ['u8'];
Object.keys(PEOPLE).forEach((id, i) => {
  if (unpaid.includes(id)) { DUES[id] = { status: 'unpaid' }; return; }
  DUES[id] = manual.includes(id)
    ? { status: 'paid', amount: 75, method: 'manual', date: '2026-03-11', ref: 'Cash · recorded by admin' }
    : { status: 'paid', amount: 75, method: 'square', date: `2026-03-${String(4 + (i % 21)).padStart(2, '0')}`, ref: `SQ-${4471 + i * 37}` };
});

export function createInitialDB(): AlmaDB {
  return {
    DIVISIONS,
    PEOPLE: { ...PEOPLE },
    TEAMS: TEAMS.map(tm => ({ ...tm, roster: [...tm.roster] })),
    MATCHES: MATCHES.map(m => ({ ...m, seats: { home: [...m.seats.home], away: [...m.seats.away] } })),
    ANNOUNCEMENTS,
    DOCUMENTS,
    FAQS,
    PAYMENTS_HISTORY,
    DUES: { ...DUES },
    SEASON: {
      ...SEASON,
      playWindows: SEASON.playWindows.map(w => ({ ...w, days: [...w.days] })),
      slotAvailability: Object.fromEntries(
        Object.entries(SEASON.slotAvailability).map(([k, v]) => [k, { ...v }])
      ),
    },
    CURRENT_USER: CAPTAIN_USER,
    TEAM_CODES: { ...TEAM_CODES },
    ADMIN_USER,
    CAPTAIN_USER,
    PLAYER_USER,
    SUBSTITUTES: ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'],
  };
}
