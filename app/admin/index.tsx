import React, { useState } from 'react';
import { View, ScrollView, Text, TouchableOpacity, Pressable, TextInput, Modal, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Q from '../../lib/supabase-queries';
import { supabase } from '../../lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme, ALMA_FONTS , fs } from '../../lib/theme';
import { useApp } from '../../lib/AppContext';
import { captainIdsOf, isCaptainOf, MAX_CAPTAINS } from '../../lib/roles';
import { playWindowsOf, describeWindow, fmtTime12, toMin, DOW_SHORT, DOW_ABBR } from '../../lib/availability';
import { Segmented } from '../../components/Segmented';
import { SectionLabel } from '../../components/SectionLabel';
import { Header } from '../../components/Header';
import { Field } from '../../components/Field';
import { Card, Eyebrow, DisplayCaps, SerifTitle, Chip, Avatar, RuleDivider, Watercolor, Icon, Button } from '../../components/ui';
import { flipHomeAway, type GeneratedSchedule } from '../../lib/scheduler';

export default function AdminConsole() {
  const T = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { app, db, role } = useApp();
  const isSuperAdmin = db.IS_SUPERADMIN;

  // Route guard: only admins and superadmins can access this screen
  if (role !== 'admin' && role !== 'superadmin') {
    router.replace('/(tabs)');
    return null;
  }
  const [tab, setTab] = useState(isSuperAdmin ? 'leagues' : 'season');
  const leagueName = db.LEAGUE?.name || 'League Admin';

  return (
    <View style={{ flex: 1, backgroundColor: T.appBg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), letterSpacing: 1.5, textTransform: 'uppercase', color: T.inkSoft }}>{isSuperAdmin ? 'ALMA Super Admin' : leagueName}</Text>
          <TouchableOpacity onPress={async () => { await app.signOut(); router.replace('/(auth)/sign-in'); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10 }}>
            <Icon name="arrowRight" size={15} color={T.inkSoft} />
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(13), color: T.inkSoft }}>Sign out</Text>
          </TouchableOpacity>
        </View>
        {!isSuperAdmin && (
          <Segmented fullWidth value={tab} onChange={setTab} options={[
            { value: 'season', label: 'Season' },
            { value: 'codes', label: 'Team codes' },
            { value: 'users', label: 'Users' },
          ]} />
        )}
      </View>
      {!isSuperAdmin && tab === 'season' && <SeasonSetup />}
      {!isSuperAdmin && tab === 'codes' && <TeamCodes />}
      {!isSuperAdmin && tab === 'users' && <UsersByTeam />}
      {tab === 'leagues' && isSuperAdmin && <LeagueManager />}
    </View>
  );
}

// ─── Weekly Push Button ───────────────────────────────────────────────────────

function WeeklyPushButton() {
  const T = useTheme();
  const { session } = useApp();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent?: number; error?: string } | null>(null);

  const send = async () => {
    setSending(true);
    setResult(null);
    try {
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/send-weekly-push`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
            'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
          },
          body: '{}',
        }
      );
      const data = await res.json();
      setResult(data);
    } catch (err: any) {
      setResult({ error: err.message });
    }
    setSending(false);
  };

  return (
    <View style={{ marginTop: 22 }}>
      <SectionLabel>Notifications</SectionLabel>
      <Card style={{ marginTop: 12, padding: 16 }}>
        <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, lineHeight: 21 }}>
          Send a push notification to all players and captains with their weekly match details and outstanding items.
        </Text>
        {result && (
          <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name={result.error ? 'warn' : 'check'} size={14} color={result.error ? '#A0524A' : T.brand} />
            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: result.error ? '#A0524A' : T.accent }}>
              {result.error || `Sent ${result.sent} notification${result.sent === 1 ? '' : 's'}`}
            </Text>
          </View>
        )}
        <View style={{ marginTop: 12 }}>
          <Button variant="primary" fullWidth disabled={sending} onPress={send}>
            <Icon name="sparkle" size={16} color={T.inkOnDeep} />
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>
              {sending ? 'Sending\u2026' : 'Send weekly notifications'}
            </Text>
          </Button>
        </View>
      </Card>
    </View>
  );
}

// ─── Schedule Builder ─────────────────────────────────────────────────────────

function ScheduleBuilder({ app, db }: { app: any; db: any }) {
  const T = useTheme();
  const [schedule, setSchedule] = useState<GeneratedSchedule | null>(null);
  // Selected team: { week, matchIdx, side: 'home'|'away' }
  const [selected, setSelected] = useState<{ week: number; idx: number; side: 'home' | 'away' } | null>(null);

  const teamName = (id: string) => id === '__TBD__' ? 'TBD' : (db.TEAMS.find((t: any) => t.id === id)?.shortName || id);

  const generate = () => {
    const s = app.generateSchedule();
    setSchedule(s);
    setSelected(null);
  };

  const finalize = () => {
    if (schedule) {
      app.finalizeSchedule(schedule);
    }
  };

  const handleTeamPress = (weekIdx: number, matchIdx: number, side: 'home' | 'away') => {
    if (!selected) {
      setSelected({ week: weekIdx, idx: matchIdx, side });
      return;
    }
    // Tapped the same team — deselect
    if (selected.week === weekIdx && selected.idx === matchIdx && selected.side === side) {
      setSelected(null);
      return;
    }
    // Swap the two teams across the entire schedule
    if (schedule) {
      const teamA = schedule.weeks[selected.week][selected.idx][selected.side];
      const teamB = schedule.weeks[weekIdx][matchIdx][side];
      if (teamA === teamB) { setSelected(null); return; }

      const weeks = schedule.weeks.map(w => w.map(m => {
        const copy = { ...m };
        // Swap every occurrence of teamA and teamB
        if (copy.home === teamA) copy.home = teamB;
        else if (copy.home === teamB) copy.home = teamA;
        if (copy.away === teamA) copy.away = teamB;
        else if (copy.away === teamB) copy.away = teamA;
        return copy;
      }));
      setSchedule({ weeks });
    }
    setSelected(null);
  };

  const isTeamSelected = (weekIdx: number, matchIdx: number, side: 'home' | 'away') => {
    return selected?.week === weekIdx && selected?.idx === matchIdx && selected?.side === side;
  };

  if (!schedule) {
    return (
      <View style={{ marginTop: 22 }}>
        <SectionLabel>Schedule</SectionLabel>
        <Card style={{ marginTop: 12, padding: 18, alignItems: 'center' }}>
          <View style={{ width: 46, height: 46, borderRadius: 999, backgroundColor: T.surfaceAlt, borderWidth: 1, borderColor: T.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="calendar" size={20} color={T.inkSoft} />
          </View>
          <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14.5), color: T.inkSoft, textAlign: 'center', marginTop: 12, lineHeight: 22 }}>
            All teams are registered. Generate the season schedule to assign matchups for each week.
          </Text>
          <View style={{ marginTop: 16, width: '100%' }}>
            <Button variant="primary" fullWidth onPress={generate}>
              <Icon name="calendar" size={16} color={T.inkOnDeep} />
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Generate schedule</Text>
            </Button>
          </View>
        </Card>
      </View>
    );
  }

  // Highlight the selected team id across the whole schedule
  const selectedTeamId = selected
    ? schedule.weeks[selected.week][selected.idx][selected.side]
    : null;

  return (
    <View style={{ marginTop: 22 }}>
      <SectionLabel action={
        <TouchableOpacity onPress={generate}>
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 1.2, textTransform: 'uppercase', color: T.brand }}>Regenerate</Text>
        </TouchableOpacity>
      }>Schedule preview</SectionLabel>

      <Card variant="quiet" style={{ marginTop: 12, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Icon name="info" size={18} color={T.inkSoft} />
        <Text style={{ flex: 1, fontFamily: ALMA_FONTS.serif, fontSize: fs(13), color: T.inkSoft, lineHeight: 19 }}>
          Tap a team name to select it, then tap any other team to swap them throughout the schedule.
        </Text>
      </Card>

      {schedule.weeks.map((week, wi) => (
        <View key={wi} style={{ marginTop: 14 }}>
          <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(12), letterSpacing: 2, textTransform: 'uppercase', color: T.ink, marginBottom: 8 }}>
            {wi === schedule.weeks.length - 1 ? 'Playoffs' : `Week ${wi + 1}`}
          </Text>
          <View style={{ gap: 6 }}>
            {week.map((m, mi) => {
              const isTbd = m.home === '__TBD__' || m.away === '__TBD__';
              return (
              <View key={mi} style={{
                flexDirection: 'row', alignItems: 'center',
                borderRadius: 10, backgroundColor: T.surface,
                borderWidth: 1, borderColor: isTbd ? T.borderStrong : T.border,
                overflow: 'hidden',
              }}>
                {isTbd ? (
                  <View style={{ flex: 1, padding: 14, alignItems: 'center' }}>
                    <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(14), color: T.inkSoft }}>
                      Top 2 teams by points after Week 7
                    </Text>
                  </View>
                ) : (
                  <>
                    <TeamButton
                      label={teamName(m.home)} sub="Home"
                      isSelected={isTeamSelected(wi, mi, 'home')}
                      isHighlighted={selectedTeamId === m.home && !isTeamSelected(wi, mi, 'home')}
                      onPress={() => handleTeamPress(wi, mi, 'home')}
                      align="left" T={T}
                    />
                    <Text style={{
                      fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(12),
                      color: T.inkMute, paddingHorizontal: 2,
                    }}>vs.</Text>
                    <TeamButton
                      label={teamName(m.away)} sub="Away"
                      isSelected={isTeamSelected(wi, mi, 'away')}
                      isHighlighted={selectedTeamId === m.away && !isTeamSelected(wi, mi, 'away')}
                      onPress={() => handleTeamPress(wi, mi, 'away')}
                      align="right" T={T}
                    />
                  </>
                )}
              </View>
              );
            })}
          </View>
        </View>
      ))}

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 22 }}>
        <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => { setSchedule(null); setSelected(null); }}>
          <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Cancel</Text>
        </Button>
        <Button variant="primary" fullWidth style={{ flex: 1 }} onPress={finalize}>
          <Icon name="check" size={16} color={T.inkOnDeep} />
          <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Finalize schedule</Text>
        </Button>
      </View>
    </View>
  );
}

function TeamButton({ label, sub, isSelected, isHighlighted, onPress, align, T }: {
  label: string; sub: string; isSelected: boolean; isHighlighted: boolean;
  onPress: () => void; align: 'left' | 'right'; T: any;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        flex: 1, padding: 10,
        backgroundColor: isSelected ? T.brand : isHighlighted ? 'rgba(75,142,122,0.12)' : 'transparent',
        alignItems: align === 'right' ? 'flex-end' : 'flex-start',
      }}>
      <Text style={{
        fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(13.5),
        color: isSelected ? T.inkOnDeep : T.ink,
      }}>
        {label}
      </Text>
      <Text style={{
        fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1.2, textTransform: 'uppercase',
        color: isSelected ? 'rgba(239,234,217,0.7)' : T.inkMute, marginTop: 1,
      }}>{sub}</Text>
    </TouchableOpacity>
  );
}

// ─── Schedule Overview (post-finalization) ────────────────────────────────────

function ScheduleOverview({ db }: { db: any }) {
  const T = useTheme();
  const [expandedWeek, setExpandedWeek] = useState<number | null>(null);
  const [expandedMatchup, setExpandedMatchup] = useState<string | null>(null);

  const teamName = (id: string) => id === '__TBD__' ? 'TBD' : (db.TEAMS.find((t: any) => t.id === id)?.shortName || id);

  // Group matches by week, then by matchup (home+away pair)
  const weeks: Record<number, { home: string; away: string; tables: any[] }[]> = {};
  for (const m of db.MATCHES) {
    if (!weeks[m.week]) weeks[m.week] = [];
    const key = `${m.home}-${m.away}`;
    let matchup = weeks[m.week].find((mu: any) => `${mu.home}-${mu.away}` === key);
    if (!matchup) {
      matchup = { home: m.home, away: m.away, tables: [] };
      weeks[m.week].push(matchup);
    }
    matchup.tables.push(m);
  }

  const weekNums = Object.keys(weeks).map(Number).sort((a, b) => a - b);

  return (
    <View style={{ marginTop: 22 }}>
      <SectionLabel action={<Chip variant="success">
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), letterSpacing: 1.6, color: '#466357' }}>Live</Text>
      </Chip>}>Schedule</SectionLabel>

      {weekNums.map(w => {
        const matchups = weeks[w];
        const expanded = expandedWeek === w;
        const scored = matchups.every(mu => mu.tables.every((t: any) => t.status === 'final'));
        const partial = matchups.some(mu => mu.tables.some((t: any) => t.status === 'final'));

        return (
          <View key={w} style={{ marginTop: 10 }}>
            <TouchableOpacity
              onPress={() => setExpandedWeek(expanded ? null : w)}
              activeOpacity={0.7}
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                padding: 12, backgroundColor: T.surface,
                borderWidth: 1, borderColor: T.border,
                borderRadius: expanded ? 0 : 10,
                borderTopLeftRadius: 10, borderTopRightRadius: 10,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(13), letterSpacing: 2, color: T.ink }}>
                  Week {w}
                </Text>
                {scored && <Icon name="check" size={14} color={T.brand} />}
                {!scored && partial && <Chip variant="warn"><Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1, color: '#7E6537' }}>In progress</Text></Chip>}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft }}>
                  {matchups.length} matchups
                </Text>
                <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={16} color={T.inkSoft} />
              </View>
            </TouchableOpacity>

            {expanded && (
              <View style={{
                backgroundColor: T.surface, borderWidth: 1, borderTopWidth: 0, borderColor: T.border,
                borderBottomLeftRadius: 10, borderBottomRightRadius: 10,
                padding: 12, gap: 8,
              }}>
                {matchups.map((mu, mi) => {
                  const muKey = `${w}-${mi}`;
                  const muExpanded = expandedMatchup === muKey;
                  const allFinal = mu.tables.every((t: any) => t.status === 'final');
                  const homeTotal = mu.tables.reduce((s: number, t: any) => s + (t.result?.home || 0), 0);
                  const awayTotal = mu.tables.reduce((s: number, t: any) => s + (t.result?.away || 0), 0);
                  const seatedCount = mu.tables.reduce((s: number, t: any) => {
                    const h = (t.seats?.home || []).filter(Boolean).length;
                    const a = (t.seats?.away || []).filter(Boolean).length;
                    return s + h + a;
                  }, 0);
                  const totalSeats = mu.tables.length * 4;

                  return (
                    <View key={mi}>
                      <TouchableOpacity onPress={() => setExpandedMatchup(muExpanded ? null : muKey)} activeOpacity={0.7}
                        style={{ padding: 10, backgroundColor: T.surfaceAlt, borderRadius: muExpanded ? 0 : 8, borderTopLeftRadius: 8, borderTopRightRadius: 8, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(14), color: T.ink }}>
                              {teamName(mu.home)}
                            </Text>
                            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1, color: T.inkMute, textTransform: 'uppercase' }}>Home</Text>
                          </View>
                          <View style={{ alignItems: 'center', paddingHorizontal: 10 }}>
                            {allFinal ? (
                              <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(16), color: T.ink }}>
                                {homeTotal} – {awayTotal}
                              </Text>
                            ) : (
                              <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(12), color: T.inkMute }}>vs.</Text>
                            )}
                          </View>
                          <View style={{ flex: 1, alignItems: 'flex-end' }}>
                            <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(14), color: T.ink }}>
                              {teamName(mu.away)}
                            </Text>
                            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1, color: T.inkMute, textTransform: 'uppercase' }}>Away</Text>
                          </View>
                        </View>
                        {!muExpanded && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), color: seatedCount === totalSeats ? T.accent : T.inkMute }}>
                              {seatedCount}/{totalSeats} seats filled
                            </Text>
                            <Icon name="chevronDown" size={12} color={T.inkMute} />
                          </View>
                        )}
                      </TouchableOpacity>
                      {muExpanded && (
                        <View style={{ backgroundColor: T.surfaceAlt, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, paddingHorizontal: 10, paddingBottom: 10, gap: 6 }}>
                          {mu.tables.sort((a: any, b: any) => a.table - b.table).map((t: any) => {
                            const homeSeats = [0, 1].map(i => (t.seats?.home || [])[i] || null);
                            const awaySeats = [0, 1].map(i => (t.seats?.away || [])[i] || null);
                            const seatName = (uid: string | null) => {
                              if (!uid) return 'Empty';
                              const p = db.PEOPLE[uid];
                              return p ? (p.sub ? p.name : p.name.split(' ')[0]) : '?';
                            };
                            return (
                              <View key={t.id} style={{ backgroundColor: T.surface, borderRadius: 6, padding: 8 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1.2, color: T.inkMute, textTransform: 'uppercase' }}>
                                    Table {t.table}
                                  </Text>
                                  {t.status === 'final' && t.result && (
                                    <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(11), color: T.ink }}>{t.result.home}–{t.result.away}</Text>
                                  )}
                                  {t.status !== 'final' && (
                                    <Chip variant={homeSeats.every(Boolean) && awaySeats.every(Boolean) ? 'success' : 'warn'}>
                                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8), letterSpacing: 1, color: homeSeats.every(Boolean) && awaySeats.every(Boolean) ? '#466357' : '#7E6537' }}>
                                        {homeSeats.every(Boolean) && awaySeats.every(Boolean) ? 'Full' : 'Open'}
                                      </Text>
                                    </Chip>
                                  )}
                                </View>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8), letterSpacing: 1, color: T.inkMute, textTransform: 'uppercase', marginBottom: 3 }}>{teamName(mu.home)}</Text>
                                    {homeSeats.map((uid, i) => (
                                      <Text key={i} style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(12), color: uid ? T.ink : T.inkMute, lineHeight: 18 }}>
                                        {seatName(uid)}
                                      </Text>
                                    ))}
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8), letterSpacing: 1, color: T.inkMute, textTransform: 'uppercase', marginBottom: 3 }}>{teamName(mu.away)}</Text>
                                    {awaySeats.map((uid, i) => (
                                      <Text key={i} style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(12), color: uid ? T.ink : T.inkMute, lineHeight: 18 }}>
                                        {seatName(uid)}
                                      </Text>
                                    ))}
                                  </View>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ─── Season Setup ────────────────────────────────────────────────────────────

function SeasonSetup() {
  const T = useTheme();
  const { db, app } = useApp();
  const S = db.SEASON;
  const [phase, setPhase] = useState<'idle' | 'wizard' | 'live'>(S.published ? 'live' : 'idle');
  const [step, setStep] = useState(1);
  const [seasonName, setSeasonName] = useState(S.name || '');
  const [startDate, setStartDate] = useState(S.startDate || '');
  const [showConfirm, setShowConfirm] = useState(false);
  const [skipWeeks, setSkipWeeks] = useState<string[]>(S.skipWeeks || []);
  const [windows, setWindows] = useState(() =>
    (playWindowsOf(db).length ? playWindowsOf(db) : [{ id: 'pw1', days: [2, 3], start: '09:00', end: '15:00' }])
      .map(w => ({ ...w, days: [...w.days] }))
  );

  const nameValid = seasonName.trim().length > 0 && startDate.length > 0;
  const windowsValid = windows.length > 0 && windows.every(w => w.days.length > 0 && toMin(w.start) < toMin(w.end));
  const teamCount = db.TEAMS.length;

  const generate = () => {
    // Always 7 regular weeks + 1 playoff = 8 weeks
    app.publishSeason({ windows, name: seasonName.trim(), startDate, weekCount: 8, skipWeeks });
    setPhase('live');
  };

  if (phase === 'idle') {
    return (
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Eyebrow>Calendar</Eyebrow>
        <SerifTitle size={24} italic style={{ marginTop: 6 }}>No season on the calendar.</SerifTitle>
        <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 6, lineHeight: 21 }}>
          A season runs eight weeks. Setting one up takes two steps: name it and pick the opening week, then set the play windows.
        </Text>
        <Card variant="tinted" style={{ marginTop: 18, padding: 22, alignItems: 'center' }}>
          <View style={{ width: 46, height: 46, borderRadius: 999, backgroundColor: T.surface, borderWidth: 1, borderColor: T.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="calendar" size={20} color={T.inkSoft} />
          </View>
          <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(15), color: T.inkSoft, marginTop: 12, textAlign: 'center', lineHeight: 22 }}>
            {db.TEAMS.length} teams · three tables per matchup
          </Text>
          <View style={{ marginTop: 16, width: '100%' }}>
            <Button variant="primary" fullWidth onPress={() => { setStep(1); setPhase('wizard'); }}>
              <Icon name="plus" size={16} color={T.inkOnDeep} />
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Create new season</Text>
            </Button>
          </View>
        </Card>
      </ScrollView>
    );
  }

  if (phase === 'wizard') {
    return (
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {/* Progress */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.accent }}>
            New season · Step {step} of 2
          </Text>
          <View style={{ flex: 1, height: 1, backgroundColor: T.border }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          {[1, 2].map(n => (
            <View key={n} style={{ flex: 1, height: 4, borderRadius: 999, backgroundColor: n <= step ? T.brand : T.borderStrong }} />
          ))}
        </View>

        {step === 1 ? (
          <View style={{ marginTop: 14 }}>
            <SerifTitle size={23} italic>Name it and pick the opening week.</SerifTitle>
            <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 6, lineHeight: 21 }}>
              The remaining seven weeks roll out from there on a seven-day cadence.
            </Text>
            <Card style={{ marginTop: 16, padding: 16, gap: 16 }}>
              <Field label="Season name" value={seasonName} onChange={setSeasonName} placeholder="Winter 2027" />
              <StartDatePicker value={startDate} onChange={setStartDate} weekCount={8} skipWeeks={skipWeeks} />
            </Card>
            {startDate ? (
              <SkipWeeksPicker startDate={startDate} weekCount={8} skipWeeks={skipWeeks} onChange={setSkipWeeks} />
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
              <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => setPhase('idle')}>
                <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Cancel</Text>
              </Button>
              <Button variant="primary" fullWidth style={{ flex: 1 }} disabled={!nameValid} onPress={() => setStep(2)}>
                <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Continue</Text>
                <Icon name="chevronRight" size={15} color={T.inkOnDeep} />
              </Button>
            </View>
          </View>
        ) : (
          <View style={{ marginTop: 14 }}>
            <SerifTitle size={23} italic>When may tables be played?</SerifTitle>
            <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 6, lineHeight: 21 }}>
              Set the weekly days and hours open for play. Every member answers these yes or no for each of the eight weeks.
            </Text>
            <View style={{ gap: 12, marginTop: 14 }}>
              {windows.map((w, i) => (
                <PlayWindowCard key={w.id} w={w} i={i} windows={windows}
                  onPatch={(next) => setWindows(windows.map((ww, k) => k === i ? { ...ww, ...next } : ww))}
                  onRemove={() => setWindows(windows.filter((_, k) => k !== i))} />
              ))}
            </View>
            {windows.length < 3 && (
              <View style={{ marginTop: 12 }}>
                <Button variant="secondary" fullWidth onPress={() => setWindows([...windows, { id: `w${Date.now()}`, days: [4], start: '18:00', end: '21:00' }])}>
                  <Icon name="plus" size={15} color={T.ink} />
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Add another window</Text>
                </Button>
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
              <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => setStep(1)}>
                <Icon name="chevronLeft" size={15} color={T.ink} />
                <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Back</Text>
              </Button>
              <Button variant="primary" fullWidth style={{ flex: 1 }} disabled={!windowsValid} onPress={() => setShowConfirm(true)}>
                <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Publish season</Text>
              </Button>
            </View>
          </View>
        )}

        {/* Confirmation modal */}
        {showConfirm && (
          <Modal visible transparent animationType="slide" onRequestClose={() => setShowConfirm(false)}>
            <TouchableOpacity activeOpacity={1} onPress={() => setShowConfirm(false)}
              style={{ flex: 1, backgroundColor: 'rgba(15,34,48,0.55)', justifyContent: 'flex-end' }}>
              <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{
                backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
                paddingHorizontal: 22, paddingTop: 20, paddingBottom: 40,
              }}>
                <View style={{ width: 36, height: 4, borderRadius: 999, backgroundColor: T.borderStrong, alignSelf: 'center', marginBottom: 18 }} />
                <SerifTitle size={22} italic>Publish this season?</SerifTitle>
                <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 8, lineHeight: 21 }}>
                  Once a season is published it cannot be reset or changed until it finishes. Play windows, start date, and season name will be locked in.
                </Text>
                <Card variant="tinted" style={{ marginTop: 14, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <Icon name="warn" size={16} color="#A0524A" />
                  <Text style={{ flex: 1, fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: '#A0524A', lineHeight: 18 }}>
                    This action cannot be undone from the app. Make sure all details are correct before proceeding.
                  </Text>
                </Card>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
                  <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => setShowConfirm(false)}>
                    <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Go back</Text>
                  </Button>
                  <Button variant="primary" fullWidth style={{ flex: 1 }} onPress={() => { setShowConfirm(false); generate(); }}>
                    <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>Publish season</Text>
                  </Button>
                </View>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>
        )}
      </ScrollView>
    );
  }

  // Live season
  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Eyebrow>Season</Eyebrow>
      <SerifTitle size={24} italic style={{ marginTop: 6 }}>{S.name || seasonName}</SerifTitle>

      <Card variant="tinted" style={{ marginTop: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="check" size={16} color={T.brand} />
        <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft }}>
          Season published · {S.weekCount} weeks
        </Text>
      </Card>

      {/* Play windows */}
      <Card variant="quiet" style={{ marginTop: 12, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Icon name="clock" size={18} color={T.inkSoft} />
        <View>
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.inkSoft }}>
            League play windows
          </Text>
          <View style={{ gap: 3, marginTop: 5 }}>
            {playWindowsOf(db).map(w => (
              <Text key={w.id} style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(13.5), color: T.ink, lineHeight: 19 }}>{describeWindow(w)}</Text>
            ))}
          </View>
        </View>
      </Card>

      {/* Skip weeks */}
      {S.skipWeeks && S.skipWeeks.length > 0 && (
        <Card variant="quiet" style={{ marginTop: 10, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <Icon name="calendar" size={18} color="#A0524A" />
          <View>
            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.inkSoft }}>
              Weeks off
            </Text>
            <View style={{ gap: 3, marginTop: 5 }}>
              {S.skipWeeks.map(sw => {
                const d = new Date(sw + 'T00:00:00');
                const end = new Date(d.getTime() + 6 * 86400000);
                return (
                  <Text key={sw} style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(13.5), color: T.ink, lineHeight: 19 }}>
                    {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – {end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </Text>
                );
              })}
            </View>
          </View>
        </Card>
      )}

      {/* Registration */}
      <View style={{ marginTop: 22 }}>
        <SectionLabel action={<Chip variant="default">
          <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), letterSpacing: 1.6, color: '#466357' }}>{teamCount} {teamCount === 1 ? 'team' : 'teams'}</Text>
        </Chip>}>Registration</SectionLabel>
        <Card style={{ marginTop: 12, padding: 16 }}>
          <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14.5), color: T.inkSoft, lineHeight: 22 }}>
            Send each team its code so paid members can join a roster.
          </Text>
        </Card>
      </View>

      {/* Schedule */}
      {teamCount >= 2 && !S.scheduleFinalized && (
        <ScheduleBuilder app={app} db={db} />
      )}
      {S.scheduleFinalized && (
        <ScheduleOverview db={db} />
      )}

      {/* Delete season — superadmin only */}
      {db.IS_SUPERADMIN && S.id && (
        <View style={{ marginTop: 32, alignItems: 'center' }}>
          <TouchableOpacity onPress={() => {
            Alert.alert(
              'Delete Season',
              `Are you sure you want to delete "${S.name}"? This will permanently remove the season, all teams, matches, scores, and related data. This cannot be undone.`,
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: async () => {
                  try {
                    await Q.deleteSeason(S.id!);
                    setPhase('idle');
                    setSeasonName('');
                    setStartDate('');
                    setSkipWeeks([]);
                  } catch (err: any) {
                    Alert.alert('Error', err.message || 'Failed to delete season');
                  }
                }},
              ]
            );
          }}>
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: '#A0524A' }}>Delete season</Text>
          </TouchableOpacity>
        </View>
      )}

    </ScrollView>
  );
}

function StartDatePicker({ value, onChange, weekCount = 8, skipWeeks = [] }: { value: string; onChange: (d: string) => void; weekCount?: number; skipWeeks?: string[] }) {
  const T = useTheme();
  const today = new Date();

  // Start calendar from the 1st of the current month, show 3 months
  const [monthOffset, setMonthOffset] = useState(0);
  const baseMonth = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const year = baseMonth.getFullYear();
  const month = baseMonth.getMonth();
  const monthName = baseMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Days of week header
  const dayHeaders = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  // Build calendar grid
  const firstDow = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  // Highlight the full season span (weekCount play weeks + skip weeks)
  const selectedDate = value ? new Date(value + 'T00:00:00') : null;
  const totalCalendarWeeks = weekCount + skipWeeks.length;
  const selectedWeekEnd = selectedDate ? new Date(selectedDate.getTime() + (totalCalendarWeeks * 7 - 1) * 86400000) : null;

  const toIso = (day: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  // Find the Monday of the week containing a given day
  const mondayOf = (day: number) => {
    const d = new Date(year, month, day);
    const dow = d.getDay();
    const mon = new Date(d);
    mon.setDate(mon.getDate() - ((dow + 6) % 7)); // shift so Mon=0
    return mon;
  };

  const selectWeek = (day: number) => {
    const mon = mondayOf(day);
    // Don't allow past weeks
    if (mon.getTime() < today.getTime() - 86400000) return;
    const iso = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    onChange(iso);
  };

  const isInSelectedWeek = (day: number | null) => {
    if (!day || !selectedDate || !selectedWeekEnd) return false;
    const d = new Date(year, month, day);
    return d >= selectedDate && d <= selectedWeekEnd;
  };

  const isMonday = (day: number) => new Date(year, month, day).getDay() === 1;
  const isSunday = (day: number) => new Date(year, month, day).getDay() === 0;
  const isPast = (day: number) => {
    const mon = mondayOf(day);
    return mon.getTime() < today.getTime() - 86400000;
  };
  const isInSkipWeek = (day: number) => {
    const mon = mondayOf(day);
    const iso = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    return skipWeeks.includes(iso);
  };

  return (
    <View>
      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.inkSoft, marginBottom: 10 }}>
        Opening week
      </Text>

      {/* Month navigation */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <TouchableOpacity onPress={() => setMonthOffset(monthOffset - 1)} style={{ padding: 6 }}>
          <Icon name="chevronLeft" size={18} color={T.inkSoft} />
        </TouchableOpacity>
        <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(16), color: T.ink }}>{monthName}</Text>
        <TouchableOpacity onPress={() => setMonthOffset(monthOffset + 1)} style={{ padding: 6 }}>
          <Icon name="chevronRight" size={18} color={T.inkSoft} />
        </TouchableOpacity>
      </View>

      {/* Day headers */}
      <View style={{ flexDirection: 'row' }}>
        {dayHeaders.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', paddingBottom: 6 }}>
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), letterSpacing: 1, color: T.inkMute }}>{d}</Text>
          </View>
        ))}
      </View>

      {/* Calendar grid */}
      {Array.from({ length: cells.length / 7 }, (_, row) => {
        const weekCells = cells.slice(row * 7, row * 7 + 7);
        return (
          <View key={row} style={{
            flexDirection: 'row',
            marginVertical: 1,
          }}>
            {weekCells.map((day, col) => {
              const selected = day ? isInSelectedWeek(day) : false;
              const past = day ? isPast(day) : false;
              const skipped = day ? selected && isInSkipWeek(day) : false;
              const isStart = day ? isMonday(day) && day === selectedDate?.getDate() && month === selectedDate?.getMonth() && year === selectedDate?.getFullYear() : false;
              const nextDay = col < 6 ? weekCells[col + 1] : null;
              const nextSelected = nextDay ? isInSelectedWeek(nextDay) : false;
              const prevDay = col > 0 ? weekCells[col - 1] : null;
              const prevSelected = prevDay ? isInSelectedWeek(prevDay) : false;
              const isLeftEdge = selected && !prevSelected;
              const isRightEdge = selected && !nextSelected;
              return (
                <TouchableOpacity
                  key={col}
                  activeOpacity={0.7}
                  disabled={!day || past}
                  onPress={() => day && selectWeek(day)}
                  style={{
                    flex: 1, alignItems: 'center', justifyContent: 'center',
                    paddingVertical: 8,
                    backgroundColor: isStart ? T.brand
                      : skipped ? 'rgba(160,82,74,0.08)'
                      : selected ? 'rgba(27,94,107,0.10)'
                      : 'transparent',
                    borderTopLeftRadius: isLeftEdge ? 8 : 0,
                    borderBottomLeftRadius: isLeftEdge ? 8 : 0,
                    borderTopRightRadius: isRightEdge ? 8 : 0,
                    borderBottomRightRadius: isRightEdge ? 8 : 0,
                  }}>
                  <Text style={{
                    fontFamily: ALMA_FONTS.ui, fontSize: fs(14),
                    color: !day ? 'transparent'
                      : isStart ? T.inkOnDeep
                      : skipped ? T.inkMute
                      : selected ? T.brand
                      : past ? T.inkMute
                      : T.ink,
                    textDecorationLine: skipped ? 'line-through' : 'none',
                  }}>{day || ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        );
      })}

      {/* Selected label */}
      {selectedDate && (
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="calendar" size={14} color={T.brand} />
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft }}>
            Starts {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </Text>
        </View>
      )}
    </View>
  );
}

function SkipWeeksPicker({ startDate, weekCount, skipWeeks, onChange }: { startDate: string; weekCount: number; skipWeeks: string[]; onChange: (sw: string[]) => void }) {
  const T = useTheme();
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  const totalSlots = weekCount + skipWeeks.length + 4; // show a few extra slots so they can add more

  const weeks: { monday: string; label: string }[] = [];
  for (let i = 0; i < totalSlots; i++) {
    const mon = new Date(start.getTime() + i * 7 * 86400000);
    const iso = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    const sun = new Date(mon.getTime() + 6 * 86400000);
    const label = `${mon.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${sun.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    weeks.push({ monday: iso, label });
  }

  const toggle = (monday: string) => {
    if (skipWeeks.includes(monday)) {
      onChange(skipWeeks.filter(w => w !== monday));
    } else {
      onChange([...skipWeeks, monday].sort());
    }
  };

  // Compute play week numbers (skipping off weeks)
  let playNum = 0;
  const weekLabels = weeks.map(w => {
    if (skipWeeks.includes(w.monday)) return 'Off';
    playNum++;
    return playNum <= weekCount ? `Week ${playNum}` : null;
  });

  return (
    <View style={{ marginTop: 16 }}>
      <Card style={{ padding: 16 }}>
        <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.inkSoft, marginBottom: 12 }}>
          Weeks off
        </Text>
        <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(13), color: T.inkSoft, lineHeight: 19, marginBottom: 14 }}>
          Toggle any weeks the league takes a break — spring break, holidays, etc.
        </Text>
        <View style={{ gap: 6 }}>
          {weeks.map((w, i) => {
            const label = weekLabels[i];
            if (label === null) return null; // past the season
            const isOff = skipWeeks.includes(w.monday);
            return (
              <TouchableOpacity
                key={w.monday}
                onPress={() => toggle(w.monday)}
                activeOpacity={0.7}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 10,
                  paddingVertical: 10, paddingHorizontal: 12,
                  backgroundColor: isOff ? 'rgba(160,82,74,0.06)' : T.surfaceAlt,
                  borderRadius: 10, borderWidth: 1,
                  borderColor: isOff ? 'rgba(160,82,74,0.25)' : T.border,
                }}>
                <View style={{
                  width: 22, height: 22, borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: isOff ? '#A0524A' : T.borderStrong,
                  backgroundColor: isOff ? '#A0524A' : 'transparent',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  {isOff && <Icon name="x" size={12} color="#fff" strokeWidth={2.5} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{
                    fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12),
                    color: isOff ? '#A0524A' : T.ink,
                    textDecorationLine: isOff ? 'line-through' : 'none',
                  }}>{isOff ? 'Off' : label}</Text>
                  <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft, marginTop: 1 }}>{w.label}</Text>
                </View>
                {isOff && (
                  <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(11), color: '#A0524A' }}>No play</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
        {skipWeeks.length > 0 && (
          <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="info" size={14} color={T.inkSoft} />
            <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(12), color: T.inkSoft }}>
              {skipWeeks.length} week{skipWeeks.length > 1 ? 's' : ''} off — season extends to {weekCount + skipWeeks.length} calendar weeks
            </Text>
          </View>
        )}
      </Card>
    </View>
  );
}

function PlayWindowCard({ w, i, windows, onPatch, onRemove }: { w: any; i: number; windows: any[]; onPatch: (next: any) => void; onRemove: () => void }) {
  const T = useTheme();
  const badTime = toMin(w.start) >= toMin(w.end);
  const toggleDay = (d: number) => {
    const days = w.days.includes(d) ? w.days.filter((x: number) => x !== d) : [...w.days, d].sort((a: number, b: number) => a - b);
    onPatch({ days });
  };

  return (
    <Card style={{ padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 2, textTransform: 'uppercase', color: T.inkSoft }}>
          Window {i + 1}
        </Text>
        {windows.length > 1 && (
          <TouchableOpacity onPress={onRemove}>
            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10.5), letterSpacing: 1.2, textTransform: 'uppercase', color: '#A0524A' }}>Remove</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
        {DOW_SHORT.map((d, di) => {
          const on = w.days.includes(di);
          return (
            <TouchableOpacity key={di} onPress={() => toggleDay(di)} activeOpacity={0.7} style={{
              flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
              backgroundColor: on ? T.brand : T.surfaceAlt,
              borderWidth: 1, borderColor: on ? T.brand : T.border,
            }}>
              <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(13), color: on ? T.inkOnDeep : T.inkSoft }}>{d}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
        <Field label="Opens" value={w.start} onChange={v => onPatch({ start: v })} style={{ flex: 1 }} />
        <Field label="Closes" value={w.end} onChange={v => onPatch({ end: v })} style={{ flex: 1 }} />
      </View>
      <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: T.border, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="clock" size={14} color={badTime || !w.days.length ? '#A0524A' : T.inkSoft} />
        <Text style={{ flex: 1, fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(13.5), color: badTime || !w.days.length ? '#A0524A' : T.inkSoft }}>
          {!w.days.length ? 'Choose at least one day.' : badTime ? 'Closing time must come after opening.' : describeWindow(w)}
        </Text>
      </View>
    </Card>
  );
}

// ─── Team Codes ──────────────────────────────────────────────────────────────


function TeamCodes() {
  const T = useTheme();
  const { db, app } = useApp();
  const codes = db.TEAM_CODES || {};
  const [adding, setAdding] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [shortName, setShortName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const canCreate = teamName.trim().length > 0 && shortName.trim().length > 0;

  const handleCreate = async () => {
    setCreating(true);
    setCreateError('');
    const { error } = await app.createTeam(teamName.trim(), shortName.trim(), '');
    setCreating(false);
    if (error) { setCreateError(error); return; }
    setTeamName('');
    setShortName('');
    setAdding(false);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Eyebrow>Invitations</Eyebrow>
      <SerifTitle size={24} italic style={{ marginTop: 6 }}>One code per team.</SerifTitle>
      <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 6, lineHeight: 21 }}>
        Send a member her team's code once her dues are paid.
      </Text>

      {/* Add team form — only before schedule is finalized */}
      {!db.SEASON.scheduleFinalized && adding ? (
        <Card style={{ marginTop: 18, padding: 16, gap: 12 }}>
          <Eyebrow>New team</Eyebrow>
          <Field label="Team name" value={teamName} onChange={setTeamName} placeholder="e.g. Jade Sparrows" />
          <Field label="Short name" value={shortName} onChange={setShortName} placeholder="e.g. Sparrows" />
          {createError ? <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: '#A0524A' }}>{createError}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => { setAdding(false); setCreateError(''); }}>
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Cancel</Text>
            </Button>
            <Button variant="primary" fullWidth style={{ flex: 1 }} disabled={!canCreate || creating} onPress={handleCreate}>
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.inkOnDeep }}>
                {creating ? 'Creating\u2026' : 'Create team'}
              </Text>
            </Button>
          </View>
        </Card>
      ) : !db.SEASON.scheduleFinalized ? (
        <View style={{ marginTop: 18 }}>
          <Button variant="secondary" fullWidth onPress={() => setAdding(true)}>
            <Icon name="plus" size={16} color={T.ink} />
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Add team</Text>
          </Button>
        </View>
      ) : null}

      <View style={{ gap: 10, marginTop: 18 }}>
        {db.TEAMS.map(t => {
          const n = t.roster.length;
          return (
            <Card key={t.id} style={{ padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 1.6, textTransform: 'uppercase', color: T.inkSoft }}>{t.name}</Text>
                  <Text style={{
                    fontFamily: ALMA_FONTS.display, fontSize: fs(19), letterSpacing: 2, color: T.ink, marginTop: 3,
                  }}>{codes[t.id]}</Text>
                </View>
                <Chip variant="success">
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), letterSpacing: 1.6, color: '#466357' }}>
                    {n} {n === 1 ? 'player' : 'players'}
                  </Text>
                </Chip>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <Text style={{ flex: 1, fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft }}>
                  {n === 0 ? 'No players yet' : `${n} on the roster`}
                </Text>
                <Button variant="secondary" size="sm" onPress={() => {
                  Clipboard.setStringAsync(codes[t.id] || '');
                  Alert.alert('Copied', `${codes[t.id]} copied to clipboard`);
                }}>
                  <Icon name="copy" size={13} color={T.ink} />
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Copy code</Text>
                </Button>
              </View>
            </Card>
          );
        })}
      </View>
    </ScrollView>
  );
}

// ─── Users by Team ───────────────────────────────────────────────────────────

function UsersByTeam() {
  const T = useTheme();
  const { db, app } = useApp();
  const teams = db.TEAMS.map(t => ({ id: t.id, name: t.name, shortName: t.shortName, captains: captainIdsOf(t), roster: [...t.roster] }));
  const [confirm, setConfirm] = useState<any>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<{ uid: string; team: any } | null>(null);

  const assigned = new Set(teams.flatMap(t => t.roster));
  const unassigned = Object.values(db.PEOPLE)
    .filter(p => !assigned.has(p.id) && !p.title && !p.sub);

  const totalUsers = teams.reduce((n, t) => n + t.roster.length, 0);

  const doDelete = (teamId: string, uid: string) => {
    app.removeFromTeam(teamId, uid);
  };
  const doPromote = (teamId: string, uid: string) => {
    app.promoteToCapt(teamId, uid);
  };
  const doDemote = (teamId: string, uid: string) => {
    app.demoteFromCapt(teamId, uid);
  };

  const execConfirm = () => {
    if (!confirm) return;
    if (confirm.type === 'delete') doDelete(confirm.team.id, confirm.user.id);
    else if (confirm.type === 'promote') doPromote(confirm.team.id, confirm.user.id);
    else if (confirm.type === 'demote') doDemote(confirm.team.id, confirm.user.id);
    setConfirm(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Eyebrow>Accounts</Eyebrow>
        <SerifTitle size={24} italic style={{ marginTop: 6 }}>Members by team.</SerifTitle>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <MiniStat label="Teams" value={teams.length} />
          <MiniStat label="Members" value={totalUsers} />
        </View>

        <View style={{ gap: 16, marginTop: 20 }}>
          {teams.map(team => {
            const ordered = [...team.captains, ...team.roster.filter(u => !team.captains.includes(u))]
              .map(uid => db.PEOPLE[uid]).filter(Boolean);
            const capsFull = team.captains.length >= MAX_CAPTAINS;

            return (
              <View key={team.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingHorizontal: 2 }}>
                  <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(13), letterSpacing: 1.6, textTransform: 'uppercase', color: T.ink }}>{team.name}</Text>
                  <View style={{ flex: 1, height: 1, backgroundColor: T.border }} />
                  <Chip variant="default"><Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), letterSpacing: 1.6, color: T.ink }}>{ordered.length}</Text></Chip>
                </View>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {ordered.map((p, pi) => {
                    const isCap = team.captains.includes(p.id);
                    return (
                      <TouchableOpacity key={p.id} onPress={() => setSelectedPlayer({ uid: p.id, team })} activeOpacity={0.7} style={{
                        flexDirection: 'row', alignItems: 'center', gap: 12,
                        paddingVertical: 11, paddingHorizontal: 14,
                        borderTopWidth: pi ? 1 : 0, borderTopColor: T.border,
                      }}>
                        <Avatar initials={p.initials} tile={p.tile} size={38} tint={p.tint} />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(15), color: T.ink }} numberOfLines={1}>{p.name}</Text>
                            {isCap && <Chip variant="accent"><Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1.2, color: '#6E4234' }}>Captain</Text></Chip>}
                          </View>
                          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft, marginTop: 2 }}>
                            {isCap ? 'Team captain' : 'Player'}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {!isCap && !capsFull && (
                            <IconBtn name="star" onPress={() => setConfirm({ type: 'promote', team, user: p })} />
                          )}
                          {isCap && team.captains.length > 1 && (
                            <IconBtn name="minus" onPress={() => setConfirm({ type: 'demote', team, user: p })} />
                          )}
                          <IconBtn name="x" danger onPress={() => setConfirm({ type: 'delete', team, user: p })} />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </Card>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Confirm sheet */}
      {confirm && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setConfirm(null)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setConfirm(null)}
            style={{ flex: 1, backgroundColor: 'rgba(15,34,48,0.55)', justifyContent: 'flex-end' }}>
            <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{
              backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
              paddingHorizontal: 22, paddingTop: 20, paddingBottom: 40,
            }}>
              <View style={{ width: 36, height: 4, borderRadius: 999, backgroundColor: T.borderStrong, alignSelf: 'center', marginBottom: 18 }} />
              <SerifTitle size={22} italic>
                {confirm.type === 'delete' ? `Remove ${confirm.user.name}?`
                  : confirm.type === 'demote' ? `${confirm.user.name} steps down?`
                  : `Make ${confirm.user.name} a captain?`}
              </SerifTitle>
              <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 8, lineHeight: 21 }}>
                {confirm.type === 'delete' ? 'Her account will be removed. She would need to sign up again to rejoin.'
                  : confirm.type === 'demote' ? `She keeps her seat on ${confirm.team.name} as a player.`
                  : `She'll share every captain power on ${confirm.team.name}. A team may carry two captains at most.`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
                <Button variant="secondary" fullWidth style={{ flex: 1 }} onPress={() => setConfirm(null)}>
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Cancel</Text>
                </Button>
                <Button variant={confirm.type === 'promote' ? 'primary' : 'danger'} fullWidth style={{ flex: 1 }} onPress={execConfirm}>
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: confirm.type === 'promote' ? T.inkOnDeep : '#A0524A' }}>
                    {confirm.type === 'delete' ? 'Remove' : confirm.type === 'demote' ? 'Step down' : 'Add captain'}
                  </Text>
                </Button>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      )}

      {/* Player info modal */}
      {selectedPlayer && (() => {
        const p = db.PEOPLE[selectedPlayer.uid];
        if (!p) return null;
        const team = selectedPlayer.team;
        const isCap = team.captains.includes(p.id);
        return (
          <Modal visible transparent animationType="slide" onRequestClose={() => setSelectedPlayer(null)}>
            <TouchableOpacity activeOpacity={1} onPress={() => setSelectedPlayer(null)}
              style={{ flex: 1, backgroundColor: 'rgba(15,34,48,0.55)', justifyContent: 'flex-end' }}>
              <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{
                backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
                paddingHorizontal: 22, paddingTop: 20, paddingBottom: 40,
              }}>
                <View style={{ width: 36, height: 4, borderRadius: 999, backgroundColor: T.borderStrong, alignSelf: 'center', marginBottom: 18 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <Avatar initials={p.initials} tile={p.tile} size={52} tint={p.tint} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(22), color: T.ink }}>{p.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      {isCap && <Chip variant="accent"><Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1.2, color: '#6E4234' }}>Captain</Text></Chip>}
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft }}>{team.name}</Text>
                    </View>
                  </View>
                </View>
                <View style={{ marginTop: 18, gap: 8 }}>
                  {p.email ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon name="mail" size={15} color={T.inkSoft} />
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(13), color: T.ink }}>{p.email}</Text>
                    </View>
                  ) : null}
                  {p.phone ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon name="phone" size={15} color={T.inkSoft} />
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(13), color: T.ink }}>{p.phone}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ marginTop: 20 }}>
                  <Button variant="secondary" fullWidth onPress={() => setSelectedPlayer(null)}>
                    <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Close</Text>
                  </Button>
                </View>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>
        );
      })()}
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  const T = useTheme();
  return (
    <View style={{
      flex: 1, paddingVertical: 12, paddingHorizontal: 8, backgroundColor: T.surface,
      borderWidth: 1, borderColor: T.border, borderRadius: T.radius, alignItems: 'center',
      ...(T.shadowSm as any),
    }}>
      <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(22), color: T.ink }}>{value}</Text>
      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1.6, textTransform: 'uppercase', color: T.inkSoft, marginTop: 3 }}>{label}</Text>
    </View>
  );
}

function IconBtn({ name, onPress, danger }: { name: string; onPress: () => void; danger?: boolean }) {
  const T = useTheme();
  return (
    <TouchableOpacity onPress={onPress} style={{
      width: 32, height: 32, borderRadius: 999,
      borderWidth: 1, borderColor: danger ? 'rgba(160,82,74,0.35)' : T.border,
      alignItems: 'center', justifyContent: 'center',
    }}>
      <Icon name={name} size={15} color={danger ? '#A0524A' : T.inkSoft} />
    </TouchableOpacity>
  );
}

// ── Superadmin: League Manager ───────────────────────────
function LeagueManager() {
  const T = useTheme();
  const { db } = useApp();
  const [leagues, setLeagues] = useState<any[]>([]);
  const [leagueDetails, setLeagueDetails] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [adminEmails, setAdminEmails] = useState<Record<string, string>>({});

  const loadLeagues = async () => {
    setLoading(true);
    try {
      const data = await Q.fetchLeagues();
      setLeagues(data);
      // Load details for each league
      const details: Record<string, any> = {};
      for (const l of data) {
        // Fetch admins, then look up their profiles separately
        const [adminRows, seasons] = await Promise.all([
          supabase.from('league_admins').select('user_id').eq('league_id', l.id),
          supabase.from('seasons').select('id, name, start_date, end_date, week_count, created_at').eq('league_id', l.id).order('created_at', { ascending: false }),
        ]);
        const adminUserIds = (adminRows.data || []).map((a: any) => a.user_id);
        let admins: any[] = [];
        if (adminUserIds.length) {
          const { data: profiles } = await supabase.from('profiles').select('id, name, email').in('id', adminUserIds);
          admins = (profiles || []).map(p => ({ userId: p.id, name: p.name, email: p.email }));
        }

        // Fetch teams for this league's seasons
        const seasonIds = (seasons.data || []).map((s: any) => s.id);
        let teamCount = 0;
        let playerCount = 0;
        if (seasonIds.length) {
          const { data: teams } = await supabase.from('teams').select('id').in('season_id', seasonIds);
          teamCount = (teams || []).length;
          const teamIds = (teams || []).map((t: any) => t.id);
          if (teamIds.length) {
            const { count } = await supabase.from('team_members').select('*', { count: 'exact', head: true }).in('team_id', teamIds);
            playerCount = count || 0;
          }
        }

        details[l.id] = { admins, seasons: seasons.data || [], teamCount, playerCount };
      }
      setLeagueDetails(details);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  React.useEffect(() => { loadLeagues(); }, []);

  const createLeague = async () => {
    if (!name.trim() || !city.trim()) return;
    try {
      await Q.createLeague(name.trim(), city.trim());
      setName(''); setCity(''); setAdding(false);
      loadLeagues();
    } catch (e: any) { alert('Error: ' + (e.message || e)); }
  };

  const deleteSeason = (seasonId: string, seasonName: string) => {
    Alert.alert('Delete Season', `Are you sure you want to delete "${seasonName}"? This will permanently remove the season, all teams, matches, scores, and related data. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await Q.deleteSeason(seasonId);
          loadLeagues();
        } catch (e: any) { alert('Error: ' + (e.message || e)); }
      }},
    ]);
  };

  const deleteLeague = (leagueId: string, leagueName: string) => {
    Alert.alert('Delete League', `Are you sure you want to delete "${leagueName}"? This will remove all seasons, teams, and data for this league. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          // Delete all seasons in this league first (cascades teams, matches, etc.)
          const { data: seasons } = await supabase.from('seasons').select('id').eq('league_id', leagueId);
          for (const s of (seasons || [])) {
            await Q.deleteSeason(s.id);
          }
          // Delete league admins
          await supabase.from('league_admins').delete().eq('league_id', leagueId);
          // Delete the league
          await supabase.from('leagues').delete().eq('id', leagueId);
          loadLeagues();
        } catch (e: any) { alert('Error: ' + (e.message || e)); }
      }},
    ]);
  };

  const addAdmin = async (leagueId: string) => {
    const email = (adminEmails[leagueId] || '').trim();
    if (!email) return;
    try {
      const { data } = await supabase.from('profiles').select('id').eq('email', email).single();
      if (!data) { alert('No user found with that email'); return; }
      await Q.addLeagueAdmin(leagueId, data.id);
      await supabase.from('profiles').update({ role: 'admin' }).eq('id', data.id);
      setAdminEmails(prev => ({ ...prev, [leagueId]: '' }));
      loadLeagues();
    } catch (e: any) { alert('Error: ' + (e.message || e)); }
  };

  const removeAdmin = async (leagueId: string, userId: string) => {
    try {
      await Q.removeLeagueAdmin(leagueId, userId);
      loadLeagues();
    } catch (e: any) { alert('Error: ' + (e.message || e)); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Eyebrow>Superadmin</Eyebrow>
      <SerifTitle size={24} italic style={{ marginTop: 6 }}>Manage Leagues</SerifTitle>
      <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(14), color: T.inkSoft, marginTop: 6, lineHeight: 21 }}>
        Create and manage leagues. Each league runs independently with its own admin, seasons, teams, and schedule.
      </Text>

      {loading ? (
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ color: T.inkSoft }}>Loading leagues...</Text>
        </View>
      ) : (
        <View style={{ marginTop: 18, gap: 12 }}>
          {leagues.map(l => {
            const d = leagueDetails[l.id] || {};
            const isOpen = expanded === l.id;
            const currentSeason = d.seasons?.[0];
            return (
              <Card key={l.id} style={{ padding: 0, overflow: 'hidden' }}>
                {/* Header — tap to expand */}
                <TouchableOpacity onPress={() => setExpanded(isOpen ? null : l.id)} activeOpacity={0.7}
                  style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(18), color: T.ink }}>{l.name}</Text>
                    <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft, marginTop: 2 }}>{l.city}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Chip variant="default">
                        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(9), color: T.ink }}>{d.teamCount || 0} teams</Text>
                      </Chip>
                      <Chip variant="default">
                        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(9), color: T.ink }}>{d.playerCount || 0} players</Text>
                      </Chip>
                    </View>
                  </View>
                  <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={16} color={T.inkSoft} />
                </TouchableOpacity>

                {/* Expanded details */}
                {isOpen && (
                  <View style={{ borderTopWidth: 1, borderTopColor: T.border, padding: 16, gap: 16 }}>
                    {/* Admins */}
                    <View>
                      <Eyebrow>League Admins</Eyebrow>
                      {d.admins?.length ? (
                        <View style={{ marginTop: 8, gap: 6 }}>
                          {d.admins.map((a: any) => (
                            <View key={a.userId} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, backgroundColor: T.surfaceAlt, borderRadius: 10 }}>
                              <View>
                                <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(14), color: T.ink }}>{a.name || 'Unknown'}</Text>
                                <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft }}>{a.email}</Text>
                              </View>
                              <TouchableOpacity onPress={() => {
                                Alert.alert('Remove Admin', `Remove ${a.name || a.email} as admin of ${l.name}?`, [
                                  { text: 'Cancel', style: 'cancel' },
                                  { text: 'Remove', style: 'destructive', onPress: () => removeAdmin(l.id, a.userId) },
                                ]);
                              }}>
                                <Icon name="x" size={14} color="#A0524A" />
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(13), color: T.inkSoft, marginTop: 6 }}>No admins assigned.</Text>
                      )}
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
                        <TextInput
                          style={{ flex: 1, fontFamily: ALMA_FONTS.ui, fontSize: fs(13), color: T.ink, backgroundColor: T.surface, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: T.border }}
                          placeholder="Add admin by email"
                          placeholderTextColor={T.inkMute}
                          value={adminEmails[l.id] || ''}
                          onChangeText={v => setAdminEmails(prev => ({ ...prev, [l.id]: v }))}
                          autoCapitalize="none"
                          keyboardType="email-address"
                        />
                        <Button variant="secondary" size="sm" onPress={() => addAdmin(l.id)}>
                          <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Add</Text>
                        </Button>
                      </View>
                    </View>

                    {/* Current season */}
                    <View>
                      <Eyebrow>Current Season</Eyebrow>
                      {currentSeason ? (
                        <View style={{ marginTop: 8, padding: 12, backgroundColor: T.surfaceAlt, borderRadius: 10, gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(15), color: T.ink, flex: 1 }}>{currentSeason.name}</Text>
                            <TouchableOpacity onPress={() => deleteSeason(currentSeason.id, currentSeason.name)}>
                              <Icon name="x" size={14} color="#A0524A" />
                            </TouchableOpacity>
                          </View>
                          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft }}>
                            {currentSeason.start_date} → {currentSeason.end_date || 'ongoing'} · {currentSeason.week_count} weeks
                          </Text>
                        </View>
                      ) : (
                        <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(13), color: T.inkSoft, marginTop: 6 }}>No season created yet.</Text>
                      )}
                    </View>

                    {/* Past seasons */}
                    {d.seasons?.length > 1 && (
                      <View>
                        <Eyebrow>Past Seasons</Eyebrow>
                        <View style={{ marginTop: 8, gap: 4 }}>
                          {d.seasons.slice(1).map((s: any) => (
                            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8, backgroundColor: T.surfaceAlt, borderRadius: 8 }}>
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.ink }}>{s.name}</Text>
                                <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft }}>{s.start_date}</Text>
                              </View>
                              <TouchableOpacity onPress={() => deleteSeason(s.id, s.name)}>
                                <Icon name="x" size={14} color="#A0524A" />
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      </View>
                    )}

                    {/* Delete */}
                    <TouchableOpacity onPress={() => deleteLeague(l.id, l.name)} style={{ alignSelf: 'center', paddingVertical: 8 }}>
                      <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: '#A0524A' }}>Delete league</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      )}

      {adding ? (
        <Card style={{ marginTop: 18, padding: 16, gap: 12 }}>
          <Eyebrow>New league</Eyebrow>
          <TextInput
            style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(14), color: T.ink, backgroundColor: T.surface, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: T.border }}
            placeholder="League name (e.g. Dallas League)"
            placeholderTextColor={T.inkMute}
            value={name}
            onChangeText={setName}
          />
          <TextInput
            style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(14), color: T.ink, backgroundColor: T.surface, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: T.border }}
            placeholder="City"
            placeholderTextColor={T.inkMute}
            value={city}
            onChangeText={setCity}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button variant="primary" size="sm" onPress={createLeague}>
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(13), color: T.inkOnDeep }}>Create</Text>
            </Button>
            <Button variant="ghost" size="sm" onPress={() => setAdding(false)}>
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(13), color: T.ink }}>Cancel</Text>
            </Button>
          </View>
        </Card>
      ) : (
        <View style={{ marginTop: 18 }}>
          <Button variant="secondary" fullWidth onPress={() => setAdding(true)}>
            <Icon name="plus" size={14} color={T.ink} />
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Create new league</Text>
          </Button>
        </View>
      )}
    </ScrollView>
  );
}
