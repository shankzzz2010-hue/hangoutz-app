import type { FriendSummary } from '@kaki/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { Avatar, EasedGradient, PressableScale, Text } from '@/components';
import { useWheelGuard } from '@/components/useWheelGuard';
import { radius, space, useReducedMotion, useTheme } from '@/theme';

import type { ExploreJudged } from './useExplore';

const WEB = Platform.OS === 'web';
const ROW = 60;
const ROWS = 5;
const MIDDLE = Math.floor(ROWS / 2);
/** How far each row turns away from you: a drum, not a list. */
const TURN = 24;

export type FriendPick = { judged: ExploreJudged; friends: readonly FriendSummary[] };

/**
 * What friends hearted, on a wheel you spin (founder request 2026-12-26). It snaps like a slot
 * machine, and whatever stops in the middle is shown in full beside it. Screen readers get one
 * control that goes up and down.
 */
export function FriendWheel({
  picks,
  children,
}: {
  picks: readonly FriendPick[];
  /** The card for the one in the middle. */
  children: (pick: FriendPick) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const ref = useRef<Animated.ScrollView>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Start one in, so there is something above and below and it plainly turns.
  const [at, setAt] = useState(() => Math.min(MIDDLE, picks.length - 1));
  const index = Math.min(at, picks.length - 1);
  const y = useSharedValue(index * ROW);
  useWheelGuard(ref);

  const go = useCallback(
    (i: number, animated = true) => {
      const to = Math.max(0, Math.min(picks.length - 1, i));
      ref.current?.scrollTo({ y: to * ROW, animated: animated && !reduced });
      setAt(to);
    },
    [picks.length, reduced],
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) ref.current?.scrollTo({ y: index * ROW, animated: false });
    first.current = false;
    return () => {
      if (settle.current) clearTimeout(settle.current);
    };
  }, [index]);

  // Browsers do not say when a flick has stopped: look shortly after the last movement.
  const later = (top: number) => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => setAt(Math.max(0, Math.min(picks.length - 1, Math.round(top / ROW)))), 120); // prettier-ignore
  };
  const track = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
    if (WEB) runOnJS(later)(e.contentOffset.y);
  });
  const land = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setAt(Math.max(0, Math.min(picks.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW))));

  const now = picks[index];
  if (!now) return null;
  const who = (p: FriendPick) =>
    p.friends
      .slice(0, 2)
      .map((f) => f.displayName.split(' ')[0])
      .join(' and ') + (p.friends.length > 2 ? ` and ${p.friends.length - 2} more` : '');

  return (
    <View style={styles.row}>
      <View
        testID="friend-wheel"
        style={[styles.drum, { backgroundColor: colors.raised, borderColor: colors.line }]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="What your friends like"
        accessibilityValue={{ text: `${now.judged.card.name}, ${who(now)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          go(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
        }
        {...((WEB
          ? {
              tabIndex: 0 as const,
              'aria-valuenow': index + 1,
              'aria-valuemin': 1,
              'aria-valuemax': picks.length,
              'aria-valuetext': `${now.judged.card.name}, ${who(now)}`,
              onKeyDown: (e: { key: string; preventDefault: () => void }) => {
                const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                go(index + d);
              },
            }
          : {}) as object)}
      >
        <View
          pointerEvents="none"
          style={[styles.band, { backgroundColor: colors.background, borderColor: colors.line }]}
        />
        <Animated.ScrollView
          ref={ref}
          showsVerticalScrollIndicator={false}
          snapToInterval={ROW}
          decelerationRate="fast"
          onScroll={track}
          scrollEventThrottle={16}
          onMomentumScrollEnd={land}
          contentContainerStyle={styles.pad}
          importantForAccessibility="no-hide-descendants"
          style={WEB ? styles.webSnap : undefined}
        >
          {picks.map((p, i) => (
            <Row
              key={p.judged.card.key}
              pick={p}
              who={who(p)}
              i={i}
              y={y}
              on={i === index}
              flat={reduced}
              onPress={() => go(i)}
            />
          ))}
        </Animated.ScrollView>
        <EasedGradient
          from={colors.raised}
          to="transparent"
          style={[styles.fade, styles.top]}
          pointerEvents="none"
        />
        <EasedGradient
          from="transparent"
          to={colors.raised}
          style={[styles.fade, styles.bottom]}
          pointerEvents="none"
        />
      </View>
      {children(now)}
    </View>
  );
}

function Row(props: {
  pick: FriendPick;
  who: string;
  i: number;
  y: SharedValue<number>;
  on: boolean;
  flat: boolean;
  onPress: () => void;
}) {
  const { pick, i, y, flat } = props;
  const { colors } = useTheme();
  const turn = useAnimatedStyle(() => {
    const off = i - y.get() / ROW;
    const far = Math.min(3, Math.abs(off));
    if (flat) return { opacity: interpolate(far, [0, 1, 2], [1, 0.7, 0.45]) };
    return {
      opacity: interpolate(far, [0, 1, 2, 3], [1, 0.72, 0.42, 0]),
      transform: [
        { perspective: 420 },
        // Rows further round the drum sit closer together.
        { translateY: -off * far * 5 },
        { rotateX: `${Math.max(-80, Math.min(80, -off * TURN))}deg` },
        { scale: 1 - far * 0.05 },
      ],
    };
  });
  const f = pick.friends[0];
  return (
    <Animated.View style={[styles.item, turn]}>
      <PressableScale onPress={props.onPress} accessible={false} tabIndex={-1} style={styles.press}>
        {f ? (
          <Avatar
            name={f.displayName}
            url={f.avatarUrl}
            seed={f.id}
            size={30}
            ringColor={colors.raised}
          />
        ) : null}
        <View style={styles.words}>
          <Text variant="caption" numberOfLines={2} style={props.on ? styles.bold : undefined}>
            {pick.judged.card.name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {props.who}
          </Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  drum: {
    flex: 1,
    minWidth: 0,
    height: ROW * ROWS,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: ROW * MIDDLE,
    height: ROW,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pad: { paddingVertical: ROW * MIDDLE },
  item: { height: ROW },
  press: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  words: { flex: 1, minWidth: 0 },
  bold: { fontWeight: '700' },
  fade: { position: 'absolute', left: 0, right: 0, height: ROW * 0.9 },
  top: { top: 0 },
  bottom: { bottom: 0 },
  webSnap: { scrollSnapType: 'y mandatory' } as object,
});
