import type { aiPlanner } from '@kaki/shared';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Heart, MapPin, PillButton, PressableScale, RotateCcw, Text, X } from '@/components';
import { palette, radius, space, useTheme } from '@/theme';

import { openPhotos } from './OptionTile';
import { SwipeCard, type CardFacts } from './SwipeCard';

type Candidate = aiPlanner.Candidate;

/** One card at a time: drag, the two buttons or the arrow keys. Left is yes, right is no. */
export function SwipeDeck({
  cards,
  factsOf,
  busy = false,
  onSwipe,
  onUndo,
}: {
  /** What is left to go through, next first. */
  cards: readonly Candidate[];
  factsOf: (c: Candidate) => CardFacts;
  busy?: boolean;
  onSwipe: (c: Candidate, yes: boolean) => void;
  /** Null when there is nothing to take back. */
  onUndo: (() => void) | null;
}) {
  const theme = useTheme();
  const [flight, setFlight] = useState<{ id: string; to: 'yes' | 'no' } | null>(null);
  const top = cards[0];
  // A card that has left takes its direction with it.
  const flying = flight && flight.id === top?.id ? flight.to : null;
  const id = top?.id;
  const fly = (to: 'yes' | 'no') => id && setFlight({ id, to });

  useEffect(() => {
    if (Platform.OS !== 'web' || !id || busy) return;
    const key = (e: KeyboardEvent) => {
      if (/^(input|textarea|select)$/i.test((e.target as HTMLElement | null)?.tagName ?? ''))
        return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      setFlight({ id, to: e.key === 'ArrowLeft' ? 'yes' : 'no' });
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [id, busy]);

  if (!top) return null;
  const facts = factsOf(top);
  return (
    <>
      <View>
        {cards.length > 1 ? (
          <View
            style={[
              styles.behind,
              { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
            ]}
          />
        ) : null}
        <SwipeCard
          key={top.id}
          c={top}
          facts={facts}
          flying={flying}
          onSwipe={(yes) => {
            setFlight(null);
            if (!busy) onSwipe(top, yes);
          }}
        />
      </View>
      <View style={styles.buttons}>
        <Round
          label="Yes, I like it"
          icon={Heart}
          color={palette.successText}
          disabled={busy || !!flying}
          onPress={() => fly('yes')}
        />
        <Round
          label="Undo the last swipe"
          icon={RotateCcw}
          small
          disabled={busy || !!flying || !onUndo}
          onPress={() => {
            setFlight(null);
            onUndo?.();
          }}
        />
        <Round
          label="Not this one"
          icon={X}
          color={palette.signalDeep}
          disabled={busy || !!flying}
          onPress={() => fly('no')}
        />
      </View>
      {facts.branches ? (
        <PillButton
          size="sm"
          variant="signal"
          label={`See all ${facts.branches.n} branches`}
          onPress={facts.branches.onAll}
          style={styles.centre}
        />
      ) : null}
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={MapPin}
        label="See it on Google Maps"
        accessibilityLabel={`${top.name} on Google Maps`}
        onPress={() => openPhotos(top)}
        style={styles.centre}
      />
    </>
  );
}

function Round(props: {
  label: string;
  icon: typeof X;
  color?: string;
  small?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const Icon = props.icon;
  if (props.small)
    return (
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={Icon}
        label="Undo"
        accessibilityLabel={props.label}
        onPress={props.onPress}
        disabled={props.disabled}
        style={styles.centre}
      />
    );
  return (
    <PressableScale
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={[styles.big, { backgroundColor: props.color ?? theme.colors.raised }]}
    >
      <Icon size={22} color={palette.white} />
      <Text variant="bodyStrong" tone="white">
        {props.label.startsWith('Yes') ? 'Yes' : 'Nope'}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  behind: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    bottom: -8,
    borderRadius: radius.card,
    borderWidth: 1,
    opacity: 0.6,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginTop: space.xs,
  },
  centre: { alignSelf: 'center' },
  big: {
    flexGrow: 1,
    flexBasis: 110,
    minHeight: 56,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
