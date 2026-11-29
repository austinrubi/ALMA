import React, { useState } from 'react';
import { View, ScrollView, Text, TouchableOpacity, ActivityIndicator, Modal, Dimensions, Alert, Linking } from 'react-native';
import { BgLogo } from '../../components/BgLogo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme, ALMA_FONTS , fs } from '../../lib/theme';
import { useApp } from '../../lib/AppContext';
import { weeksAnsweredCount, seasonWeeks, weeklySlots, weekSlotId, slotAvailabilityOf, slotLabel } from '../../lib/availability';
import { Header } from '../../components/Header';
import { ContactRow } from '../../components/ContactRow';
import { NavRow } from '../../components/NavRow';
import { SectionLabel } from '../../components/SectionLabel';
import { Card, Eyebrow, SerifTitle, Chip, TileFace, Watercolor, Icon } from '../../components/ui';
import * as Q from '../../lib/supabase-queries';

export default function ProfileScreen() {
  const T = useTheme();
  const insets = useSafeAreaInsets();
  const { db, viewer: V, session, app } = useApp();
  const router = useRouter();
  const me = V.me;
  const myTeam = V.team;

  if (!me) {
    return (
      <View style={{ flex: 1, backgroundColor: T.appBg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={T.brand} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: T.appBg }}>
    <BgLogo />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 120 }}>
      <Header title="Profile" large />

      {/* Identity card */}
      <View style={{ paddingHorizontal: 18 }}>
        <Card style={{ padding: 20, flexDirection: 'row', gap: 16, alignItems: 'center', position: 'relative', overflow: 'hidden' }}>
          <Watercolor corner="tr" size={180} intensity={0.55} />
          <View style={{ position: 'relative' }}>
            <TileFace tile={me?.tile || 'plum'} size={64} />
          </View>
          <View style={{ flex: 1, position: 'relative' }}>
            <Eyebrow>{V.def.tagline}</Eyebrow>
            <SerifTitle size={22} style={{ marginTop: 4 }}>{me?.name}</SerifTitle>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <Chip variant={V.isPlayer ? 'default' : 'accent'} style={{ paddingVertical: 2, paddingHorizontal: 6 }}>
                <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1.2, textTransform: 'uppercase', color: V.isPlayer ? T.ink : '#6E4234' }}>
                  {V.def.chip}
                </Text>
              </Chip>
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkSoft, marginLeft: 4 }}>
                {myTeam ? myTeam.shortName : 'No team yet'}
              </Text>
            </View>
          </View>
        </Card>
      </View>

      {/* Contact card */}
      <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <ContactRow icon="mail" label="Email" value={me?.email || ''} href={`mailto:${me?.email}`} />
          <ContactRow icon="phone" label="Mobile" value={me?.phone || ''} href={`tel:${me?.phone?.replace(/\D/g, '')}`} divider />
        </Card>
      </View>

      {/* Settings */}
      <View style={{ paddingHorizontal: 18, paddingTop: 24 }}>
        <SectionLabel>Account</SectionLabel>
        <Card style={{ marginTop: 12, padding: 0, overflow: 'hidden' }}>
          <NavRow icon="profile" label="Edit profile" sub="Name, tile, contact" onPress={() => router.push('/edit-profile')} />
          {!V.isAdmin && (
            <NavRow icon="clock" label="Availability"
              sub={`Week by week \u00B7 ${weeksAnsweredCount(db, V.uid)} of ${seasonWeeks(db).length} weeks set`}
              onPress={() => router.push('/availability')}
              divider />
          )}
          <NavRow icon="book" label="Rules & About ALMA"
            sub={V.can.captainDocs ? 'Library, handbook, code of conduct' : 'Library, code of conduct'}
            onPress={() => router.push('/(tabs)/resources')}
            divider />
        </Card>
      </View>

      {/* Team Availability grid — all players */}
      {myTeam && (
        <TeamAvailabilityGrid db={db} myTeam={myTeam} />
      )}

      <View style={{ paddingHorizontal: 18, paddingTop: 20 }}>
        <TouchableOpacity onPress={() => Linking.openURL('https://www.almamahj.com/privacy')} style={{ alignItems: 'center', paddingBottom: 16 }}>
          <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.brand, textDecorationLine: 'underline' }}>
            Privacy Policy
          </Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
          <TouchableOpacity onPress={() => app.signOut()}>
            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: T.inkMute, letterSpacing: 1, textTransform: 'uppercase' }}>
              Sign out
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => {
            Alert.alert(
              'Delete Account',
              'This will permanently delete your profile, team memberships, and all personal data. This cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete My Account', style: 'destructive', onPress: async () => {
                  try {
                    if (session?.user) {
                      await Q.deleteUserData(session.user.id);
                    }
                    await app.signOut();
                  } catch (err: any) {
                    Alert.alert('Error', err.message || 'Failed to delete account');
                  }
                }},
              ]
            );
          }}>
            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(12), color: '#A0524A', letterSpacing: 1, textTransform: 'uppercase' }}>
              Delete account
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
    </View>
  );
}

function TeamAvailabilityGrid({ db, myTeam }: { db: any; myTeam: any }) {
  const T = useTheme();
  const SUBS = db.SUBSTITUTES || [];
  const roster = myTeam.roster.filter((uid: string) => !SUBS.includes(uid));
  const weeks = seasonWeeks(db);
  const slots = weeklySlots(db);
  const currentWeek = db.SEASON.currentWeek;
  const [fullScreen, setFullScreen] = useState(false);

  const visibleWeeks = weeks;

  if (!roster.length || !weeks.length || !slots.length) return null;

  const dotColor = (value: string | null) => {
    if (value === 'yes') return '#4B8E7A';
    if (value === 'if_needed') return '#C4A44E';
    if (value === 'no') return '#A0524A';
    return T.border;
  };

  // Build short slot labels (e.g. "Tue", "Sun")
  const slotShortLabels = slots.map(s => {
    const days = s.days || [];
    if (days.length === 1) {
      return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][days[0]] || '?';
    }
    return days.map((d: number) => ['Su','Mo','Tu','We','Th','Fr','Sa'][d]).join('/');
  });

  const colWidth = Math.max(28, Math.min(36, 120 / slots.length));

  return (
    <View style={{ paddingHorizontal: 18, paddingTop: 24 }}>
      <SectionLabel>Team Availability</SectionLabel>
      <Card style={{ marginTop: 12, padding: 0, overflow: 'hidden' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Header row — two levels: week + slots */}
            <View style={{ flexDirection: 'row' }}>
              <View style={{ width: 80, backgroundColor: T.surfaceAlt, borderBottomWidth: 1, borderColor: T.border }}>
                <View style={{ padding: 6 }}>
                  <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8), letterSpacing: 1, color: T.inkSoft }}>PLAYER</Text>
                </View>
              </View>
              {visibleWeeks.map(w => (
                <View key={w} style={{
                  borderBottomWidth: 1, borderColor: T.border,
                  borderLeftWidth: 1, borderLeftColor: T.border,
                  backgroundColor: w === currentWeek ? 'rgba(75,142,122,0.1)' : T.surfaceAlt,
                }}>
                  <View style={{ paddingVertical: 3, alignItems: 'center', borderBottomWidth: 1, borderColor: T.border }}>
                    <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1, color: w === currentWeek ? '#4B8E7A' : T.inkSoft }}>W{w}</Text>
                  </View>
                  <View style={{ flexDirection: 'row' }}>
                    {slots.map((s, si) => (
                      <View key={s.id} style={{
                        width: colWidth, paddingVertical: 2, alignItems: 'center',
                        borderLeftWidth: si > 0 ? 1 : 0, borderLeftColor: T.border,
                      }}>
                        <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(6.5), color: T.inkMute }}>{slotShortLabels[si]}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>

            {/* Player rows */}
            {roster.map((uid: string, ri: number) => {
              const p = db.PEOPLE[uid];
              if (!p) return null;
              const avail = slotAvailabilityOf(db, uid);
              return (
                <View key={uid} style={{ flexDirection: 'row', backgroundColor: ri % 2 === 0 ? '#fff' : T.surfaceAlt }}>
                  <View style={{ width: 80, paddingHorizontal: 6, paddingVertical: 6, justifyContent: 'center', borderBottomWidth: 1, borderColor: T.border }}>
                    <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(10.5), color: T.ink }} numberOfLines={1}>
                      {p.name.split(' ')[0]} {p.name.split(' ').slice(-1)[0]?.[0]}.
                    </Text>
                  </View>
                  {visibleWeeks.map(w => (
                    <View key={w} style={{
                      flexDirection: 'row', borderLeftWidth: 1, borderLeftColor: T.border,
                      borderBottomWidth: 1, borderColor: T.border,
                      backgroundColor: w === currentWeek ? 'rgba(75,142,122,0.03)' : undefined,
                    }}>
                      {slots.map((s, si) => {
                        const value = avail[weekSlotId(w, s.id)] || null;
                        return (
                          <View key={s.id} style={{
                            width: colWidth, paddingVertical: 4, alignItems: 'center', justifyContent: 'center',
                            borderLeftWidth: si > 0 ? 1 : 0, borderLeftColor: T.border,
                          }}>
                            <View style={{
                              width: 14, height: 14, borderRadius: 4,
                              backgroundColor: value ? dotColor(value) : 'transparent',
                              borderWidth: value ? 0 : 1, borderColor: T.border,
                              alignItems: 'center', justifyContent: 'center',
                            }}>
                              {value === 'yes' && <Text style={{ fontSize: 8, color: '#fff', fontWeight: 'bold' }}>✓</Text>}
                              {value === 'if_needed' && <Text style={{ fontSize: 8, color: '#fff', fontWeight: 'bold' }}>~</Text>}
                              {value === 'no' && <Text style={{ fontSize: 8, color: '#fff', fontWeight: 'bold' }}>✗</Text>}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Legend + full screen button */}
        <View style={{ padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4B8E7A' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8.5), color: T.inkSoft }}>Yes</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#C4A44E' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8.5), color: T.inkSoft }}>If needed</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#A0524A' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8.5), color: T.inkSoft }}>No</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: T.border }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(8.5), color: T.inkSoft }}>Not set</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => setFullScreen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="maximize" size={12} color={T.brand} />
            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(10), color: T.brand }}>Full screen</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Full screen modal */}
      <Modal visible={fullScreen} animationType="slide" transparent={false}>
        {(() => {
          const { width: screenW, height: screenH } = Dimensions.get('window');
          return (
        <View style={{
          width: screenH, height: screenW,
          transform: [{ rotate: '90deg' }, { translateX: (screenH - screenW) / 2 }, { translateY: (screenH - screenW) / 2 }],
          backgroundColor: T.appBg,
        }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 }}>
            <Text style={{ fontFamily: ALMA_FONTS.display, fontSize: fs(18), letterSpacing: 2, color: T.ink }}>TEAM AVAILABILITY</Text>
            <TouchableOpacity onPress={() => setFullScreen(false)} style={{ padding: 8 }}>
              <Icon name="x" size={20} color={T.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View>
                {/* Header row */}
                <View style={{ flexDirection: 'row' }}>
                  <View style={{ width: 90, backgroundColor: T.surfaceAlt, borderBottomWidth: 1, borderColor: T.border }}>
                    <View style={{ padding: 8 }}>
                      <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(9), letterSpacing: 1, color: T.inkSoft }}>PLAYER</Text>
                    </View>
                  </View>
                  {visibleWeeks.map(w => (
                    <View key={w} style={{
                      borderBottomWidth: 1, borderColor: T.border,
                      borderLeftWidth: 1, borderLeftColor: T.border,
                      backgroundColor: w === currentWeek ? 'rgba(75,142,122,0.1)' : T.surfaceAlt,
                    }}>
                      <View style={{ paddingVertical: 4, alignItems: 'center', borderBottomWidth: 1, borderColor: T.border }}>
                        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(9), letterSpacing: 1, color: w === currentWeek ? '#4B8E7A' : T.inkSoft }}>W{w}</Text>
                      </View>
                      <View style={{ flexDirection: 'row' }}>
                        {slots.map((s, si) => (
                          <View key={s.id} style={{
                            width: 36, paddingVertical: 3, alignItems: 'center',
                            borderLeftWidth: si > 0 ? 1 : 0, borderLeftColor: T.border,
                          }}>
                            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(7.5), color: T.inkMute }}>{slotShortLabels[si]}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>

                {/* Player rows */}
                {roster.map((uid: string, ri: number) => {
                  const p = db.PEOPLE[uid];
                  if (!p) return null;
                  const avail = slotAvailabilityOf(db, uid);
                  return (
                    <View key={uid} style={{ flexDirection: 'row', backgroundColor: ri % 2 === 0 ? '#fff' : T.surfaceAlt }}>
                      <View style={{ width: 90, paddingHorizontal: 8, paddingVertical: 8, justifyContent: 'center', borderBottomWidth: 1, borderColor: T.border }}>
                        <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(12), color: T.ink }} numberOfLines={1}>
                          {p.name.split(' ')[0]} {p.name.split(' ').slice(-1)[0]?.[0]}.
                        </Text>
                      </View>
                      {visibleWeeks.map(w => (
                        <View key={w} style={{
                          flexDirection: 'row', borderLeftWidth: 1, borderLeftColor: T.border,
                          borderBottomWidth: 1, borderColor: T.border,
                          backgroundColor: w === currentWeek ? 'rgba(75,142,122,0.03)' : undefined,
                        }}>
                          {slots.map((s, si) => {
                            const value = avail[weekSlotId(w, s.id)] || null;
                            return (
                              <View key={s.id} style={{
                                width: 36, paddingVertical: 5, alignItems: 'center', justifyContent: 'center',
                                borderLeftWidth: si > 0 ? 1 : 0, borderLeftColor: T.border,
                              }}>
                                <View style={{
                                  width: 18, height: 18, borderRadius: 5,
                                  backgroundColor: value ? dotColor(value) : 'transparent',
                                  borderWidth: value ? 0 : 1, borderColor: T.border,
                                  alignItems: 'center', justifyContent: 'center',
                                }}>
                                  {value === 'yes' && <Text style={{ fontSize: 10, color: '#fff', fontWeight: 'bold' }}>✓</Text>}
                                  {value === 'if_needed' && <Text style={{ fontSize: 10, color: '#fff', fontWeight: 'bold' }}>~</Text>}
                                  {value === 'no' && <Text style={{ fontSize: 10, color: '#fff', fontWeight: 'bold' }}>✗</Text>}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </ScrollView>

          {/* Legend */}
          <View style={{ padding: 16, flexDirection: 'row', gap: 14, justifyContent: 'center', borderTopWidth: 1, borderColor: T.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#4B8E7A' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: T.inkSoft }}>Available</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#C4A44E' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: T.inkSoft }}>If needed</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#A0524A' }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: T.inkSoft }}>Unavailable</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: T.border }} />
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: T.inkSoft }}>Not set</Text>
            </View>
          </View>
        </View>
          );
        })()}
      </Modal>
    </View>
  );
}

function RoleSwitcher() {
  const T = useTheme();
  const router = useRouter();
  const { role, app, db } = useApp();
  const roles = [
    { id: 'captain', label: 'Captain', who: db.PEOPLE[db.CAPTAIN_USER]?.name },
    { id: 'player',  label: 'Player',  who: db.PEOPLE[db.PLAYER_USER]?.name },
    { id: 'admin',   label: 'Admin',   who: db.PEOPLE[db.ADMIN_USER]?.name },
  ];

  return (
    <Card style={{ marginTop: 12, padding: 12, gap: 8 }}>
      <Eyebrow>Viewing as</Eyebrow>
      {roles.map(r => {
        const on = r.id === role;
        return (
          <TouchableOpacity key={r.id} onPress={() => app.setRole(r.id)}
            style={{
              flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
              padding: 10, borderRadius: 10,
              backgroundColor: on ? T.brand : T.surface,
              borderWidth: 1, borderColor: on ? T.brand : T.border,
            }}>
            <View>
              <Text style={{ fontFamily: ALMA_FONTS.uiSemiBold, fontSize: fs(13), color: on ? T.inkOnDeep : T.ink }}>{r.label}</Text>
              <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(10), color: on ? 'rgba(239,234,217,0.7)' : T.inkSoft, marginTop: 1 }}>{r.who}</Text>
            </View>
            {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: T.inkOnDeep }} />}
          </TouchableOpacity>
        );
      })}

      <View style={{ height: 1, backgroundColor: T.border, marginVertical: 4 }} />
      <Eyebrow>Flows</Eyebrow>
      <TouchableOpacity onPress={() => router.push('/(auth)/sign-in')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Welcome / Sign-in screen</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/(auth)/sign-up')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Sign-up flow</Text>
      </TouchableOpacity>

      <View style={{ height: 1, backgroundColor: T.border, marginVertical: 4 }} />
      <Eyebrow>Season phases</Eyebrow>
      <TouchableOpacity onPress={() => router.push('/preseason')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Preseason</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/season-over')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Season over</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/champion')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Champion celebration</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/admin')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.border }}>
        <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(12), color: T.ink }}>Admin console</Text>
      </TouchableOpacity>
    </Card>
  );
}
