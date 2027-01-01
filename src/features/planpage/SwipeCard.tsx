import { chainName, aiPlanner, clock12 } from '@kaki/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { PanResponder, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Clock, DoorOpen, Heart, MapPin, Text, X } from '@/components';
import { motion, palette, radius, space, useReducedMotion, useTheme } from '@/theme';

import { MetList } from './MetList';
import { stars } from './StopSheet';
import { costOf } from './draftPage';
import { STOP_ICON, stopWash } from './PlanPage';
import { WhyList } from './WhyList';

export type CardFacts = {
  type: string;
  /** "About 8 min walk from Jurong Lake Gardens". */
  near: string | null;
  /** Why it is worth a look, how far it is first. */
  why: readonly aiPlanner.Why[];
  /** Who said they like this kind of thing. */
  forWhom: string | null;
  /** One card for a business with several branches: how many, and opening them all (ADR-111). */
  branches?: { n: number; onAll: () => void } | null;
};

/** Past this many pixels, letting go decides. */
const DECIDES = 90;

/**
 * One place on a card. Left means yes and right means no (the founder's choice, 2026-12-26), so both
 * sides are always labelled, and the two buttons under the card do the same.
 */
export function SwipeCard({
  c,
  facts,
  flying,
  onSwipe,
}: {
  c: aiPlanner.Candidate;
  facts: CardFacts;
  /** Set by the buttons and keys: the card leaves that way. */
  flying: 'yes' | 'no' | null;
  onSwipe: (yes: boolean) => void;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const Icon = STOP_ICON[c.category];
  // Ours, of this very place, or none: Google's photos are a tap away instead.
  const [noPhoto, setNoPhoto] = useState(false);

  const pan = useMemo(() => {
    const leave = (yes: boolean) => {
      if (reduced) return onSwipe(yes);
      x.set(
        withTiming(yes ? -600 : 600, { duration: 180 }, (done) => {
          if (done) runOnJS(onSwipe)(yes);
        }),
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onPanResponderMove: (_, g) => x.set(g.dx),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > DECIDES || (Math.abs(g.vx) > 0.6 && Math.abs(g.dx) > 30))
          leave(g.dx < 0);
        else x.set(reduced ? 0 : withSpring(0, motion.spring));
      },
      onPanResponderTerminate: () => x.set(withTiming(0, { duration: 120 })),
    });
  }, [onSwipe, reduced, x]);

  useEffect(() => {
    if (!flying) return;
    const yes = flying === 'yes';
    if (reduced) return onSwipe(yes);
    x.set(
      withTiming(yes ? -600 : 600, { duration: 200 }, (done) => {
        if (done) runOnJS(onSwipe)(yes);
      }),
    );
  }, [flying, onSwipe, reduced, x]);

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { rotate: `${x.get() / 28}deg` }],
  }));
  const yes = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, -x.get() / DECIDES)) }));
  const no = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, x.get() / DECIDES)) }));

  const cost = costOf(c.cost);
  const rated = stars(c);
  const where = aiPlanner.whereSaid(c);
  // Unknown stays unsaid; the same time twice is how a closed day is written.
  const hours =
    c.hours && c.hours.open !== c.hours.close
      ? `Open ${clock12(c.hours.open)} to ${clock12(c.hours.close)} that day`
      : null;
  const about = c.about?.split(/(?<=[.!?])\s/)[0];
  return (
    <Animated.View
      {...pan.panHandlers}
      style={[
        styles.card,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        moving,
        Platform.OS === 'web' ? (webDrag as object) : null,
      ]}
    >
      <LinearGradient colors={stopWash(c.category)} style={styles.top}>
        {c.photoUrl && !noPhoto ? (
          <Image
            source={c.photoUrl}
            onError={() => setNoPhoto(true)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={120}
            accessible={false}
            accessibilityLabel=""
          />
        ) : (
          <Icon size={52} color="rgba(255,255,255,0.9)" strokeWidth={1.4} />
        )}
        <Animated.View style={[styles.stamp, styles.stampYes, yes]}>
          <Text variant="h3" tone="white">
            Yes
          </Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, styles.stampNo, no]}>
          <Text variant="h3" tone="white">
            Nope
          </Text>
        </Animated.View>
      </LinearGradient>
      <View style={styles.body}>
        <Text variant="caption" tone="secondary">
          {[
            facts.type,
            cost,
            facts.branches ? `${facts.branches.n} branches, this is the closest` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <Text variant="h2" accessibilityRole="header">
          {facts.branches ? chainName(c.name) : c.name}
        </Text>
        {about && about.length <= 140 && !facts.why.some((w) => w.key === 'known') ? (
          <Text>{about}</Text>
        ) : null}
        <WhyList why={facts.why} />
        <MetList
          met={
            facts.why.length
              ? c.met?.filter((m) => m.state === 'no' || m.state === 'unknown')
              : c.met
          }
        />
        {facts.forWhom ? <Fact icon={Heart} text={facts.forWhom} /> : null}
        {hours ? <Fact icon={DoorOpen} text={hours} /> : null}
        {facts.near && !facts.why.length ? <Fact icon={Clock} text={facts.near} /> : null}
        {where ? <Fact icon={MapPin} text={where} /> : null}
        <Text variant="caption" tone="secondary">
          {rated ?? c.attribution ?? ''}
        </Text>
      </View>
    </Animated.View>
  );
}

function Fact({ icon: Icon, text }: { icon: typeof X; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <Icon size={15} color={theme.colors.onBackgroundMuted} style={styles.factIcon} />
      <Text variant="caption" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const webDrag = { userSelect: 'none', touchAction: 'pan-y', cursor: 'grab' };
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  top: { height: 130, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space.md, gap: space.xs, minHeight: 170 },
  fact: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  factIcon: { marginTop: 2 },
  stamp: {
    position: 'absolute',
    top: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
  },
  stampYes: { right: space.md, backgroundColor: palette.successText },
  stampNo: { left: space.md, backgroundColor: palette.signalDeep },
});
