import {
  branchPart,
  chainName,
  haversineMetres,
  hoursNow,
  kindLabel,
  neverCloses,
} from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Check,
  ChipGroup,
  KindArt,
  kindIcon,
  LayoutGrid,
  MapIcon,
  PageContainer,
  PillButton,
  Plus,
  PressableScale,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useToast,
} from '@/components';
import { lift, surfaceStyle } from '@/components/glass';
import { useBranches } from '@/features/chains/chainIndex';
import { useChainPage } from '@/features/chains/openChain';
import { townPoint } from '@/features/explore/discoverCards';
import { topicLook } from '@/features/explore/topicStyle';
import { AboutPlace, type About } from '@/features/map/AboutPlace';
import { LiveMap, type LiveSpot } from '@/features/map/LiveMap';
import { WithTabs } from '@/features/nav/WithTabs';
import { formatDistance, useNearMe } from '@/features/places/nearMe';
import { WebsiteButton } from '@/features/site/WebsiteButton';
import type { Place } from '@/lib/backend';
import { useMyBasics } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';
import { Image } from 'expo-image';

const PAGE = 24;
const ROOM = { w: 96, h: 50 };
const PAD = { top: 56, right: 40, bottom: 40, left: 40 };

/**
 * Every branch of one business (ADR-111): closest first, each with its own address, hours and page,
 * and all of them on the map. Back goes to where they came from.
 */
export default function ChainScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const kept = useChainPage((s) => s.asked);
  const asked = kept?.key === key ? kept : null;
  const me = useNearMe((s) => s.me);
  const looked = useNearMe((s) => s.town);
  const home = useMyBasics().data?.homeArea ?? null;
  // Opened from a link there is nobody to ask, so it is close to them, or to their town.
  const own = useMemo(() => me ?? townPoint(looked ?? home), [me, looked, home]);
  const at = asked?.at ?? own;
  const of = asked?.at ? asked.of : me ? 'you' : (looked ?? home);
  const { branches, loading, failed } = useBranches(key ? [key] : [], at);
  const all = branches.get(key ?? '') ?? [];
  const name = asked?.name ?? (all[0] ? chainName(all[0].name) : 'Branches');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [count, setCount] = useState(PAGE);
  const [seen, setSeen] = useState<string | null>(null);
  const [on, setOn] = useState<readonly string[]>(asked?.pick?.on ?? []);
  const [width, setWidth] = useState(0);
  const [now] = useState(() => new Date());
  const pick = asked?.pick;
  const toggle = (p: Place) => {
    const had = on.includes(p.id);
    if (pick?.toggle(p, !had)) setOn(had ? on.filter((x) => x !== p.id) : [...on, p.id]);
  };
  const columns = width >= 960 ? 3 : width >= 620 ? 2 : 1;
  const cardWidth = Math.floor((width - space.sm * (columns - 1)) / columns);
  const far = (p: Place) => (at ? formatDistance(haversineMetres(at, p)) : null);
  const spots = useMemo<LiveSpot[]>(
    () => all.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.name, tag: branchPart(p.name) ?? p.area, ...(on.includes(p.id) ? { liked: true } : {}) })), // prettier-ignore
    [all, on],
  );
  const open = (p: Place) => router.push({ pathname: '/place/[id]', params: { id: p.id } });
  const at1 = all.find((p) => p.id === seen) ?? null;
  const buttons = (p: Place) => (
    <>
      {pick ? (
        <PillButton
          size="sm"
          variant={on.includes(p.id) ? 'ink' : 'signal'}
          iconLeft={on.includes(p.id) ? Check : Plus}
          label={on.includes(p.id) ? 'Picked' : 'Pick this one'}
          accessibilityLabel={`${on.includes(p.id) ? 'Picked' : 'Pick'} ${p.name}, ${p.area}`}
          onPress={() => toggle(p)}
        />
      ) : null}
      <PillButton
        size="sm"
        variant="ghost"
        label="More about it"
        accessibilityLabel={`More about ${p.name}, ${p.area}`}
        onPress={() => open(p)}
      />
      <WebsiteButton place={p} />
    </>
  );
  return (
    <WithTabs at={asked?.tab ?? (pick ? 'plans' : 'ideas')}>
      <Screen>
        <PageContainer padded={false} style={styles.page}>
          <ScreenHeader title={name} inline fallback="/ideas" />
          <Text tone="secondary" accessibilityLiveRegion="polite">
            {loading
              ? 'Finding every branch…'
              : !all.length
                ? failed
                  ? 'The list didn’t load. Go back and try again.'
                  : 'I don’t know of any branches of this one.'
                : `${all.length} ${all.length === 1 ? 'branch' : 'branches'} I know of${at ? `, closest to ${of ?? 'you'} first` : ''}.${pick ? ' Pick the one you want.' : ''}`}
          </Text>
          {all.length > 1 ? (
            <ChipGroup
              options={[
                { value: 'list', label: 'See them all', icon: LayoutGrid },
                { value: 'map', label: 'Map', icon: MapIcon },
              ]}
              selected={[view]}
              multiple={false}
              accessibilityLabel="How to look through them"
              onChange={(v) => v[0] && setView(v[0] as typeof view)}
            />
          ) : null}
          <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} />
          {loading ? (
            <Skeleton width="100%" height={180} radius={radius.card} />
          ) : view === 'map' && all.length ? (
            <View style={styles.map}>
              <LiveMap
                spots={spots}
                room={ROOM}
                rest="dots"
                what="branches"
                selected={seen}
                onPinPress={(id) => setSeen(id === seen ? null : id)}
                onBlank={() => setSeen(null)}
                fitKey={`${key}/${all.length}`}
                fitTo={all}
                pad={PAD}
                me={me}
              />
              {at1 ? (
                <View style={styles.over} pointerEvents="box-none">
                  <Panel>
                    <AboutPlace
                      key={at1.id}
                      art={<Art p={at1} size={84} />}
                      name={branchPart(at1.name) ?? at1.area}
                      kind={[name, far(at1)].filter(Boolean).join(' · ')}
                      about={aboutOf(at1, now)}
                      onOpen={() => open(at1)}
                      onClose={() => setSeen(null)}
                      buttons={buttons(at1)}
                    />
                  </Panel>
                </View>
              ) : null}
            </View>
          ) : width ? (
            <View style={styles.grid}>
              {all.slice(0, count).map((p, i) => (
                <BranchCard
                  key={p.id}
                  p={p}
                  width={cardWidth}
                  first={i === 0 && !!at}
                  far={far(p)}
                  about={aboutOf(p, now)}
                  onOpen={() => open(p)}
                  buttons={buttons(p)}
                />
              ))}
            </View>
          ) : null}
          {view === 'list' && all.length > count ? (
            <PillButton
              label={`Show ${Math.min(PAGE, all.length - count)} more`}
              variant="ghost"
              iconLeft={Plus}
              onPress={() => setCount(count + PAGE)}
              style={styles.start}
            />
          ) : null}
        </PageContainer>
      </Screen>
    </WithTabs>
  );
}

function aboutOf(p: Place, now: Date): About {
  return {
    text: p.openData ? null : p.description,
    facts: [
      hoursNow(p.openingHours, now) ?? (neverCloses(p.name) ? 'Open 24 hours' : 'Hours not known'),
      p.nearestMrtName
        ? `${p.walkMinutes ? `${p.walkMinutes} min walk from` : 'Near'} ${p.nearestMrtName} MRT`
        : null,
    ].filter((f): f is string => !!f),
    address: p.address,
  };
}

function Panel({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: colors.raised, borderColor: colors.line }]}>
      {children}
    </View>
  );
}

function Art({ p, size }: { p: Place; size: number }) {
  const look = topicLook(null);
  const art = kindIcon(p.niche, p.kind, p.openKinds) ?? { icon: look.icon, hue: look.tint[0] };
  const photo = p.photoThumbUrl ?? p.photoUrl;
  return (
    <KindArt {...art} size={24} style={[styles.art, { width: size, height: size }]}>
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          accessibilityLabel=""
        />
      ) : null}
    </KindArt>
  );
}

function BranchCard(props: {
  p: Place;
  width: number;
  first: boolean;
  far: string | null;
  about: About;
  onOpen: () => void;
  buttons: React.ReactNode;
}) {
  const { p, about } = props;
  const { dark } = useTheme();
  const where = branchPart(p.name) ?? p.area;
  return (
    <View
      {...lift}
      style={[
        styles.card,
        surfaceStyle(dark),
        { width: props.width },
        props.first && { borderColor: palette.signal },
      ]}
    >
      <PressableScale
        onPress={props.onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}, ${where}`}
        accessibilityHint="Opens its page"
        style={styles.head}
      >
        <Art p={p} size={64} />
        <View style={styles.flex}>
          {props.first ? (
            <Text variant="caption" tone="accent" style={styles.bold}>
              Closest
            </Text>
          ) : null}
          <Text variant="h3" numberOfLines={2}>
            {where}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {[props.far, where === p.area ? kindLabel(p.kind) : p.area].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </PressableScale>
      {about.text ? (
        <Text variant="caption" numberOfLines={3}>
          {about.text}
        </Text>
      ) : null}
      <Text variant="caption" style={styles.bold}>
        {about.facts.join(' · ')}
      </Text>
      <Text variant="caption" tone="secondary" style={styles.grow}>
        {about.address}
      </Text>
      <View style={styles.wrap}>{props.buttons}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, width: '100%', maxWidth: 1200 },
  flex: { flex: 1, minWidth: 0 },
  art: { borderRadius: radius.sm, overflow: 'hidden' },
  grow: { flexGrow: 1 },
  bold: { fontWeight: '700' },
  start: { alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: { borderRadius: radius.card, padding: space.sm, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  map: {
    height: 560,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: palette.blush,
  },
  over: { position: 'absolute', left: 0, right: 0, top: 50, alignItems: 'center', zIndex: 3 },
  panel: {
    width: '94%',
    maxWidth: 480,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.sm,
    gap: space.xs,
  },
});
