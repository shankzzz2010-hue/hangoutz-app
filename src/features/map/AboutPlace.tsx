import {
  COST_BAND_LABELS,
  dayMonthOf,
  hoursNow,
  neverCloses,
  type CostBand,
  type DiscoverCard,
} from '@kaki/shared';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { MapPin, PillButton, PressableScale, Text, X } from '@/components';
import { GooglePictures } from '@/features/site/GooglePictures';
import { WebsiteButton, type HasSite } from '@/features/site/WebsiteButton';
import { worthLine, type ExploreCardData } from '@/features/explore/discoverCards';
import { space, useTheme } from '@/theme';

export type About = {
  text: string | null;
  facts: string[];
  address: string | null;
  /** For its website. */
  place?: HasSite | null;
};

const SORTS = /^(?:establishment|point_of_interest|specialty_store|retail|restaurant|activity)$/;
const said = (k: string) => k.replace(/_/g, ' ');

/** What a place is, from our own record: what it is known for, its hours, price and address. */
export function aboutPlace(
  card: ExploreCardData & DiscoverCard,
  shared: ReadonlySet<string>,
  now: Date,
): About {
  const place = card.item.kind === 'place' ? card.item.place : null;
  const own = card.openData ? '' : card.description.trim();
  const worth = worthLine(card, shared);
  const sorts = card.openData ? (card.kinds ?? []).filter((k) => !SORTS.test(k)).map(said) : [];
  const line = [worth, own && own !== worth && !shared.has(own) ? own : null].filter(Boolean);
  // A sentence of ours already inside the longer one is not said twice.
  const text = line.length > 1 && own.startsWith(worth!.replace(/…$/, '')) ? own : line.join(' ');
  return {
    text: text || (sorts.length ? `${cap([...new Set(sorts)].slice(0, 3).join(', '))}.` : null),
    facts: [
      place ? null : card.startsOn ? dayMonthOf(card.startsOn) : (card.whenText ?? null),
      place
        ? (hoursNow(place.openingHours, now) ??
          (neverCloses(card.name) ? 'Open 24 hours' : 'Hours not known'))
        : null,
      card.costBand ? COST_BAND_LABELS[card.costBand as CostBand] : null,
      place && !card.openData ? (place.indoor ? 'Indoors' : 'Outdoors') : null,
    ].filter((f): f is string => !!f),
    place,
    // Only a real address: the area is said already.
    address: card.address && card.address !== card.area ? card.address : null,
  };
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What opens when a place on a map is tapped: about the place itself. The way there is one tap
 * further, never in front of it (founder, 2027-01-01).
 */
export function AboutPlace(props: {
  art: ReactNode;
  name: string;
  /** "Karaoke · 400 m away". */
  kind: string;
  /** Said in gold above the name: why this one. */
  tag?: string | null;
  about: About;
  /** More about it: what was asked for and what we know of it. */
  children?: ReactNode;
  /** Everybody's way there, kept shut until asked for. */
  way?: ReactNode;
  buttons: ReactNode;
  onOpen?: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { about } = props;
  const [way, setWay] = useState(false);
  const inside = (
    <>
      {props.art}
      <View style={styles.flex}>
        {props.tag ? (
          <Text variant="caption" tone="accent" style={styles.bold}>
            {props.tag}
          </Text>
        ) : null}
        <Text variant="h3" numberOfLines={2}>
          {props.name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {props.kind}
        </Text>
      </View>
    </>
  );
  return (
    <>
      <View style={styles.top}>
        {props.onOpen ? (
          <PressableScale
            onPress={props.onOpen}
            accessibilityRole="button"
            accessibilityLabel={`${props.name}. ${props.kind}`}
            accessibilityHint="Opens its page"
            style={[styles.head, styles.flex]}
          >
            {inside}
          </PressableScale>
        ) : (
          <View style={[styles.head, styles.flex]}>{inside}</View>
        )}
        <PressableScale
          onPress={props.onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.close}
        >
          <X size={20} color={theme.colors.onBackground} />
        </PressableScale>
      </View>
      {about.text ? <Text numberOfLines={4}>{about.text}</Text> : null}
      {about.facts.length ? (
        <Text variant="caption" style={styles.bold}>
          {about.facts.join(' · ')}
        </Text>
      ) : null}
      {about.address ? (
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {about.address}
        </Text>
      ) : null}
      {props.children}
      {way ? props.way : null}
      <View style={styles.wrap}>
        {props.buttons}
        {about.place ? <WebsiteButton place={about.place} /> : null}
        {about.place ? <GooglePictures name={about.place.name} where={about.place.area} /> : null}
        {props.way ? (
          <PillButton
            size="sm"
            variant="ghost"
            iconLeft={MapPin}
            label={way ? 'Hide the way' : 'Getting there'}
            onPress={() => setWay(!way)}
          />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 2 },
});
