import React from 'react';
import { View, ScrollView, Text, Image, ActivityIndicator } from 'react-native';
import { BgLogo } from '../../components/BgLogo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme, ALMA_FONTS , fs } from '../../lib/theme';
import { useApp } from '../../lib/AppContext';
import { viewerOf, teamOf, isCaptainOf } from '../../lib/roles';
import { Header } from '../../components/Header';
import { Card, Eyebrow, DisplayCaps, SerifTitle, Chip, Watercolor, Icon, Button } from '../../components/ui';
import { TappableTeamName } from '../../components/TeamPeekModal';

function fmtMatchDate(when: string): string {
  if (!when) return 'Not set';
  const cleaned = when.replace(/^[^0-9T]*/i, '');
  const d = new Date(cleaned);
  if (isNaN(d.getTime())) {
    const d2 = new Date(when);
    if (isNaN(d2.getTime())) return when;
    return d2.toLocaleString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function HomeScreen() {
  const T = useTheme();
  const insets = useSafeAreaInsets();
  const { db, viewer: V } = useApp();
  const router = useRouter();

  const me = V.me;
  const myTeam = V.team || db.TEAMS[0];

  if (!me || !myTeam) {
    return (
      <View style={{ flex: 1, backgroundColor: T.appBg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={T.brand} />
      </View>
    );
  }
  const week = db.SEASON.currentWeek;
  const weekMatches = db.MATCHES.filter(m => m.week === week && (m.home === myTeam.id || m.away === myTeam.id));
  const sideOf = (m: typeof weekMatches[0]) => (m.home === myTeam.id ? 'home' : 'away');
  const myMatch = weekMatches.find(m => (m.seats[sideOf(m)] || []).includes(V.uid)) || null;
  const opp = myMatch
    ? db.TEAMS.find(t => t.id === (myMatch.home === myTeam.id ? myMatch.away : myMatch.home))
    : weekMatches.length ? db.TEAMS.find(t => t.id === (weekMatches[0].home === myTeam.id ? weekMatches[0].away : weekMatches[0].home)) : null;
  const oppPair = myMatch ? (myMatch.seats[sideOf(myMatch) === 'home' ? 'away' : 'home'] || []).filter(Boolean) : [];
  const partner = myMatch ? (myMatch.seats[sideOf(myMatch)] || []).filter(u => u && u !== V.uid) : [];

  const toLog = weekMatches.find(m => m.status !== 'final' && (m.seats.home || []).includes(V.uid) && m.home === myTeam.id
    && (m.seats.home || []).filter(Boolean).length >= 2 && (m.seats.away || []).filter(Boolean).length >= 2);

  return (
    <View style={{ flex: 1, backgroundColor: T.appBg }}>
    <BgLogo />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 120 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 }}>
        <View style={{ flex: 1 }}>
          <Header
            eyebrow={`${db.SEASON.name} \u00B7 Week ${week} of ${db.SEASON.weekCount}`}
            title={me?.name?.split(' ')[0] || 'Home'}
            italic
            large
          />
        </View>
        <Image source={require('../../assets/images/alma-logo-transparent.png')} style={{ width: 52, height: 52 }} resizeMode="contain" />
      </View>

      {/* Hero — your table this week */}
      {myMatch && opp && (
        <View style={{ paddingHorizontal: 18 }}>
          <Card variant="deep" style={{ padding: 26, position: 'relative', overflow: 'hidden' }}>
            <Watercolor corner="tr" size={340} intensity={0.9} />
            <Image source={require('../../assets/images/peacock.png')}
              style={{ position: 'absolute', left: -100, bottom: -80, width: 280, height: 280, opacity: 0.2, transform: [{ scaleX: -1 }] }}
              resizeMode="contain" />
            <View style={{ position: 'relative' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Eyebrow color={T.heroEyebrow}>{`Your table \u00B7 Match ${myMatch.table}`}</Eyebrow>
                <Chip variant="live">
                  <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: T.surface }} />
                  <Eyebrow color={T.inkOnDeep}>{`Week ${week}`}</Eyebrow>
                </Chip>
              </View>

              <View style={{ marginTop: 28 }}>
                <TappableTeamName db={db} teamId={myTeam.id} style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(34), letterSpacing: 3, textTransform: 'uppercase', color: T.inkOnDeep }}>{myTeam.shortName}</TappableTeamName>
                <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(16), color: 'rgba(239,234,217,0.65)', marginVertical: 6 }}>vs.</Text>
                <TappableTeamName db={db} teamId={opp.id} style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(34), letterSpacing: 3, textTransform: 'uppercase', color: T.inkOnDeep }}>{opp.shortName}</TappableTeamName>
              </View>

              <View style={{ marginTop: 18, gap: 7 }}>
                <InfoRow icon="clock" color={T.inkOnDeep}>
                  {myMatch.plan?.when ? fmtMatchDate(myMatch.plan.when) : 'Time not set yet'}
                </InfoRow>
                <InfoRow icon="pin" color={myMatch.plan?.where ? T.inkOnDeep : 'rgba(239,234,217,0.7)'}>
                  {myMatch.plan?.where || 'Place not set yet'}
                </InfoRow>
                <InfoRow icon="users" color={T.inkOnDeep}>
                  {partner.length ? `Paired with ${db.PEOPLE[partner[0]]?.name}` : 'Partner not seated yet'}
                </InfoRow>
                <InfoRow icon="phone" color="rgba(239,234,217,0.7)">
                  {oppPair.length
                    ? `Reach out to ${oppPair.map(u => db.PEOPLE[u]?.name?.split(' ')[0]).join(' & ')}`
                    : 'Opposing pair not set yet'}
                </InfoRow>
              </View>

              <View style={{ marginTop: 24 }}>
                <Button variant="onDeep" size="sm" onPress={() => router.push({ pathname: '/match/[id]', params: { id: myMatch.id } })}>Open match</Button>
              </View>
            </View>
          </Card>
        </View>
      )}

      {/* Not seated */}
      {!myMatch && (
        <View style={{ paddingHorizontal: 18 }}>
          <Card variant="deep" style={{ padding: 26, position: 'relative', overflow: 'hidden' }}>
            <Watercolor corner="tr" size={340} intensity={0.9} />
            <Image source={require('../../assets/images/peacock.png')}
              style={{ position: 'absolute', left: -100, bottom: -80, width: 280, height: 280, opacity: 0.2, transform: [{ scaleX: -1 }] }}
              resizeMode="contain" />
            <View style={{ position: 'relative' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Eyebrow color={T.heroEyebrow}>No table yet</Eyebrow>
                <Chip variant="live">
                  <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: T.surface }} />
                  <Eyebrow color={T.inkOnDeep}>{`Week ${week}`}</Eyebrow>
                </Chip>
              </View>
              <View style={{ marginTop: 28 }}>
                <TappableTeamName db={db} teamId={myTeam.id} style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(34), letterSpacing: 3, textTransform: 'uppercase', color: T.inkOnDeep }}>{myTeam.shortName}</TappableTeamName>
                {opp && (
                  <>
                    <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(16), color: 'rgba(239,234,217,0.65)', marginVertical: 6 }}>vs.</Text>
                    <TappableTeamName db={db} teamId={opp.id} style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(34), letterSpacing: 3, textTransform: 'uppercase', color: T.inkOnDeep }}>{opp.shortName}</TappableTeamName>
                  </>
                )}
                <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(15), color: 'rgba(239,234,217,0.75)', lineHeight: 22, marginTop: 14 }}>
                  You're not at a table this week yet.
                </Text>
              </View>
              <View style={{ marginTop: 24 }}>
                <Button variant="onDeep" size="sm" onPress={() => router.push('/(tabs)/schedule')}>View this week's matches</Button>
              </View>
            </View>
          </Card>
        </View>
      )}

      {/* Score to log */}
      {toLog && (
        <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
          <Card onPress={() => router.push({ pathname: '/score/[id]', params: { id: toLog.id } })} style={{
            padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
            borderColor: T.accent, borderWidth: 1,
          }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(179,135,120,0.20)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="edit" size={17} color={T.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Eyebrow color={T.accent}>You host · score not logged</Eyebrow>
              <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(15.5), color: T.ink, marginTop: 2 }}>
                Log Match {toLog.table} once you've played.
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={T.inkSoft} />
          </Card>
        </View>
      )}

      {/* Upcoming matches — next 2 weeks */}
      {(() => {
        const upcomingWeeks = [week + 1, week + 2].filter(w => w <= (db.SEASON.weekCount));
        if (!upcomingWeeks.length) return null;
        const upcoming = upcomingWeeks.map(w => {
          const wMatches = db.MATCHES.filter(m => m.week === w && (m.home === myTeam.id || m.away === myTeam.id));
          if (!wMatches.length) return null;
          const side = wMatches[0].home === myTeam.id ? 'home' : 'away';
          const isHome = side === 'home';
          const oppTeam = db.TEAMS.find(t => t.id === (isHome ? wMatches[0].away : wMatches[0].home));
          const mySeatedMatch = wMatches.find(m => (m.seats[side] || []).includes(V.uid));
          const anyProposed = wMatches.find(m => !!m.plan?.when);
          return { week: w, oppTeam, isHome, mySeatedMatch, anyProposed, matches: wMatches };
        }).filter(Boolean);
        if (!upcoming.length) return null;
        return (
          <View style={{ paddingHorizontal: 18, paddingTop: 16, gap: 10 }}>
            <Eyebrow>Coming up</Eyebrow>
            {upcoming.map(u => {
              const seated = !!u!.mySeatedMatch;
              const matchDate = u!.mySeatedMatch?.plan?.when || u!.anyProposed?.plan?.when;
              return (
                <Card key={u!.week} onPress={() => router.push('/(tabs)/schedule')} style={{
                  padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
                  borderColor: seated ? T.brand : undefined,
                  borderWidth: seated ? 1 : undefined,
                }}>
                  <View style={{
                    width: 44, height: 50, borderRadius: 10,
                    backgroundColor: seated ? T.surfaceTint : T.surfaceAlt,
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8), color: T.inkSoft, letterSpacing: 1.2 }}>WEEK</Text>
                    <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(18), color: T.ink }}>{u!.week}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), letterSpacing: 1.2, textTransform: 'uppercase', color: T.inkSoft }}>
                      {u!.isHome ? 'Home' : 'Away'} · {u!.oppTeam ? <TappableTeamName db={db} teamId={u!.oppTeam.id} style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: T.inkSoft }}>{u!.oppTeam.shortName}</TappableTeamName> : 'TBD'}
                    </Text>
                    <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(15), color: T.ink, marginTop: 2 }}>
                      {seated
                        ? `You're at Match ${u!.mySeatedMatch!.table}`
                        : 'No seat yet'}
                    </Text>
                    {matchDate ? (
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft, marginTop: 2 }}>
                        {fmtMatchDate(matchDate)}
                      </Text>
                    ) : (
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkMute, marginTop: 2 }}>Date not proposed yet</Text>
                    )}
                  </View>
                  {seated && <Chip variant="success"><Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(9), letterSpacing: 1, color: '#466357' }}>Seated</Text></Chip>}
                  <Icon name="chevronRight" size={16} color={T.inkSoft} />
                </Card>
              );
            })}
          </View>
        );
      })()}

      {/* Resources link */}
      <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
        <Card onPress={() => router.push('/(tabs)/resources')} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: T.surfaceTint, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="book" size={17} color={T.brand} />
          </View>
          <View style={{ flex: 1 }}>
            <Eyebrow>Resources</Eyebrow>
            <Text style={{ fontFamily: ALMA_FONTS.serif, fontSize: fs(15.5), color: T.ink, marginTop: 2 }}>
              Rulebook, scorecard, and FAQs
            </Text>
          </View>
          <Icon name="chevronRight" size={18} color={T.inkSoft} />
        </Card>
      </View>
    </ScrollView>
    </View>
  );
}

function InfoRow({ icon, color, children }: { icon: string; color: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name={icon} size={14} color={color} />
      <Text style={{ fontFamily: 'Jost_400Regular', fontSize: fs(13), color }}>{children}</Text>
    </View>
  );
}
