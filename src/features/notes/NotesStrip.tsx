import { NOTE_KIND_LABELS } from '@kaki/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Heart, Plus, PressableScale, SurfaceContext, Text } from '@/components';
import type { Group, Person, StatusNote } from '@/lib/backend';
import { palette, radius, space } from '@/theme';

export type StripKey = 'all' | `p:${string}` | `g:${string}`;

type Props = {
  me: { id: string; displayName: string; avatarUrl: string | null } | null;
  myNote: StatusNote | null;
  friends: readonly Person[];
  notes: ReadonlyMap<string, StatusNote>;
  /** Mutual hearts per friend id and per group id (badges). */
  mutualCount: ReadonlyMap<string, number>;
  groups?: readonly Group[];
  selected?: StripKey;
  onSelect: (key: StripKey) => void;
  onEditNote: () => void;
};

const COL = 92;
const AV = 60;

/**
 * Notes along the top, the way a messages inbox shows them: your note first, then friends
 * (those with a note first), then groups. Each circle carries a red badge with the mutual hearts
 * you share. Tapping a circle picks it (the mutual hearts list below filters to it).
 */
export function NotesStrip({
  me,
  myNote,
  friends,
  notes,
  mutualCount,
  groups = [],
  selected = 'all',
  onSelect,
  onEditNote,
}: Props) {
  const ordered = [...friends].sort(
    (a, b) =>
      Number(notes.has(b.id)) - Number(notes.has(a.id)) ||
      (mutualCount.get(b.id) ?? 0) - (mutualCount.get(a.id) ?? 0) ||
      a.displayName.localeCompare(b.displayName),
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel="Notes and mutual hearts"
    >
      {me ? (
        <Circle
          label="Your note"
          bubble={myNote?.body ?? 'Share a note…'}
          kind={myNote ? NOTE_KIND_LABELS[myNote.kind] : null}
          muted={!myNote}
          onPress={onEditNote}
          hint={myNote ? 'Change or remove your note' : 'Share a hidden gem or a good deal'}
        >
          <Avatar name={me.displayName} url={me.avatarUrl} seed={me.id} size={AV} />
          <View style={styles.plus}>
            <Plus size={12} color={palette.white} strokeWidth={3} />
          </View>
        </Circle>
      ) : null}
      {ordered.map((f) => {
        const n = notes.get(f.id);
        const key: StripKey = `p:${f.id}`;
        return (
          <Circle
            key={f.id}
            label={f.displayName.split(' ')[0] ?? f.displayName}
            bubble={n?.body ?? null}
            kind={n ? NOTE_KIND_LABELS[n.kind] : null}
            selected={selected === key}
            count={mutualCount.get(f.id) ?? 0}
            onPress={() => onSelect(selected === key ? 'all' : key)}
            hint="Shows the mutual hearts you share"
          >
            <Avatar name={f.displayName} url={f.avatarUrl} seed={f.id} size={AV} />
          </Circle>
        );
      })}
      {groups.map((g) => {
        const key: StripKey = `g:${g.id}`;
        const count = mutualCount.get(g.id) ?? 0;
        const [a, b] = g.members;
        return (
          <Circle
            key={g.id}
            label={g.name}
            bubble={count ? `${count} in common` : null}
            kind="Group"
            selected={selected === key}
            count={count}
            onPress={() => onSelect(selected === key ? 'all' : key)}
            hint="Shows the places people in this group hearted"
          >
            <View style={styles.groupAv}>
              {a ? (
                <View style={styles.groupBack}>
                  <Avatar name={a.displayName} url={a.avatarUrl} seed={a.id} size={42} />
                </View>
              ) : null}
              <View style={styles.groupFront}>
                <Avatar
                  name={b?.displayName ?? g.name}
                  url={b?.avatarUrl}
                  seed={b?.id ?? g.id}
                  size={42}
                />
              </View>
            </View>
          </Circle>
        );
      })}
    </ScrollView>
  );
}

function Circle({
  label,
  bubble,
  kind,
  muted = false,
  selected = false,
  count = 0,
  onPress,
  hint,
  children,
}: {
  label: string;
  bubble: string | null;
  kind: string | null;
  muted?: boolean;
  selected?: boolean;
  count?: number;
  onPress: () => void;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      style={styles.col}
    >
      <View style={styles.bubbleSlot}>
        {bubble ? (
          <SurfaceContext.Provider value="light">
            <View style={styles.bubble}>
              {kind ? (
                <Text variant="overline" tone="accent" numberOfLines={1} style={styles.kind}>
                  {kind}
                </Text>
              ) : null}
              <Text
                variant="caption"
                tone={muted ? 'secondary' : undefined}
                numberOfLines={kind ? 2 : 3}
                style={styles.bubbleText}
              >
                {bubble}
              </Text>
              <View style={styles.tail} />
            </View>
          </SurfaceContext.Provider>
        ) : null}
      </View>
      <View style={[styles.ring, selected && styles.ringOn]}>
        {children}
        {count > 0 ? (
          <View style={styles.badge}>
            <Heart size={9} color={palette.white} fill={palette.white} />
            <Text variant="caption" tone="white" style={styles.badgeText}>
              {count}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={1} style={styles.name}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.xs, paddingVertical: space.xxs, paddingRight: space.sm },
  col: { width: COL, alignItems: 'center' },
  bubbleSlot: { height: 64, justifyContent: 'flex-end', marginBottom: -6, zIndex: 1 },
  // White in light and dark mode, so its text uses the light surface's colours.
  bubble: {
    maxWidth: COL,
    backgroundColor: palette.white,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: palette.ink,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  kind: { fontSize: 13, lineHeight: 16 },
  bubbleText: { fontSize: 13, lineHeight: 16 },
  tail: {
    position: 'absolute',
    bottom: -4,
    left: 14,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.white,
  },
  ring: {
    width: AV + 8,
    height: AV + 8,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOn: { borderColor: palette.signal },
  plus: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: palette.signalText,
    borderWidth: 2,
    borderColor: palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    // Deep red: white 10px text on signal red fails AA; on signal-deep it passes (7:1).
    backgroundColor: palette.signalDeep,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.white,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: { fontSize: 13, lineHeight: 16, fontFamily: 'Inter_600SemiBold' },
  name: { marginTop: 2, maxWidth: COL, textAlign: 'center' },
  groupAv: { width: AV, height: AV },
  groupBack: { position: 'absolute', left: 0, top: 0 },
  groupFront: { position: 'absolute', right: 0, bottom: 0 },
});
