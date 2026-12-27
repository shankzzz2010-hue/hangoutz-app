import {
  customInterestSchema,
  interestByKey,
  interestLabel,
  interestsInTopic,
  MAX_CUSTOM_INTERESTS,
  MAX_INTERESTS,
  namedInterest,
  searchInterests,
  topicLabel,
  type AgeBand,
  type TopicKey,
} from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PageContainer, PillButton, SearchBar, Text } from '@/components';
import { Check, Plus } from '@/components/icons';
import { palette, radius, space, useTheme } from '@/theme';

import { interestImage, interestLook, OWN_LOOK } from './interestLook';

const GAP = space.sm;
const LABEL = 40;

type Props = {
  /** The Explore topic being asked about. */
  topic: TopicKey;
  selected: string[];
  /** Interests typed in the person's own words. */
  custom: string[];
  onChange: (selected: string[], custom: string[]) => void;
  band: AgeBand | null;
  /** Said under the tiles, next to the button. */
  onNote: (note: string) => void;
};

/**
 * Everything there is to like in one topic, to tap on or off. Nothing moves under a finger. The
 * search bar looks through every topic, and adds what is not in the list.
 */
export function InterestTiles({ topic, selected, custom, onChange, band, onNote }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cols = width < 480 ? 3 : width < 680 ? 4 : width < 860 ? 5 : 6;
  const size = width ? Math.floor((width - GAP * (cols - 1)) / cols) : 0;
  const picked = new Set([...selected, ...custom.map((c) => OWN + c)]);
  const q = query.trim();
  const found = q ? searchInterests(q, band).slice(0, cols * 6) : interestsInTopic(topic, band);
  const known = q ? namedInterest(q, band) : null;
  const already = custom.some((c) => c.toLowerCase() === q.toLowerCase());
  const tiles = [...(q ? [] : custom.map((c) => OWN + c)), ...found.map((i) => i.key)];

  function toggle(id: string) {
    if (picked.has(id)) {
      onNote(`${labelOf(id)} removed`);
      return isOwn(id)
        ? onChange(
            selected,
            custom.filter((c) => OWN + c !== id),
          )
        : onChange(
            selected.filter((k) => k !== id),
            custom,
          );
    }
    if (picked.size >= MAX_INTERESTS)
      return onNote(`${MAX_INTERESTS} is the most. Tap one to remove it.`);
    onNote(`${labelOf(id)} added`);
    if (isOwn(id)) onChange(selected, [...custom, ownText(id)]);
    else onChange([...selected, id], custom);
  }

  function addOwn() {
    const parsed = customInterestSchema.safeParse(q);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Try other words');
    if (picked.size >= MAX_INTERESTS || custom.length >= MAX_CUSTOM_INTERESTS)
      return setError('That is the most you can add. Remove one first.');
    onChange(selected, [...custom, parsed.data]);
    onNote(`${parsed.data} added. We will look for places with those words.`);
    setQuery('');
  }

  return (
    <View style={styles.fill}>
      <PageContainer style={styles.search}>
        <SearchBar
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setError(null);
          }}
          placeholder="Search all, or type anything you like"
          label="Search interests, or type your own"
          onSubmit={() => {
            if (known && !picked.has(known.key)) toggle(known.key);
            else if (q && !known && !already) addOwn();
          }}
        />
        {q && !known && !already ? (
          <PillButton
            label={`Add “${q}”`}
            iconLeft={Plus}
            size="sm"
            variant="ink"
            onPress={addOwn}
          />
        ) : null}
        {error ? (
          <Text variant="caption" tone="accent" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </PageContainer>
      {/* A new topic starts at its top. */}
      <ScrollView key={topic} keyboardShouldPersistTaps="handled">
        <PageContainer style={styles.page}>
          <View
            onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
            style={styles.grid}
            role="group"
            aria-label={q ? `Interests matching ${q}` : topicLabel(topic)}
          >
            {size
              ? tiles.map((id) => (
                  <Tile
                    key={id}
                    id={id}
                    size={size}
                    on={picked.has(id)}
                    onPress={() => toggle(id)}
                  />
                ))
              : null}
          </View>
          {q && !found.length ? (
            <Text style={{ color: colors.onBackgroundMuted }}>
              {already
                ? `You already added “${q}”.`
                : `“${q}” isn’t in our list yet. Add it and we will use your words to find places.`}
            </Text>
          ) : null}
        </PageContainer>
      </ScrollView>
    </View>
  );
}

/** An interest someone typed, in the same list as the keys. */
const OWN = 'own:';
const isOwn = (id: string) => id.startsWith(OWN);
const ownText = (id: string) => id.slice(OWN.length);
const labelOf = (id: string) => (isOwn(id) ? ownText(id) : interestLabel(id));

function Tile({
  id,
  size,
  on,
  onPress,
}: {
  id: string;
  size: number;
  on: boolean;
  onPress: () => void;
}) {
  const interest = isOwn(id) ? undefined : interestByKey(id);
  const look = interest ? interestLook(interest) : OWN_LOOK;
  const url = interest ? interestImage(interest) : null;
  const [broken, setBroken] = useState(false);
  const label = labelOf(id);
  const a11y =
    Platform.OS === 'web'
      ? { role: 'checkbox' as const, 'aria-checked': on }
      : { accessibilityRole: 'checkbox' as const, accessibilityState: { checked: on } };
  return (
    <View style={{ width: size }}>
      <Pressable
        {...a11y}
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
      >
        <View
          style={[
            styles.photo,
            { height: size },
            on && { borderColor: palette.signal, borderWidth: 3 },
          ]}
        >
          <LinearGradient colors={look.tint} style={[StyleSheet.absoluteFill, styles.center]}>
            <look.icon
              size={Math.round(size / 3)}
              color="rgba(255,255,255,0.92)"
              strokeWidth={1.5}
            />
          </LinearGradient>
          {url && !broken ? (
            <Image
              source={url}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={120}
              accessible={false}
              accessibilityLabel=""
              onError={() => setBroken(true)}
            />
          ) : null}
          {on ? (
            <View style={styles.tick}>
              <Check size={16} color={palette.white} strokeWidth={3} />
            </View>
          ) : null}
        </View>
        <Text variant="caption" numberOfLines={2} style={[styles.label, on && styles.bold]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  search: { gap: space.xs, paddingBottom: space.sm, alignItems: 'stretch' },
  page: { paddingBottom: space.xl, gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: GAP },
  tile: { gap: 4 },
  pressed: { opacity: 0.8 },
  photo: { width: '100%', borderRadius: radius.card, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  tick: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center', height: LABEL - 4, lineHeight: 17 },
  bold: { fontWeight: '700' },
});
