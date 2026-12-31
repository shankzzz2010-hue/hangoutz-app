import {
  ACTIVITIES,
  DISCOVER_TABS,
  EMPTY_EXPLORE_FILTERS,
  hear,
  NO_ASK,
  type Ask,
  sheetFilterCount,
  topicOf,
  type DiscoverTab,
  type ExploreFilters,
} from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, type TextInput, View, type LayoutChangeEvent } from 'react-native';

import {
  Checkbox,
  MapIcon,
  PageContainer,
  PillButton,
  Screen,
  SearchBar,
  Text,
  useToast,
} from '@/components';
import { CollapsingBar } from '@/components/CollapsingBar';
import { useNavScroll, useTabBarSpace } from '@/components/navScroll';
import { DemoBanner } from '@/features/auth/DemoBanner';
import { useAddToPlan } from '@/features/drafts/AddToPlanSheet';
import { AnswerView, useHere } from '@/features/ask/AnswerView';
import { ExploreMap } from '@/features/explore/ExploreMap';
import { ExploreFilterSheet } from '@/features/explore/ExploreFilterSheet';
import { useExplore } from '@/features/explore/useExplore';
import { useNearMe } from '@/features/places/nearMe';
import { space } from '@/theme';

/** A few things to tap, for anyone facing an empty box. */
const EXAMPLES = ['steak near me', 'somewhere to study', 'Pokémon', 'something spooky'];
/** What other pages can ask for on somebody's behalf (the weather on Home). */
const ASKED: Record<string, string> = {
  indoor: 'somewhere indoors',
  outdoor: 'somewhere outdoors',
};

/**
 * Explore: ask anything. One box, and a conversation once something is asked (ADR-100). The map keeps
 * every place and event, with its own chips and filters (ADR-080).
 */
export default function Explore() {
  // What the map shows; the page itself only ever asks.
  const [view, setView] = useState<View_>('home');
  const tab: DiscoverTab = view === 'home' ? 'you' : view;
  // From the tab itself: tapped again, or a shortcut held open.
  const { go } = useLocalSearchParams<{ go?: string }>();
  const searchBox = useRef<ComponentRef<typeof TextInput>>(null);
  const [onMap, setOnMap] = useState(false);
  const [filters, setFilters] = useState<ExploreFilters>(EMPTY_EXPLORE_FILTERS);
  const [picked, setDoing] = useState<string[]>([]);
  // One whose topic is no longer chosen has no chip to turn it off, so it never counts.
  const doing = picked.filter((k) => ACTIVITIES.some((a) => a.key === k && filters.topics.includes(topicOf(a.topic)))); // prettier-ignore
  const [sheet, setSheet] = useState(false);
  const [width, setWidth] = useState(0);
  const x = useExplore(tab, filters, doing);
  /**
   * The conversation (ADR-100): what was said, and the few switches it moved. In this page's memory
   * only. While there is one, the answer has the page to itself.
   */
  const [typed, setTyped] = useState('');
  const [talk, setTalk] = useState<{ said: string[]; ask: Ask }>({ said: [], ask: NO_ASK });
  const asking = talk.said.length > 0;
  const [went, setWent] = useState<string | undefined>(undefined);
  if (go !== went) {
    setWent(go);
    if (go === 'map') setOnMap(true);
    if (go === 'friends') {
      setView('friends');
      setOnMap(true);
    }
    // Explore tapped again, or "near you": the plain page, the second with the box ticked.
    if (go === 'search' || go === 'near') {
      setOnMap(false);
      setTalk({ said: [], ask: { ...NO_ASK, me: go === 'near' } });
    }
    const q = go ? ASKED[go] : undefined;
    if (q) {
      setOnMap(false);
      setTalk({ said: [q], ask: hear(NO_ASK, q, x.today) });
    }
  }
  const { ref: scroller, y: scrolled, onScroll } = useNavScroll();
  const under = useTabBarSpace();
  const near = useNearMe();
  const plan = useAddToPlan();
  const toast = useToast();
  const here = useHere(false);
  /** Ticked: their spot, kept on this device. Refused, their town if we know it, and never pretended. */
  const nearMe = async (on: boolean) => {
    if (on && !near.me) {
      const r = await near.locate();
      if (r !== 'ok' && !here.town) {
        toast(r === 'denied' ? 'Location is off. Say a place instead, like “near Bishan”.' : 'Could not find you'); // prettier-ignore
        return setTalk((t) => ({ ...t, ask: { ...t.ask, me: false } }));
      }
    }
    setTalk((t) => ({ ...t, ask: { ...t.ask, me: on, near: null } }));
  };
  const follow = useEffectEvent((to: string) => {
    if (to === 'search') {
      scroller.current?.scrollTo({ y: 0, animated: true });
      searchBox.current?.focus();
    }
    // Refused, and no town to fall back on: the tick comes off again.
    if (to === 'near')
      void near.locate().then((r) => {
        if (r !== 'ok' && !here.town) setTalk((t) => ({ ...t, ask: { ...t.ask, me: false } }));
      });
    router.setParams({ go: undefined });
  });
  useEffect(() => {
    if (go) follow(go);
  }, [go]);
  const say = (text = typed) => {
    const t = text.trim();
    if (!t) return;
    // "??" is not a wish: say so, and keep what they typed.
    if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(t))
      return toast('Say what you feel like, like “ramen” or “somewhere to study”.');
    setTyped('');
    setOnMap(false);
    const next = hear(talk.ask, t, x.today);
    // A new wish starts a new page; what came after the last one goes with it.
    const fresh = next.want !== talk.ask.want;
    setTalk({ said: fresh ? [t] : [...talk.said, t].slice(-4), ask: next });
    scroller.current?.scrollTo({ y: 0, animated: false });
    if (next.me && !near.me) void nearMe(true);
  };
  const set = (patch: Partial<ExploreFilters>) => {
    // Taking a topic off takes its activities with it; the others stay.
    const kept = patch.topics;
    if (kept)
      setDoing((d) =>
        d.filter((k) => ACTIVITIES.some((a) => a.key === k && kept.includes(topicOf(a.topic)))),
      );
    setFilters((f) => ({ ...f, ...patch }));
  };
  // Choosing a topic leaves the front view for good: taking it off again shows everything, here.
  const setTopics = (topics: ExploreFilters['topics']) => {
    if (view === 'home') setView('you');
    set({ topics });
  };
  const show = (v: View_) => {
    if (v === 'home') set({ topics: [] });
    setView(v);
  };
  const sheetCount = sheetFilterCount(filters) + Number(filters.type !== 'all');

  const open = (key: string) => {
    const [kind, id] = split(key);
    router.push(
      kind === 'place'
        ? { pathname: '/place/[id]', params: { id } }
        : { pathname: '/listing/[id]', params: { id } },
    );
  };

  return (
    <Screen scroll={false} bleed>
      <ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: under + space.md }]}
      >
        <PageContainer style={[styles.page, !asking && styles.fill]}>
          <DemoBanner compact />
          <View
            style={styles.ruler}
            onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))}
          />
          <View style={asking ? styles.talking : styles.front}>
            <Text variant="h1" accessibilityRole="header" style={!asking && styles.centred}>
              Explore
            </Text>
            <SearchBar
              inputRef={searchBox}
              value={typed}
              onChangeText={setTyped}
              onSubmit={() => say()}
              send
              placeholder={asking ? 'Cheaper, closer, or new?' : 'Ask for anything'}
              label={asking ? 'Reply' : 'Ask for anything'}
            />
            {asking ? null : (
              <>
                <View style={styles.row}>
                  <Checkbox
                    checked={talk.ask.me}
                    onChange={(on) => void nearMe(on)}
                    label={near.locating ? 'Finding you…' : 'Near me'}
                  />
                </View>
                <View style={styles.row}>
                  {EXAMPLES.map((e) => (
                    <PillButton
                      key={e}
                      label={e}
                      size="sm"
                      variant="ghost"
                      onPress={() => say(e)}
                    />
                  ))}
                </View>
              </>
            )}
          </View>
          {asking ? (
            <AnswerView
              ask={talk.ask}
              said={talk.said}
              onAsk={(patch) => setTalk({ ...talk, ask: { ...talk.ask, ...patch } })}
              onNearMe={(on) => void nearMe(on)}
              onOver={() => setTalk({ said: [], ask: { ...NO_ASK, me: talk.ask.me } })}
              width={width}
            />
          ) : null}
        </PageContainer>
      </ScrollView>
      <CollapsingBar title="Explore" y={scrolled} />
      {onMap ? (
        <ExploreMap
          x={x}
          filters={filters}
          filtersOn={sheetCount}
          doing={doing}
          onTopics={setTopics}
          views={VIEWS}
          view={view}
          onView={(v) => show(v as View_)}
          onDoing={setDoing}
          onFilters={() => setSheet(true)}
          onOpen={open}
          onAdd={(key) => {
            const [kind, id] = split(key);
            plan.add({ kind, id }, x.everything.find((j) => j.card.key === key)?.card.name);
          }}
          onClose={() => setOnMap(false)}
          me={x.exact ? near.me : null}
          under={under}
        />
      ) : !asking && x.everything.length && !x.pending ? (
        <View pointerEvents="box-none" style={[styles.mapPill, { bottom: under + space.xs }]}>
          <PillButton
            variant="signal"
            iconLeft={MapIcon}
            label="Map"
            accessibilityLabel={`See ${x.items.length === 1 ? 'it' : `all ${x.items.length}`} on the map`}
            onPress={() => setOnMap(true)}
            style={styles.centred}
          />
        </View>
      ) : null}
      <ExploreFilterSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        onChange={set}
        total={x.pending ? null : x.items.length}
      />
      {plan.sheet}
    </Screen>
  );
}

/** `place:<id>` or `event:<id>`. */
const split = (key: string) => {
  const i = key.indexOf(':');
  return [key.slice(0, i) as 'place' | 'event', key.slice(i + 1)] as const;
};

type View_ = 'home' | DiscoverTab;
const VIEWS: readonly { key: View_; label: string }[] = [
  { key: 'home', label: 'Discover' },
  ...DISCOVER_TABS,
];

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  page: { gap: space.md, paddingTop: space.md },
  fill: { flex: 1 },
  /** Only measures the page. */
  ruler: { height: 0, marginBottom: -space.md },
  talking: { gap: space.md },
  /** The box in the middle of an empty page, a touch above centre. */
  front: {
    flex: 1,
    justifyContent: 'center',
    gap: space.md,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingBottom: space.xxl,
  },
  centred: { alignSelf: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs },
  mapPill: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
