import {
  branchCount,
  ACTIVITIES,
  COST_BAND_LABELS,
  EMPTY_EXPLORE_FILTERS,
  WEATHER_LABELS,
  hear,
  heartTap,
  NO_ASK,
  sheetFilterCount,
  topicOf,
  type Ask,
  type DiscoverTab,
  type ExploreFilters,
} from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  type TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import {
  ArrowLeft,
  ChevronDown,
  ChipGroup,
  EmptyState,
  ErrorState,
  FadeUp,
  MapIcon,
  PageContainer,
  PillButton,
  Plus,
  PressableScale,
  Screen,
  SearchBar,
  Skeleton,
  SlidersHorizontal,
  Sparkles,
  Text,
  X,
  errorMessage,
  useToast,
  LayoutGrid,
  MoreOnScroll,
} from '@/components';
import { CollapsingBar } from '@/components/CollapsingBar';
import { useNavScroll, useTabBarSpace } from '@/components/navScroll';
import { useAuth } from '@/features/auth/AuthProvider';
import { useTastes } from '@/features/auth/useTastes';
import { DemoBanner } from '@/features/auth/DemoBanner';
import { SignInNeeded, useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { useAddToPlan } from '@/features/drafts/AddToPlanSheet';
import { AnswerView, useHere } from '@/features/ask/AnswerView';
import { openChain } from '@/features/chains/openChain';
import { ChangeLocation } from '@/features/explore/ChangeLocation';
import { inTheme, THEMES, themeOf, type ThemeKey } from '@/features/explore/ExploreThemes';
import { CommunityStrip } from '@/features/explore/CommunityStrip';
import { CARD_IMAGE_RATIO, ExploreCard } from '@/features/explore/ExploreCard';
import { ExploreMap } from '@/features/explore/ExploreMap';
import { FoundSomething } from '@/features/finds/FoundSomething';
import { FriendWheel } from '@/features/explore/FriendWheel';
import { TopicPosters } from '@/features/explore/TopicPosters';
import { FilmsRow } from '@/features/explore/FilmsRow';
import { ExploreFilterSheet } from '@/features/explore/ExploreFilterSheet';
import { useExplore, type ExploreJudged } from '@/features/explore/useExplore';
import { useNotForMe } from '@/features/explore/useNotForMe';
import { useNearMe } from '@/features/places/nearMe';
import { InviteCard } from '@/features/social/InviteCard';
import { backend } from '@/lib/backend';
import { useForecast, useMyActivity, useToggleHeart, useTracker } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { palette, radius, space, useTheme } from '@/theme';

const PAGE = 24;
const GAP = space.sm;
const STRIP_AFTER = 6;

/** Columns for the card grid: two on phones, more as the page widens. */
export function exploreColumns(width: number): number {
  return width < 560 ? 2 : width < 900 ? 3 : 4;
}

/**
 * Explore (ADR-108): search, then the nine topics as the main tabs with what people do in each under
 * them, then rows to browse: theirs, new, our picks, near them, six themes and their friends'. Which cards, in which order and why is worked
 * out on this device from the places and events it already has.
 */
export default function Explore() {
  // The front page is four short rows; a tab is one of them in full.
  const [view, setView] = useState<View_>('home');
  const theme = themeOf(view);
  const tab: DiscoverTab = view === 'home' || theme ? 'you' : (view as DiscoverTab);
  // From the tab itself: tapped again, or a shortcut held open.
  const { go } = useLocalSearchParams<{ go?: string }>();
  const searchBox = useRef<ComponentRef<typeof TextInput>>(null);
  const [onMap, setOnMap] = useState(false);
  const [filters, setFilters] = useState<ExploreFilters>(EMPTY_EXPLORE_FILTERS);
  /**
   * What was asked, and the few switches it moved (ADR-100). In this page's memory only. While there is
   * an answer it has the page under the box; closing it brings Explore back as it was.
   */
  const [typed, setTyped] = useState('');
  const [talk, setTalk] = useState<{ said: string[]; ask: Ask }>({ said: [], ask: NO_ASK });
  const asking = talk.said.length > 0;
  const [answerMap, setAnswerMap] = useState(false);
  const [went, setWent] = useState<string | undefined>(undefined);
  if (go !== went) {
    setWent(go);
    if (go === 'friends' || go === 'near') setView(go);
    if (go === 'map') setOnMap(true);
    // Explore tapped again while on the map.
    if (go === 'search') {
      setOnMap(false);
      setTalk({ said: [], ask: NO_ASK });
    }
    if (go === 'indoor' || go === 'outdoor') {
      setOnMap(false);
      setView('you');
      setFilters({ ...EMPTY_EXPLORE_FILTERS, weather: go });
    }
  }
  const { ref: scroller, y: scrolled, onScroll: noteScroll } = useNavScroll();
  const under = useTabBarSpace();
  const follow = useEffectEvent((to: string) => {
    if (to === 'search') {
      scroller.current?.scrollTo({ y: 0, animated: true });
      searchBox.current?.focus();
    }
    router.setParams({ go: undefined });
  });
  useEffect(() => {
    if (go) follow(go);
  }, [go]);
  const [picked, setDoing] = useState<string[]>([]);
  // One whose topic is no longer chosen has no chip to turn it off, so it never counts.
  const doing = picked.filter((k) => ACTIVITIES.some((a) => a.key === k && filters.topics.includes(topicOf(a.topic)))); // prettier-ignore
  /** What people do in a topic stays folded away until asked for (founder, 2027-01-02). */
  const [unfolded, setUnfolded] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [count, setCount] = useState(PAGE);
  const [width, setWidth] = useState(0);
  const x = useExplore(tab, filters, theme ? THEME_DOING[theme.key] : doing);
  const { profile, status } = useAuth();
  const guest = status === 'guest';
  const tastes = useTastes();
  const { guard, signedIn } = useRequireSignIn();
  const toast = useToast();
  const { colors } = useTheme();
  const activity = useMyActivity();
  const tracker = useTracker();
  const toggleHeart = useToggleHeart();
  const near = useNearMe();
  const notForMe = useNotForMe();
  const plan = useAddToPlan();
  const forecast = useForecast(x.today).data ?? null;
  const clock = useNow(5 * 60_000);
  const now = useMemo(() => new Date(clock), [clock]);
  const community = useQuery({
    queryKey: ['community-events'],
    queryFn: () => backend.explore.communityEvents(),
    staleTime: 10 * 60_000,
  });

  const columns = exploreColumns(width);
  const cardWidth = width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;
  // On a phone two rows fit on the screen, not one.
  const railWidth = Math.min(width - space.xl, columns > 2 ? 230 : 156);
  const hasLikes = !!tastes && tastes.interests.length + tastes.customInterests.length > 0;
  const here = useHere(false);
  /** Ticked: their spot, kept on this device. Refused, their town if we know it, and never pretended. */
  const nearMe = async (on: boolean) => {
    if (on && !near.me) {
      const got = await near.locate();
      if (got !== 'ok' && !here.town) {
        toast(got === 'denied' ? 'Location is off. Say a place instead, like “near Bishan”.' : 'I can’t tell where you are closely enough. Say a place, like “near Bishan”.'); // prettier-ignore
        return setTalk((t) => ({ ...t, ask: { ...t.ask, me: false } }));
      }
    }
    setTalk((t) => ({ ...t, ask: { ...t.ask, me: on, near: null } }));
  };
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
    // Near them without being asked, when we already know where that is and they named nowhere.
    if (!next.near && (near.me || here.town)) next.me = true;
    setAnswerMap(false);
    setTalk({ said: fresh ? [t] : [...talk.said, t].slice(-4), ask: next });
    scroller.current?.scrollTo({ y: 0, animated: false });
    if (next.me && !near.me) void nearMe(true);
  };
  /** One of the circles tapped: the rest of what they said, and every switch they moved, stay. */
  const unsay = (i: number) => {
    const rest = talk.said.filter((_, n) => n !== i);
    if (!rest.length) return setTalk({ said: [], ask: NO_ASK });
    const from = (said: readonly string[]) => said.reduce((a, t) => hear(a, t, x.today), NO_ASK);
    const was = from(talk.said);
    const moved = Object.fromEntries(Object.entries(talk.ask).filter(([k, v]) => k !== 'want' && k !== 'near' && JSON.stringify(v) !== JSON.stringify(was[k as keyof Ask]))); // prettier-ignore
    setTalk({ said: rest, ask: { ...from(rest), ...moved } });
  };
  const found = (
    <FoundSomething onPress={guard('tell us about places', () => router.push('/find'))} />
  );
  const set = (patch: Partial<ExploreFilters>) => {
    setCount(PAGE);
    // Taking a topic off takes its activities with it; the others stay.
    const kept = patch.topics;
    if (kept)
      setDoing((d) =>
        d.filter((k) => ACTIVITIES.some((a) => a.key === k && kept.includes(topicOf(a.topic)))),
      );
    setFilters((f) => ({ ...f, ...patch }));
  };
  // Choosing a topic leaves the front page for good: taking it off again shows everything, here.
  const setTopics = (topics: ExploreFilters['topics']) => {
    setUnfolded(false);
    if (view === 'home') setView('you');
    set({ topics });
  };
  const show = (v: View_) => {
    if (v === 'home') set({ topics: [] });
    scroller.current?.scrollTo({ y: 0, animated: false });
    setCount(PAGE);
    setView(v);
  };
  const nav = useNavigation();
  // Coming back by the tab starts with nothing chosen. Back from a place keeps the page as it was.
  const fresh = useEffectEvent(() => {
    if (nav.isFocused() || !filters.topics.length) return;
    show('home');
  });
  useEffect(() => nav.addListener('tabPress' as never, () => fresh()), [nav]);
  const sheetCount = sheetFilterCount(filters) + Number(filters.type !== 'all');
  const topic = filters.topics[0] ?? null;
  const narrowed = sheetCount > 0 || filters.topics.length > 0;
  const clearAll = () => {
    setCount(PAGE);
    setFilters(EMPTY_EXPLORE_FILTERS);
    setDoing([]);
  };
  const layered = view === 'home' && !narrowed;
  const pickInterests = () =>
    router.push({ pathname: '/onboarding/interests', params: { edit: '1' } });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    noteScroll(e);
  };

  // Chips for what is on in the sheet, each removable.
  const activeChips: { key: string; label: string; clear: () => void }[] = [
    ...(filters.type !== 'all'
      ? [
          {
            key: 't',
            label: filters.type === 'place' ? 'Places' : 'Events',
            clear: () => set({ type: 'all' }),
          },
        ]
      : []),
    ...(filters.weather
      ? [{ key: 'w', label: WEATHER_LABELS[filters.weather], clear: () => set({ weather: null }) }]
      : []),
    ...(filters.budget
      ? [{ key: 'b', label: COST_BAND_LABELS[filters.budget], clear: () => set({ budget: null }) }]
      : []),
  ];

  const heart = (j: ExploreJudged) => {
    const { item } = j.card;
    const state = item.kind === 'event' ? (activity.data?.get(item.listing.id)?.state ?? null) : null; // prettier-ignore
    return {
      on: item.kind === 'place' ? x.hearts.has(item.place.id) : state === 'interested',
      set: (on: boolean) => {
        if (!signedIn) {
          guard('heart places and events', () => undefined)();
          throw new SignInNeeded();
        }
        if (item.kind === 'place') return toggleHeart(item.place.id, on);
        const next = heartTap(state, on);
        return next === 'keep' ? undefined : tracker.setState(item.listing.id, next);
      },
    };
  };

  const open = (key: string) => {
    const [kind, id] = split(key);
    router.push(
      kind === 'place'
        ? { pathname: '/place/[id]', params: { id } }
        : { pathname: '/listing/[id]', params: { id } },
    );
  };
  const card = (
    j: ExploreJudged,
    w = cardWidth,
    alone = tab === 'friends',
    far = tab === 'near',
  ) => {
    const { item, key, name } = j.card;
    // A business with branches is one card, and opens all of them (ADR-111).
    const branches = item.kind === 'place' && !alone ? branchCount(name) : 0;
    const id = item.kind === 'place' ? item.place.id : item.listing.id;
    const h = heart(j);
    return (
      <ExploreCard
        key={key}
        judged={j}
        width={w}
        today={x.today}
        now={now}
        forecast={forecast}
        shared={x.shared}
        friends={x.friends.get(key) ?? []}
        rating={x.ratings?.get(key)?.average ?? null}
        distance={far}
        hearted={h.on}
        onHeart={async (on) => {
          try {
            await h.set(on);
          } catch (e) {
            if (!(e instanceof SignInNeeded)) toast(errorMessage(e));
            throw e;
          }
        }}
        onHide={guard('hide things', () => notForMe({ type: item.kind, id }, name))}
        onAdd={() => plan.add({ kind: item.kind, id }, name)}
        branches={branches}
        onPress={() => (branches > 1 ? openChain(name, { tab: 'ideas', at: x.near, of: x.exact ? 'you' : x.town }) : open(key))} // prettier-ignore
      />
    );
  };

  const wheel =
    width > 0 ? (
      <FriendWheel picks={x.friendPicks}>
        {(p) => card(p.judged, Math.min(columns > 2 ? 280 : 220, Math.floor(width * 0.52)), true)}
      </FriendWheel>
    ) : null;
  const rail = (js: readonly ExploreJudged[], alone = false, far = false) => (
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.rail}>
      {js.map((j) => card(j, railWidth, alone, far))}
    </ScrollView>
  );
  const addFriends = (
    <View style={styles.stack}>
      <Text tone="secondary">
        Nothing from your friends yet. Add some, and what they heart shows up here.
      </Text>
      <PillButton
        label="Add friends"
        iconLeft={Plus}
        variant="signal"
        size="sm"
        style={styles.start}
        onPress={guard('add friends', () => router.push('/friends'))}
      />
      {profile ? <InviteCard username={profile.username} compact /> : null}
    </View>
  );
  const wheeled = tab === 'friends' && !narrowed && x.friendPicks.length > 2;
  const all = theme ? x.items.filter((j) => inTheme(theme, j.card)) : x.items;
  const items = all.slice(0, count);
  const showStrip = tab === 'you' && !narrowed && !!community.data?.length;
  const blocks: { key: string; node: React.ReactNode }[] = [];
  for (let i = 0; i < items.length; i += columns) {
    const row = items.slice(i, i + columns);
    blocks.push({
      key: row[0]!.card.key,
      node: <View style={styles.row}>{row.map((j) => card(j))}</View>,
    });
    if (showStrip && i < STRIP_AFTER && i + columns >= STRIP_AFTER)
      blocks.push({ key: 'strip', node: <CommunityStrip events={community.data ?? []} /> });
  }

  return (
    <Screen scroll={false} bleed>
      <ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: under + space.md }}
      >
        <PageContainer style={styles.page}>
          <View style={styles.header}>
            <Text variant="h1" accessibilityRole="header">
              Explore
            </Text>
            <View style={styles.chips}>
              <PillButton
                label="Surprise me"
                iconLeft={Sparkles}
                size="sm"
                variant="ghost"
                onPress={() => router.push('/surprise')}
              />
              {signedIn && width > 420 ? (
                <PillButton
                  label="Drafts"
                  size="sm"
                  variant="ghost"
                  onPress={() => router.push('/plans/drafts')}
                />
              ) : null}
              <PillButton
                label="Post"
                iconLeft={Plus}
                size="sm"
                variant="signal"
                onPress={() => router.push('/listing/new')}
                accessibilityLabel="Post an event or a place"
              />
            </View>
          </View>
          <DemoBanner compact />
          <View style={styles.searchRow}>
            <View style={styles.flex}>
              <SearchBar
                inputRef={searchBox}
                value={typed}
                onChangeText={setTyped}
                onSubmit={() => say()}
                send
                placeholder={asking ? 'Add more, or search again' : 'Search, or ask for anything'}
                label={asking ? 'Reply' : 'Search, or ask for anything'}
              />
            </View>
            {asking ? null : (
              <PressableScale
                onPress={() => setSheet(true)}
                accessibilityRole="button"
                accessibilityLabel={sheetCount ? `Filters, ${sheetCount} on` : 'Filters'}
                style={[
                  styles.filterBtn,
                  {
                    backgroundColor: colors.raised,
                    borderColor: sheetCount ? palette.signal : colors.line,
                  },
                ]}
              >
                <SlidersHorizontal size={18} color={colors.onBackground} />
                <Text variant="caption" style={styles.bold}>
                  Filters{sheetCount ? ` · ${sheetCount}` : ''}
                </Text>
              </PressableScale>
            )}
          </View>
          <View
            style={styles.ruler}
            onLayout={(e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width))}
          />
          {asking ? (
            <AnswerView
              ask={talk.ask}
              said={talk.said}
              onAsk={(patch) => setTalk({ ...talk, ask: { ...talk.ask, ...patch } })}
              onUnsay={unsay}
              onNearMe={(on) => void nearMe(on)}
              view={answerMap ? 'map' : 'list'}
              width={width}
            />
          ) : (
            <>
              {found}
              <TopicPosters
                selected={topic}
                onPick={(key) => (key ? setTopics([key]) : show('home'))}
              />
              {layered || topic ? null : (
                <View style={styles.back}>
                  <PressableScale
                    onPress={() => {
                      clearAll();
                      show('home');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Back to all of Explore"
                    style={styles.backBtn}
                  >
                    <ArrowLeft size={20} color={colors.onBackground} />
                  </PressableScale>
                  <Text variant="h2" accessibilityRole="header" style={styles.flex}>
                    {theme?.label ??
                      (narrowed && tab === 'you' ? 'What fits' : (LAYER_TITLES[tab] ?? ''))}
                  </Text>
                </View>
              )}
              {x.activities.length > 1 && !unfolded && !doing.length ? (
                <PillButton
                  label="Narrow it down"
                  accessibilityHint="Shows what people do in this topic"
                  size="sm"
                  variant="ghost"
                  iconRight={ChevronDown}
                  onPress={() => setUnfolded(true)}
                  style={styles.start}
                />
              ) : x.activities.length > 1 ? (
                <ChipGroup
                  options={x.activities.map((n) => ({ value: n.key, label: n.label }))}
                  selected={doing}
                  onChange={(v) => {
                    setCount(PAGE);
                    setDoing(v);
                  }}
                  accessibilityLabel="What do you want to do?"
                />
              ) : null}
              {activeChips.length ? (
                <View style={styles.chips}>
                  {activeChips.map((c) => (
                    <PressableScale
                      key={c.key}
                      onPress={c.clear}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${c.label}`}
                      style={[styles.chip, { borderColor: palette.signal }]}
                    >
                      <Text variant="caption">{c.label}</Text>
                      <X size={12} color={colors.onBackground} />
                    </PressableScale>
                  ))}
                </View>
              ) : null}

              {layered || doing.length || theme || topic ? null : (
                <TabIntro tab={tab} x={x} narrowed={narrowed} onInterests={pickInterests} />
              )}
              {x.gap ? <Text tone="secondary">{x.gap}</Text> : null}
              {filters.topics.includes('arts_culture') ? <FilmsRow query={filters.query} /> : null}
              {tab === 'you' && !narrowed && !theme ? <LookFurther words={x.lookFor} /> : null}

              <View style={styles.grid}>
                {x.error && !items.length ? (
                  <ErrorState error={x.error} onRetry={x.retry} />
                ) : x.pending ? (
                  <View style={styles.row}>
                    {Array.from({ length: columns }, (_, i) => (
                      <View key={i} style={styles.ghost}>
                        <Skeleton
                          height={Math.max(110, cardWidth * CARD_IMAGE_RATIO)}
                          radius={radius.card}
                        />
                        <Skeleton width="80%" />
                        <Skeleton width="55%" height={12} />
                      </View>
                    ))}
                  </View>
                ) : layered ? (
                  <>
                    {x.layers.map((l, i) => (
                      <FadeUp key={l.tab} index={i}>
                        <LayerRow
                          title={
                            l.tab === 'you' && !hasLikes
                              ? 'Worth a look today'
                              : l.tab === 'popular' && l.ours
                                ? 'Our picks'
                                : (LAYER_TITLES[l.tab] ?? '')
                          }
                          onAll={l.items.length ? () => show(l.tab) : undefined}
                        >
                          {l.tab === 'near' ? (
                            <ChangeLocation town={x.town} exact={x.exact} />
                          ) : null}
                          {l.items.length ? (
                            rail(l.items, false, l.tab === 'near')
                          ) : l.tab === 'near' ? null : (
                            <TabIntro
                              tab={l.tab}
                              x={x}
                              narrowed={false}
                              onInterests={pickInterests}
                            />
                          )}
                          {l.tab === 'you' && (!hasLikes || l.need === 'interest') ? (
                            <PillButton
                              label={hasLikes ? 'Add more interests' : 'Pick your interests'}
                              size="sm"
                              variant="ghost"
                              style={styles.start}
                              onPress={
                                guest ? pickInterests : guard('pick interests', pickInterests)
                              }
                            />
                          ) : null}
                        </LayerRow>
                      </FadeUp>
                    ))}
                    {x.themes.map((t) =>
                      t.items.length ? (
                        <LayerRow key={t.key} title={t.label} onAll={() => show(t.key)}>
                          {rail(t.items)}
                        </LayerRow>
                      ) : null,
                    )}
                    <LayerRow
                      title="Your friends like"
                      onAll={x.friendPicks.length ? () => show('friends') : undefined}
                    >
                      {x.friendPicks.length > 2
                        ? wheel
                        : x.friendPicks.length
                          ? rail(
                              x.friendPicks.map((p) => p.judged),
                              true,
                            )
                          : addFriends}
                    </LayerRow>
                  </>
                ) : wheeled ? (
                  wheel
                ) : items.length === 0 ? (
                  narrowed ? (
                    <EmptyState
                      headline="Nothing matches yet"
                      body="Try fewer filters, or another category."
                      actionLabel="Clear filters"
                      onAction={clearAll}
                    />
                  ) : tab === 'friends' ? (
                    addFriends
                  ) : tab === 'new' ? (
                    <Text tone="secondary">Nothing new that we have checked. Look again soon.</Text>
                  ) : null
                ) : width > 0 ? (
                  // A new tab or category slides in; more of the same does not move what is there.
                  <FadeUp
                    key={`${view}/${filters.topics.join()}/${doing.join()}`}
                    style={styles.grid}
                  >
                    {blocks.map((b) => (
                      <Fragment key={b.key}>{b.node}</Fragment>
                    ))}
                  </FadeUp>
                ) : null}
                {!layered && !wheeled ? (
                  <MoreOnScroll left={all.length - count} onMore={() => setCount(count + PAGE)} />
                ) : null}
              </View>
            </>
          )}
        </PageContainer>
      </ScrollView>
      {/* Never over a map: it would cover the map's close button and search. */}
      {onMap || (asking && answerMap) ? null : <CollapsingBar title="Explore" y={scrolled} />}
      {onMap ? (
        <ExploreMap
          x={x}
          filters={filters}
          filtersOn={sheetCount}
          doing={doing}
          onTopics={setTopics}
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
      ) : asking ? (
        <View pointerEvents="box-none" style={[styles.mapPill, { bottom: under + space.xs }]}>
          <PillButton
            variant="signal"
            iconLeft={answerMap ? LayoutGrid : MapIcon}
            label={answerMap ? 'List' : 'Map'}
            accessibilityLabel={answerMap ? 'Back to the list' : 'See them all on the map'}
            onPress={() => {
              setAnswerMap(!answerMap);
              scroller.current?.scrollTo({ y: 0, animated: false });
            }}
            style={styles.centred}
          />
        </View>
      ) : x.items.length && !x.pending ? (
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
const lookFor = (idea: string) => router.push({ pathname: '/plan/ai', params: { idea } });

type View_ = 'home' | DiscoverTab | ThemeKey;
const LAYER_TITLES: Partial<Record<DiscoverTab, string>> = {
  you: 'Based on what you like',
  new: 'New, or ending soon',
  popular: 'Popular',
  near: 'Near you',
  friends: 'Your friends like',
};
/** The same array each time, so the page does not work it all out again. */
const THEME_DOING: Record<ThemeKey, readonly string[]> = Object.fromEntries(
  THEMES.map((t) => [t.key, t.doing]),
) as never;

function LayerRow(props: { title: string; onAll?: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.layer}>
      <View style={styles.header}>
        <Text variant="h2" accessibilityRole="header" style={styles.flex}>
          {props.title}
        </Text>
        {props.onAll ? (
          <PillButton
            label="See all"
            accessibilityLabel={`See all: ${props.title}`}
            size="sm"
            variant="ghost"
            onPress={props.onAll}
          />
        ) : null}
      </View>
      {props.children}
    </View>
  );
}

/** One line on what this tab is, and the one thing to give it when it has too little to go on. */
function TabIntro({
  tab,
  x,
  narrowed,
  onInterests,
}: {
  tab: DiscoverTab;
  x: ReturnType<typeof useExplore>;
  narrowed: boolean;
  onInterests: () => void;
}) {
  const { session, status } = useAuth();
  const profile = useTastes();
  const { guard } = useRequireSignIn();
  if (x.pending) return null;
  const likes = profile ? profile.interests.length + profile.customInterests.length : 0;
  if (tab === 'you')
    return (
      <View style={styles.intro}>
        <Text tone="secondary" style={styles.flex}>
          {likes
            ? 'Based on your interests. Each card says why.'
            : 'Worth a look today. Tell us what you like and this becomes yours.'}
        </Text>
        <PillButton
          label={!likes ? 'Pick interests' : x.need === 'interest' && !narrowed ? 'Add one more interest' : 'Change'} // prettier-ignore
          accessibilityLabel={likes && x.need !== 'interest' ? 'Change your interests' : undefined}
          size="sm"
          variant="ghost"
          onPress={
            session || status === 'guest' ? onInterests : guard('pick interests', () => undefined)
          }
        />
      </View>
    );
  if (tab === 'near') return <ChangeLocation town={x.town} exact={x.exact} />;
  if (tab === 'popular' && x.ours)
    return (
      <View style={styles.stack}>
        <Text variant="h2" accessibilityRole="header">
          Our picks
        </Text>
        <Text tone="secondary">
          Nothing is popular until three different people heart or save it in a month. Until then,
          these are ours.
        </Text>
      </View>
    );
  return (
    <Text tone="secondary">
      {tab === 'new'
        ? 'Just opened, about to start, or ending soon.'
        : tab === 'friends'
          ? 'Hearts, saves and ratings your friends chose to share.'
          : 'Hearted or saved by at least three different people this month.'}
    </Text>
  );
}

/** Interests nothing of ours is about: say so, and offer to look further. */
function LookFurther({ words }: { words: readonly string[] }) {
  if (!words.length) return null;
  return (
    <View style={styles.stack}>
      <Text variant="caption" tone="secondary">
        Not in our own list yet. We can look further:
      </Text>
      <View style={styles.chips}>
        {words.map((w) => (
          <PillButton
            key={w}
            label={`Find places for ${w}`}
            size="sm"
            variant="ghost"
            onPress={() => lookFor(w)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, paddingTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  flex: { flex: 1 },
  /** Only measures the page. */
  ruler: { height: 0, marginBottom: -space.md },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  bold: { fontWeight: '700' },
  back: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stack: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  grid: { gap: GAP, width: '100%' },
  layer: { gap: space.xs, marginBottom: space.md },
  rail: { gap: GAP, paddingBottom: space.sm, alignItems: 'stretch' },
  start: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', gap: GAP, alignItems: 'stretch' },
  centred: { alignSelf: 'center' },
  mapPill: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  ghost: { flex: 1, gap: space.xs },
});
