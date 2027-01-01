import {
  chainName,
  COST_BAND_LABELS,
  hoursNow,
  kindLabel,
  neverCloses,
  type CostBand,
} from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Check, HeartButton, KindArt, kindIcon, Plus, PressableScale, Text } from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { worthLine } from '@/features/explore/discoverCards';
import { formatDistance } from '@/features/places/nearMe';
import { topicLook } from '@/features/explore/topicStyle';
import type { ExploreJudged } from '@/features/explore/useExplore';
import { palette, radius, space, useTheme } from '@/theme';

/** One of the places: tap to pick it, "Details" to read about it first. */
export function SpotCard(props: {
  judged: ExploreJudged;
  why: string | null;
  /** Not the thing they asked for, only like it. */
  similar: boolean;
  /** Metres from them, or from the middle, and which. Null when we do not know. */
  far: number | null;
  of: string | null;
  shared: ReadonlySet<string>;
  /** What sort of place gives the feeling: "Bunkers & forts". */
  label?: string;
  width: number;
  on: boolean;
  onPick: () => void;
  onOpen: () => void;
  /** It stands for this many branches: tapping it opens all of them (ADR-111). */
  branches?: number;
  onBranches?: () => void;
  /** In Explore a card opens, and its foot has a heart and the plan. */
  find?: { hearted: boolean; onHeart: (on: boolean) => Promise<unknown> | void };
}) {
  const { judged, why, on, width } = props;
  const { card } = judged;
  const many = (props.branches ?? 1) > 1 && props.onBranches ? props.branches! : 0;
  const name = many ? chainName(card.name) : card.name;
  const { colors, dark } = useTheme();
  const [broken, setBroken] = useState(false);
  const [now] = useState(() => new Date());
  const look = topicLook(card.topic);
  const art = kindIcon(card.niche?.key, card.placeKind, card.kinds) ?? { icon: look.icon, hue: look.tint[0] }; // prettier-ignore
  const place = card.item.kind === 'place' ? card.item.place : null;
  const photo = place && !place.photoRepresentative ? (place.photoThumbUrl ?? place.photoUrl) : null; // prettier-ignore
  // What it says it is, before the broad shelf we keep it on: a steakhouse is no "cafes & bakeries".
  const own = card.openData ? card.kinds?.at(-1)?.replace(/_/g, ' ') : null;
  const kind = props.label ?? judged.lane ?? card.niche?.label ?? (own ? own.charAt(0).toUpperCase() + own.slice(1) : null) ?? kindLabel(card.placeKind) ?? 'Place'; // prettier-ignore
  const line = worthLine(card, props.shared);
  // On a phone at least two rows fit on the screen.
  const small = width < 220;
  const height = small ? (photo && !broken ? 76 : 52) : Math.min(props.find && !photo ? 84 : 150, Math.round(width * 0.45)); // prettier-ignore
  return (
    <View
      {...lift}
      style={[
        styles.card,
        surfaceStyle(dark),
        { width },
        on && { borderColor: palette.signal, borderWidth: 2 },
      ]}
    >
      <PressableScale
        onPress={many ? props.onBranches : props.find ? props.onOpen : props.onPick}
        {...(many
          ? {
              accessibilityRole: 'button' as const,
              accessibilityHint: `Opens all ${many} branches`,
            }
          : props.find
            ? { accessibilityRole: 'button' as const, accessibilityHint: 'Opens the place' }
            : {
                accessibilityRole: 'checkbox' as const,
                accessibilityState: { checked: on },
                'aria-checked': on,
              })}
        style={styles.open}
      >
        <View style={{ height }}>
          {photo && !broken ? (
            <Image
              source={photo}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={120}
              accessible={false}
              accessibilityLabel=""
              onError={() => setBroken(true)}
            />
          ) : (
            <KindArt
              icon={art.icon}
              hue={art.hue}
              size={small ? 20 : 26}
              style={StyleSheet.absoluteFill}
            />
          )}
          {many ? (
            <View style={styles.many}>
              <Text variant="caption" tone="white" style={styles.bold}>
                {`${many} branches`}
              </Text>
            </View>
          ) : null}
          {props.find || (many && !on) ? null : (
            <View style={[styles.tick, !dark && styles.light, on && styles.ticked]}>
              {on ? <Check size={16} color={palette.white} strokeWidth={3} /> : null}
            </View>
          )}
        </View>
        <View style={styles.body}>
          {why ? (
            <Text variant="caption" tone="accent" numberOfLines={small ? 1 : 2} style={styles.bold}>
              {why}
            </Text>
          ) : null}
          <Text variant={small ? 'bodyStrong' : 'h3'} numberOfLines={2}>
            {name}
          </Text>
          {line && line !== why ? (
            <Text variant="caption" numberOfLines={small ? 1 : 2}>
              {line}
            </Text>
          ) : null}
          <Text variant="caption" tone="secondary" numberOfLines={small ? 2 : 3}>
            {[
              props.far == null
                ? null
                : `${many ? 'Closest is ' : ''}${formatDistance(props.far)}${props.of ? ` from ${props.of}` : ''}`,
              props.similar ? `Similar: ${kind.toLowerCase()}` : kind,
              card.area,
              card.costBand ? COST_BAND_LABELS[card.costBand as CostBand] : null,
              (place && hoursNow(place.openingHours, now)) ||
                (neverCloses(card.name) ? 'Open 24 hours' : null),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </PressableScale>
      {props.find ? (
        <View style={[styles.foot, { borderTopColor: colors.line }]}>
          <HeartButton
            hearted={props.find.hearted}
            onToggle={props.find.onHeart}
            subject={card.name}
            size={20}
          />
          <PressableScale
            onPress={props.onPick}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={`Plan with ${card.name}`}
            style={styles.plan}
          >
            {on ? (
              <Check size={16} color={palette.signal} strokeWidth={3} />
            ) : (
              <Plus size={16} color={colors.onBackground} />
            )}
            <Text variant="caption" tone={on ? 'accent' : 'primary'} style={styles.bold}>
              {on ? 'In your plan' : 'Plan'}
            </Text>
          </PressableScale>
        </View>
      ) : (
        <PressableScale
          onPress={many ? props.onBranches : props.onOpen}
          accessibilityRole="button"
          accessibilityLabel={many ? `All ${many} branches of ${name}` : `Details of ${card.name}`}
          style={[styles.details, { borderTopColor: colors.line }]}
        >
          <Text variant="caption" style={styles.bold}>
            {many ? 'Choose a branch' : 'Details'}
          </Text>
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden' },
  open: { flexGrow: 1 },
  body: { paddingHorizontal: space.sm, paddingVertical: space.xs, gap: 2 },
  bold: { fontWeight: '700' },
  tick: {
    position: 'absolute',
    right: space.xs,
    top: space.xs,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: palette.white,
    backgroundColor: 'rgba(17,18,20,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  many: {
    position: 'absolute',
    left: space.xs,
    top: space.xs,
    backgroundColor: palette.signalDeep,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
  },
  light: { borderColor: palette.signalText, backgroundColor: 'rgba(255,250,250,0.92)' },
  ticked: { borderColor: palette.white, backgroundColor: palette.signal },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingRight: space.sm,
  },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: space.xs,
  },
  details: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
