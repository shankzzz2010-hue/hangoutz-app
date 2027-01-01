import {
  chainName,
  COST_BAND_LABELS,
  goodNow,
  kindLabel,
  runningLabel,
  type CostBand,
  type Forecast,
  type FriendSummary,
} from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  FriendStack,
  HeartButton,
  KindArt,
  kindIcon,
  PressableScale,
  LiveBadge,
  RatingPill,
  RepresentativeLabel,
  Text,
} from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { CalendarPlus, EyeOff } from '@/components/icons';
import { formatDistance } from '@/features/places/nearMe';
import { listingEntry } from '@/lib/backend/exploreEntries';
import { palette, radius, space, useTheme } from '@/theme';

import { worthLine } from './discoverCards';
import { topicLook } from './topicStyle';
import type { ExploreJudged } from './useExplore';

export const CARD_IMAGE_RATIO = 0.66;

type Props = {
  judged: ExploreJudged;
  width: number;
  today: string;
  now: Date;
  forecast?: Forecast | null;
  /** Sentences many cards share, which say nothing about this one. */
  shared: ReadonlySet<string>;
  friends: readonly FriendSummary[];
  /** Say how far away it is (the Near you tab). */
  distance?: boolean;
  /** What people here gave it, when anyone has. */
  rating?: number | null;
  hearted: boolean;
  onHeart: (on: boolean) => Promise<unknown> | void;
  /** "Not for me": private to them. */
  onHide: () => void;
  onAdd: () => void;
  onPress: () => void;
  /** It stands for this many branches, and opens all of them (ADR-111). */
  branches?: number;
};

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * One card for places and events (v4 section 3.3): a photo, what it is, why it is worth going, why
 * you see it, and three things to do with it. Opening it is one button and the three others sit
 * beside it, never inside it.
 */
export function ExploreCard(props: Props) {
  const { judged, width, today, now, forecast, shared, friends, hearted } = props;
  const { card, labels, reason, metres } = judged;
  const { item } = card;
  const { colors, dark } = useTheme();
  const look = topicLook(card.topic);
  const photo =
    item.kind === 'place'
      ? (item.place.photoThumbUrl ?? item.place.photoUrl)
      : (item.listing.imageThumbUrl ?? item.listing.imageUrl);
  const full = item.kind === 'place' ? item.place.photoUrl : item.listing.imageUrl;
  const [failures, setFailures] = useState<{ src: string | null; n: number }>({ src: null, n: 0 });
  const n = failures.src === photo ? failures.n : 0;
  const src = n === 0 ? photo : n === 1 ? full : null;
  const many = (props.branches ?? 1) > 1 ? props.branches! : 0;
  const similar =
    item.kind === 'place' ? item.place.photoRepresentative : item.listing.imageRepresentative;
  // Lower on a phone, so two rows fit on the screen.
  const small = width < 200;
  const imageHeight = Math.round(width * (small ? 0.46 : CARD_IMAGE_RATIO));

  const when =
    item.kind === 'event'
      ? (runningLabel(listingEntry(item.listing), today) ??
        (card.startsOn
          ? shortDate(card.startsOn)
          : card.endsOn
            ? `Until ${shortDate(card.endsOn)}`
            : (card.whenText ?? 'Dates not out yet')))
      : // Only what we know: opening hours decide nothing here, so this is about light and rain.
        goodNow(
          {
            name: card.name,
            tags: card.placeKind ? [card.placeKind] : [],
            indoor: item.place.weather
              ? item.place.weather !== 'outdoor'
              : item.place.indoor || null,
          },
          now,
          forecast,
        );
  const cost = card.costBand && !labels.some((l) => l.key === 'free' || l.key === 'under20') ? COST_BAND_LABELS[card.costBand as CostBand] : null; // prettier-ignore
  const what = kindLabel(card.placeKind) ?? (item.kind === 'event' ? 'Event' : null);
  const facts = [
    many ? `${many} branches` : null,
    many && metres != null ? `closest is ${formatDistance(metres)}` : null,
    !many && props.distance && metres != null ? formatDistance(metres) : null,
    card.area ?? (item.kind === 'event' ? item.listing.locationName : null),
    cost,
  ].filter(Boolean);
  const worth = worthLine(card, shared);
  // The reason may already name them: then their faces are enough.
  const named = friends.some((f) => reason?.includes(f.displayName.split(' ')[0] ?? f.displayName));
  const art = kindIcon(card.niche?.key, card.placeKind, card.kinds) ?? { icon: look.icon, hue: look.tint[0] }; // prettier-ignore

  const onToday = item.kind === 'event' && !!card.startsOn && card.startsOn <= today && (card.endsOn ?? card.startsOn) >= today; // prettier-ignore
  const marked = labels.length > 0 || onToday;
  const bandLabel = judged.lane ?? card.niche?.label ?? what ?? 'Place';
  const chips = (
    <View style={src ? styles.labels : styles.inline}>
      {onToday ? <LiveBadge label="On today" /> : null}
      {(small ? labels.slice(0, onToday ? 0 : 1) : labels).map((l) => (
        <View
          key={l.key}
          style={[styles.label, !src && styles.plainLabel, l.key === 'new' && styles.fresh]}
        >
          <Text variant="caption" tone="white" style={styles.bold}>
            {l.label}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <View testID="explore-card" {...lift} style={[styles.card, surfaceStyle(dark), { width }]}>
      <PressableScale
        onPress={props.onPress}
        accessibilityRole="button"
        // No label: screen readers and voice control use the words on the card.
        accessibilityHint={item.kind === 'place' ? 'Opens the place' : 'Opens the event'}
        style={styles.open}
      >
        <View style={{ height: src ? imageHeight : Math.round(imageHeight * 0.86) }}>
          {src ? (
            <Image
              source={src}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={120}
              accessible={false}
              accessibilityLabel=""
              onError={() => setFailures({ src: photo ?? null, n: n + 1 })}
            />
          ) : (
            <KindArt icon={art.icon} hue={art.hue} size={small ? 22 : 32} style={styles.art}>
              <Text variant="caption" numberOfLines={1} style={styles.band}>
                {bandLabel}
              </Text>
            </KindArt>
          )}
          {src && similar ? <RepresentativeLabel style={styles.similar} /> : null}
          {src && marked ? chips : null}
          {props.rating ? (
            <RatingPill value={props.rating} from="by people on Hangoutz" style={styles.rated} />
          ) : null}
        </View>
        <View style={styles.body}>
          {reason && reason !== bandLabel ? (
            <Text variant="caption" tone="accent" numberOfLines={small ? 1 : 2} style={styles.bold}>
              {reason}
            </Text>
          ) : null}
          <Text
            variant={small ? 'bodyStrong' : 'h3'}
            numberOfLines={small ? 2 : 3}
            style={styles.title}
          >
            {many ? chainName(card.name) : card.name}
          </Text>
          {worth && worth !== reason ? (
            <Text variant="caption" numberOfLines={small ? 1 : 3}>
              {worth}
            </Text>
          ) : what && what !== bandLabel ? (
            <Text variant="caption" numberOfLines={1}>
              {what}
            </Text>
          ) : null}
          {!src && marked ? chips : null}
          {facts.length ? (
            <Text variant="caption" tone="secondary" numberOfLines={small ? 1 : 2}>
              {facts.join(' · ')}
            </Text>
          ) : null}
          {when ? (
            <Text
              variant="caption"
              tone="secondary"
              numberOfLines={small ? 1 : 2}
              style={styles.bold}
            >
              {when}
            </Text>
          ) : null}
          {friends.length ? (
            <FriendStack friends={friends} suffix={friends.length === 1 ? 'likes this' : 'like this'} bare={named} size={20} /> // prettier-ignore
          ) : null}
        </View>
      </PressableScale>
      <View style={[styles.actions, { borderTopColor: colors.line }]}>
        <HeartButton hearted={hearted} onToggle={props.onHeart} subject={card.name} size={20} />
        <PressableScale
          onPress={props.onHide}
          accessibilityRole="button"
          accessibilityLabel={`Not for me: ${card.name}`}
          style={styles.action}
        >
          <EyeOff size={19} color={colors.onBackgroundMuted} />
        </PressableScale>
        <PressableScale
          onPress={props.onAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add to plan: ${card.name}`}
          style={styles.action}
        >
          <CalendarPlus size={19} color={colors.onBackground} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden' },
  open: { flexGrow: 1 },
  /** Room for the name of what it is, under the drawing. */
  art: { ...StyleSheet.absoluteFill, paddingBottom: 20 },
  band: { position: 'absolute', left: space.sm, right: space.sm, bottom: space.xs },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginVertical: 2 },
  similar: { position: 'absolute', left: space.xs, bottom: space.xs },
  labels: {
    position: 'absolute',
    left: space.xs,
    right: space.xs,
    top: space.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  label: {
    backgroundColor: 'rgba(120,8,26,0.88)',
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  body: { paddingHorizontal: space.sm, paddingVertical: space.xs, gap: 2 },
  title: { lineHeight: 21 },
  plainLabel: { backgroundColor: palette.signalText },
  fresh: { backgroundColor: palette.signalDeep },
  rated: { position: 'absolute', right: space.xs, bottom: space.xs },
  bold: { fontWeight: '700' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.xs,
  },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
