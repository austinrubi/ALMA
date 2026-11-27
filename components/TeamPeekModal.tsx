import React, { useState } from 'react';
import { View, ScrollView, Text, TouchableOpacity, Modal, Linking } from 'react-native';
import { useTheme, ALMA_FONTS, fs } from '../lib/theme';
import { isCaptainOf } from '../lib/roles';
import { Card, Eyebrow, DisplayCaps, Chip, Avatar, Watercolor, Icon, Button } from './ui';
import { ContactRow } from './ContactRow';

interface TeamPeekModalProps {
  db: any;
  teamId: string;
  onClose: () => void;
}

export function TeamPeekModal({ db, teamId, onClose }: TeamPeekModalProps) {
  const T = useTheme();
  const [expandedPlayer, setExpandedPlayer] = useState<string | null>(null);
  const team = db.TEAMS.find((t: any) => t.id === teamId);
  if (!team) return null;

  const captains = team.captains || [];
  const roster = (team.roster || []).map((uid: string) => db.PEOPLE[uid]).filter(Boolean);
  const captainList = roster.filter((p: any) => captains.includes(p.id));
  const playerList = roster.filter((p: any) => !captains.includes(p.id));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,34,48,0.55)', justifyContent: 'flex-end' }}>
        <TouchableOpacity activeOpacity={1} onPress={onClose} style={{ flex: 1 }} />
        <View style={{
          backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
          paddingTop: 20, maxHeight: '85%', width: '100%',
        }}>
          <ScrollView showsVerticalScrollIndicator={true} nestedScrollEnabled bounces contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 40 }}>
            <View style={{ width: 36, height: 4, borderRadius: 999, backgroundColor: T.borderStrong, alignSelf: 'center', marginBottom: 18 }} />

            {/* Team header */}
            <View style={{ position: 'relative', overflow: 'hidden' }}>
              <Watercolor corner="tr" size={160} intensity={0.5} />
              <Eyebrow>{team.home || 'Home venue not set'}</Eyebrow>
              <DisplayCaps size={22} style={{ marginTop: 6 }}>{team.name}</DisplayCaps>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <Chip variant="default">
                  <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(9), letterSpacing: 1.2, color: T.ink }}>
                    {roster.length} {roster.length === 1 ? 'player' : 'players'}
                  </Text>
                </Chip>
                <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft }}>
                  {team.points?.toLocaleString() || 0} pts
                </Text>
              </View>
            </View>

            {/* Captains */}
            {captainList.length > 0 && (
              <View style={{ marginTop: 20 }}>
                <Eyebrow>{captainList.length === 1 ? 'Captain' : 'Captains'}</Eyebrow>
                <View style={{ gap: 8, marginTop: 8 }}>
                  {captainList.map((p: any) => (
                    <TouchableOpacity key={p.id} activeOpacity={0.7} onPress={() => setExpandedPlayer(expandedPlayer === p.id ? null : p.id)}>
                      <View style={{
                        padding: 12, backgroundColor: T.surfaceTint, borderRadius: 12, overflow: 'hidden',
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Avatar initials={p.initials} tile={p.tile} size={40} tint={p.tint} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(15), color: T.ink }}>{p.name}</Text>
                            <Text style={{ fontFamily: ALMA_FONTS.ui, fontSize: fs(11), color: T.inkSoft, marginTop: 1 }}>Captain · Tap for contact</Text>
                          </View>
                          <Chip variant="accent">
                            <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(8), letterSpacing: 1.2, color: '#6E4234' }}>Captain</Text>
                          </Chip>
                        </View>
                        {expandedPlayer === p.id && (
                          <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: T.border }}>
                            {p.phone ? <ContactRow icon="phone" label="Mobile" value={p.phone} href={`tel:${p.phone.replace(/\D/g, '')}`} /> : null}
                            {p.email ? <ContactRow icon="mail" label="Email" value={p.email} href={`mailto:${p.email}`} divider={!!p.phone} /> : null}
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Players */}
            {playerList.length > 0 && (
              <View style={{ marginTop: 18 }}>
                <Eyebrow>Players</Eyebrow>
                <Card style={{ marginTop: 8, padding: 0, overflow: 'hidden' }}>
                  {playerList.map((p: any, i: number) => (
                    <TouchableOpacity key={p.id} activeOpacity={0.7} onPress={() => setExpandedPlayer(expandedPlayer === p.id ? null : p.id)}>
                      <View style={{
                        paddingVertical: 10, paddingHorizontal: 14,
                        borderTopWidth: i > 0 ? 1 : 0, borderTopColor: T.border,
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Avatar initials={p.initials} tile={p.tile} size={36} tint={p.tint} />
                          <Text style={{ fontFamily: ALMA_FONTS.serifSemiBold, fontSize: fs(14), color: T.ink, flex: 1 }}>{p.name}</Text>
                          <Icon name="chevronRight" size={14} color={T.inkMute} />
                        </View>
                        {expandedPlayer === p.id && (
                          <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: T.border }}>
                            {p.phone ? <ContactRow icon="phone" label="Mobile" value={p.phone} href={`tel:${p.phone.replace(/\D/g, '')}`} /> : null}
                            {p.email ? <ContactRow icon="mail" label="Email" value={p.email} href={`mailto:${p.email}`} divider={!!p.phone} /> : null}
                            {!p.phone && !p.email && (
                              <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(13), color: T.inkSoft, paddingVertical: 8 }}>No contact info available.</Text>
                            )}
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </Card>
              </View>
            )}

            {roster.length === 0 && (
              <Text style={{ fontFamily: ALMA_FONTS.serifItalic, fontSize: fs(14), color: T.inkSoft, marginTop: 18 }}>
                No players on this roster yet.
              </Text>
            )}
          </ScrollView>

          <View style={{ marginTop: 14, paddingHorizontal: 22 }}>
            <Button variant="secondary" fullWidth onPress={onClose}>
              <Text style={{ fontFamily: ALMA_FONTS.uiMedium, fontSize: fs(14), color: T.ink }}>Close</Text>
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Tappable team name that opens the TeamPeekModal.
 *  The Modal is rendered inside a plain View wrapper (not inside Text)
 *  so it gets full-screen layout regardless of where the component is used. */
export function TappableTeamName({ db, teamId, children, style }: { db: any; teamId: string; children: React.ReactNode; style?: any }) {
  const T = useTheme();
  const [open, setOpen] = React.useState(false);
  return (
    <View style={{ flexDirection: 'row', flexShrink: 1 }}>
      <Text onPress={() => setOpen(true)} style={[{ textDecorationLine: 'underline', textDecorationColor: T.border }, style]}>
        {children}
      </Text>
      {open && <TeamPeekModal db={db} teamId={teamId} onClose={() => setOpen(false)} />}
    </View>
  );
}
