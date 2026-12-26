import {
  customInterestSchema,
  interestByKey,
  interestLabel,
  linkedInterests,
  MAX_CUSTOM_INTERESTS,
  MAX_INTERESTS,
  namedInterest,
  searchInterests,
  type AgeBand,
} from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { PageContainer, PillButton, SearchBar, Text } from '@/components';
import { Check, Plus } from '@/components/icons';
import { palette, radius, space, useReducedMotion, useTheme } from '@/theme';

import { interestImage, interestLook, OWN_LOOK } from './interestLook';
import {
  firstTiles,
  isOwn,
  moreTiles,
  OWN,
  ownText,
  putFirst,
  slideIn,
  tileColumns,
} from './tileGrid';

const GAP = space.sm;
const LABEL = 40;

type Props = {
  selected: string[];
  /** Interests typed in the person's own words. */
  custom: string[];
  onChange: (selected: string[], custom: string[]) => void;
  band: AgeBand | null;
  /** Said under the tiles, next to the Continue button. */
  onNote: (note: string) => void;
};

/**
 * "What do you like doing?" Photo tiles to pick from. Picking one slides in a few related ones in
 * the row below it; the search bar finds any interest, and adds what is not in the list.
 */
export function InterestTiles({ selected, custom, onChange, band, onNote }: Props) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = useRef({ y: 0, height: 0 });
  const [width, setWidth] = useState(0);
  const [order, setOrder] = useState<string[] | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cols = tileColumns(width);
  const size = width ? Math.floor((width - GAP * (cols - 1)) / cols) : 0;
  const picked = new Set([...selected, ...custom.map((c) => OWN + c)]);
  const count = picked.size;
  const q = query.trim();
  const found = q ? searchInterests(q, band).slice(0, cols * 6) : [];
  const known = q ? namedInterest(q, band) : null;
  const already = custom.some((c) => c.toLowerCase() === q.toLowerCase());
  const tiles = q ? found.map((i) => i.key) : (order ?? []);

  function onWidth(next: number) {
    setWidth(next);
    setOrder((o) => o ?? firstTiles([...picked], tileColumns(next), band));
  }

  function toggle(id: string, index: number) {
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
    if (count >= MAX_INTERESTS)
      return onNote(`${MAX_INTERESTS} is the most. Tap one to remove it.`);
    if (isOwn(id)) onChange(selected, [...custom, ownText(id)]);
    else onChange([...selected, id], custom);
    if (q) {
      setOrder((o) => putFirst(o ?? [], id, cols, band));
      return onNote(`${labelOf(id)} added`);
    }
    const next = slideIn(order ?? [], id, cols, band);
    setOrder(next.order);
    setFresh(new Set(next.added));
    onNote(
      next.added.length ? `More like ${labelOf(id)}: ${next.added.map(labelOf).join(', ')}` : '',
    );
    // Bring the first new row into view when it would land below the fold.
    const row = Math.floor(index / cols) + 1;
    const bottom = (row + 1) * (size + LABEL + GAP) + space.md;
    if (next.added.length && bottom > view.current.y + view.current.height)
      setTimeout(
        () => scroller.current?.scrollTo({ y: bottom - view.current.height, animated: !reduced }),
        60,
      );
  }

  function addOwn() {
    const parsed = customInterestSchema.safeParse(q);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Try other words');
    if (count >= MAX_INTERESTS || custom.length >= MAX_CUSTOM_INTERESTS)
      return setError('That is the most you can add. Remove one first.');
    onChange(selected, [...custom, parsed.data]);
    setOrder((o) => putFirst(o ?? [], OWN + parsed.data, cols, band));
    const near = linkedInterests(parsed.data, band);
    onNote(
      near.length
        ? `${parsed.data} added, next to ${near.map((i) => i.label).join(', ')}`
        : `${parsed.data} added. We will look for places with those words.`,
    );
    setQuery('');
    scroller.current?.scrollTo({ y: 0, animated: false });
  }

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    view.current = { y: contentOffset.y, height: layoutMeasurement.height };
    if (!q && order && layoutMeasurement.height + contentOffset.y > contentSize.height - 500) {
      const next = moreTiles(order, cols * 3, cols, band);
      if (next.length > order.length) setOrder(next);
    }
  };

  return (
    <View style={styles.fill}>
      <PageContainer style={styles.search}>
        <SearchBar
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setError(null);
          }}
          placeholder="Search, or type anything you like"
          label="Search interests, or type your own"
          onSubmit={() => {
            if (known && !picked.has(known.key)) toggle(known.key, 0);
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
      <ScrollView
        ref={scroller}
        onScroll={onScroll}
        onLayout={(e) => {
          view.current.height = e.nativeEvent.layout.height;
        }}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
      >
        <PageContainer style={styles.page}>
          <View
            onLayout={(e) => onWidth(Math.floor(e.nativeEvent.layout.width))}
            style={styles.grid}
            role="group"
            aria-label={q ? `Interests matching ${q}` : 'Interests'}
          >
            {size
              ? tiles.map((id, i) => (
                  <Tile
                    key={id}
                    id={id}
                    size={size}
                    on={picked.has(id)}
                    slide={!q && !reduced && fresh.has(id)}
                    onPress={() => toggle(id, i)}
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

const labelOf = (id: string) => (isOwn(id) ? ownText(id) : interestLabel(id));

function Tile({
  id,
  size,
  on,
  slide,
  onPress,
}: {
  id: string;
  size: number;
  on: boolean;
  slide: boolean;
  onPress: () => void;
}) {
  const interest = isOwn(id) ? undefined : interestByKey(id);
  const look = interest ? interestLook(interest) : OWN_LOOK;
  const url = interest ? interestImage(interest) : null;
  const [broken, setBroken] = useState(false);
  const p = useSharedValue(slide ? 0 : 1);
  useEffect(() => {
    if (slide) p.set(withTiming(1, { duration: 260 }));
  }, [p, slide]);
  const moving = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: (1 - p.get()) * -24 }],
  }));
  const label = labelOf(id);
  const a11y =
    Platform.OS === 'web'
      ? { role: 'checkbox' as const, 'aria-checked': on }
      : { accessibilityRole: 'checkbox' as const, accessibilityState: { checked: on } };
  return (
    <Animated.View style={[{ width: size }, moving]}>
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
    </Animated.View>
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
