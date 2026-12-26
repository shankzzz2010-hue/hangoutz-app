import { EMPTY_EXPLORE_FILTERS, kindLabel, WHEEL_SIZE } from '@kaki/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  EmptyState,
  LoadingCards,
  MapPin,
  PageContainer,
  PillButton,
  RotateCcw,
  Screen,
  ScreenHeader,
  Sparkles,
  Text,
  WandSparkles,
} from '@/components';
import { SurpriseWheel } from '@/features/explore/SurpriseWheel';
import { useExplore, type ExploreJudged } from '@/features/explore/useExplore';
import { openMap } from '@/features/map/openMap';
import { WithTabs } from '@/features/nav/WithTabs';
import { WhyList } from '@/features/planpage/WhyList';
import { radius, space, useTheme } from '@/theme';

type Pick = { judged: ExploreJudged; why: string };

/** A few of the pool at random, none of them the ones on the wheel just now while others are left. */
function draw(pool: readonly Pick[], had: readonly Pick[]): Pick[] {
  const old = new Set(had.map((p) => p.judged.card.key));
  const mix = (l: Pick[]) =>
    l
      .map((p) => [Math.random(), p] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, p]) => p);
  const fresh = mix(pool.filter((p) => !old.has(p.judged.card.key)));
  return [...fresh, ...mix(pool.filter((p) => old.has(p.judged.card.key)))].slice(0, WHEEL_SIZE);
}

/** Surprise me (ADR-079): a wheel of only the most unusual and best things we know. */
export default function SurpriseScreen() {
  return (
    <WithTabs>
      <Surprise />
    </WithTabs>
  );
}

function Surprise() {
  const x = useExplore('you', EMPTY_EXPLORE_FILTERS);
  return (
    <Screen>
      <PageContainer padded={false} style={styles.page}>
        <ScreenHeader inline title="Surprise me" fallback="/home" />
        {x.pending ? (
          <LoadingCards />
        ) : x.surprises.length < 3 ? (
          <EmptyState
            headline="Nothing to spin yet"
            body="You have seen or hidden everything unusual we know. Explore has the rest."
          />
        ) : (
          <Wheel pool={x.surprises} />
        )}
      </PageContainer>
    </Screen>
  );
}

function Wheel({ pool }: { pool: readonly Pick[] }) {
  const { width } = useWindowDimensions();
  const [on, setOn] = useState(() => draw(pool, []));
  const [spin, setSpin] = useState({ n: 0, target: 0 });
  const [turning, setTurning] = useState(false);
  /** New names on the wheel, not spun yet. */
  const [fresh, setFresh] = useState(true);
  const landed = !fresh && !turning ? on[spin.target] : null;
  const go = () => {
    setTurning(true);
    setFresh(false);
    setSpin((s) => ({ n: s.n + 1, target: Math.floor(Math.random() * on.length) }));
  };
  return (
    <View style={styles.wrap}>
      <Text tone="secondary" style={styles.middle}>
        Only the most unusual places and events we know, best of their kind. No chains, nothing
        ordinary.
      </Text>
      <SurpriseWheel
        names={on.map((p) => p.judged.card.name)}
        spin={spin}
        size={Math.min(360, width - 48)}
        onStop={() => setTurning(false)}
      />
      <View style={styles.row}>
        <PillButton
          label={turning ? 'Spinning…' : !fresh ? 'Spin again' : 'Spin the wheel'}
          size="lg"
          variant="signal"
          iconLeft={Sparkles}
          onPress={go}
          disabled={turning}
        />
        <PillButton
          label="New places"
          accessibilityLabel="Put other places on the wheel"
          size="lg"
          variant="ghost"
          iconLeft={RotateCcw}
          disabled={turning || pool.length <= on.length}
          onPress={() => {
            setOn(draw(pool, on));
            setFresh(true);
          }}
        />
      </View>
      <View accessibilityLiveRegion="polite" style={styles.wide}>
        {landed ? <Landed key={landed.judged.card.key} pick={landed} /> : null}
      </View>
    </View>
  );
}

function Landed({ pick: { judged, why } }: { pick: Pick }) {
  const theme = useTheme();
  const { card } = judged;
  const { item } = card;
  const event = item.kind === 'event';
  const photo = event ? item.listing.imageUrl : item.place.photoUrl;
  const near = judged.metres != null && judged.metres <= 1500;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
      ]}
    >
      {photo ? (
        <Image
          source={photo}
          style={styles.photo}
          contentFit="cover"
          accessible={false}
          accessibilityLabel=""
        />
      ) : null}
      <Text variant="h2" accessibilityRole="header">
        {card.name}
      </Text>
      <Text variant="caption" tone="secondary">
        {[event ? 'Event' : (card.niche?.label ?? kindLabel(card.placeKind)), card.area]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <WhyList
        why={[
          { key: 'known', text: why },
          ...(near
            ? [{ key: 'near', text: `About ${Math.max(1, Math.round((judged.metres! * 1.3) / 75))} min walk from you` }] // prettier-ignore
            : []),
          ...judged.labels
            .filter((l) => l.key !== 'near' && l.key !== 'gem')
            .map((l) => ({ key: l.key, text: l.label })),
        ]}
      />
      <View style={styles.row}>
        <PillButton
          label="Plan a day around it"
          variant="signal"
          size="sm"
          iconLeft={WandSparkles}
          onPress={() => router.push({ pathname: '/plan/ai', params: { idea: card.name } })}
        />
        <PillButton
          label="See more"
          accessibilityLabel={`See more about ${card.name}`}
          variant="ghost"
          size="sm"
          onPress={() =>
            router.push(
              event
                ? { pathname: '/listing/[id]', params: { id: item.listing.id } }
                : { pathname: '/place/[id]', params: { id: item.place.id } },
            )
          }
        />
        <PillButton
          label="Map"
          accessibilityLabel={`${card.name} on Google Maps`}
          variant="ghost"
          size="sm"
          iconLeft={MapPin}
          onPress={() =>
            openMap({
              name: card.name,
              address: event ? item.listing.address : item.place.address,
              lat: card.lat,
              lng: card.lng,
            })
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  wrap: { alignItems: 'center', gap: space.md },
  wide: { width: '100%' },
  middle: { textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, justifyContent: 'center' },
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.xs,
    overflow: 'hidden',
    alignItems: 'stretch',
  },
  photo: { height: 180, borderRadius: radius.sm },
});
