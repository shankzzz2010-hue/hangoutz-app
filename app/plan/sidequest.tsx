import {
  ACTIVITY_BY_KEY,
  aiPlanner,
  clock12,
  EMPTY_EXPLORE_FILTERS,
  seededRandom,
  sidequestSpots,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ArrowLeft,
  ArrowRight,
  Card,
  Checkbox,
  ChipGroup,
  Dices,
  LoadingCards,
  PageContainer,
  PillButton,
  Plus,
  PressableScale,
  RotateCcw,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
  WandSparkles,
} from '@/components';
import { glassStyle } from '@/components/glass';
import { useAuth } from '@/features/auth/AuthProvider';
import { useExplore, type ExploreJudged } from '@/features/explore/useExplore';
import { FLOATING_SPACE } from '@/features/nav/FloatingTabs';
import { WithTabs } from '@/features/nav/WithTabs';
import { useDraft } from '@/features/planpage/draftStore';
import { PlanModes } from '@/features/planpage/PlanModes';
import { Unfinished } from '@/features/planpage/Unfinished';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { When } from '@/features/planpage/When';
import { PlaceField } from '@/features/planpage/WhereField';
import { Remove, Who } from '@/features/planpage/Who';
import { SpotCard } from '@/features/sidequest/SpotCard';
import { asDay, seedOf, setOffAt, spotCandidate } from '@/features/sidequest/spots';
import { useSidequest, type Quest } from '@/features/sidequest/store';
import { backend } from '@/lib/backend';
import { useMyBasics } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space, useTheme } from '@/theme';

/**
 * "Give me a sidequest" (ADR-087): a feeling, a vibe, something broad, or nothing at all, as many as
 * they like. Each brings twenty real places to pick from, and the picks become a day in that order,
 * from their door and back. Surprise me stays the wheel; this is the one you plan with.
 */
export default function SidequestScreen() {
  const at = useSidequest((s) => s.at);
  return <WithTabs>{at === null ? <Asking /> : <Picking key={at} at={at} />}</WithTabs>;
}

const FEW = 11;
const MORE = 'more';

const useDay = () => {
  const now = useNow();
  const date = useDraft((s) => s.date);
  const startTime = useDraft((s) => s.startTime);
  const today = aiPlanner.sgDateOf(new Date(now));
  const late = new Date(now + 8 * 3_600_000).getUTCHours() >= 20;
  const day = date ?? (late ? aiPlanner.addDays(today, 1) : today);
  return { today, date: day, setOff: startTime ?? setOffAt(day, now) };
};

function Asking() {
  const { quests, blind, set } = useSidequest();
  const { from, ask } = useDraft();
  const { profile } = useAuth();
  const { today, date, setOff } = useDay();
  const [busy, setBusy] = useState(false);
  const [noStart, setNoStart] = useState(false);
  const [added, setAdded] = useState(0);
  const [all, setAll] = useState(false);
  const home = useMyBasics().data?.homeArea ?? null;
  useEffect(() => {
    if (home && !useDraft.getState().fromTouched && !useDraft.getState().from) ask({ from: home });
  }, [home, ask]);
  const change = (i: number, vibe: string) =>
    set({ quests: quests.map((q, n) => (n === i ? { vibe, read: null } : q)) });
  const care = quests.some((q) => aiPlanner.needsCare(q.vibe));
  const last = quests.length - 1;
  const likes = profile ? profile.interests.length + profile.customInterests.length : 0;

  async function go() {
    if (!from.trim()) {
      setNoStart(true);
      return;
    }
    setBusy(true);
    const reads = quests.map((q) => aiPlanner.readVibe(q.vibe));
    const ask = quests.map((q, i) => (q.vibe.trim() && aiPlanner.needsAi(reads[i]!) ? q.vibe.trim().slice(0, aiPlanner.MAX_VIBE) : '')); // prettier-ignore
    const ai = ask.some(Boolean) ? await backend.aiPlanner.vibes(ask).catch(() => []) : [];
    const next: Quest[] = quests.map((q, i) => ({
      vibe: q.vibe,
      read: ask[i] && ai[i]?.length ? { activities: ai[i]!, took: q.vibe.trim(), how: 'ai' } : reads[i]!, // prettier-ignore
    }));
    setBusy(false);
    set({ quests: next, at: 0, picks: [] });
  }

  return (
    <Screen>
      <PageContainer padded={false} style={styles.page}>
        <ScreenHeader inline title="Plan your day" fallback="/home" />
        <PlanModes at="sidequest" />
        {/* Also opens the list a finished sidequest is kept in. */}
        <Unfinished limit={1} />
        <View style={styles.gap}>
          <Text variant="h2" accessibilityRole="header">
            What’s the vibe?
          </Text>
          <Text tone="secondary">
            A feeling, a mood or something broad. Leave it empty and we surprise you. You pick from
            20 real places for each one, and we plan them in this order.
          </Text>
          {quests.map((q, i) => (
            <View key={i} style={styles.row}>
              <View style={styles.flex}>
                <TextField
                  label={quests.length > 1 ? `Sidequest ${i + 1}` : 'Your sidequest'}
                  value={q.vibe}
                  onChangeText={(v) => change(i, v)}
                  placeholder={
                    i ? 'Then what? Or leave it to us' : 'Bored, main character, something weird'
                  }
                  autoFocus={i > 0 && i === added}
                  maxLength={aiPlanner.MAX_VIBE}
                />
              </View>
              {quests.length > 1 ? (
                <Remove
                  below
                  label={`Remove sidequest ${i + 1}`}
                  onPress={() => set({ quests: quests.filter((_, n) => n !== i) })}
                />
              ) : null}
            </View>
          ))}
          {care ? (
            <Care />
          ) : (
            <ChipGroup
              options={[
                ...(all ? aiPlanner.VIBE_CHIPS : aiPlanner.VIBE_CHIPS.slice(0, FEW)).map((v) => ({
                  value: v,
                  label: v,
                })),
                { value: MORE, label: all ? 'Fewer' : 'More vibes' },
              ]}
              selected={[quests[last]!.vibe]}
              multiple={false}
              wrap
              accessibilityLabel={`A vibe for sidequest ${last + 1}`}
              onChange={(v) => (v[0] === MORE ? setAll(!all) : change(last, v[0] ?? ''))}
            />
          )}
          {!care && quests.length < aiPlanner.MAX_QUESTS ? (
            <PillButton
              size="sm"
              variant="ghost"
              iconLeft={Plus}
              label="Add another sidequest"
              onPress={() => {
                setAdded(quests.length);
                set({ quests: [...quests, { vibe: '', read: null }] });
              }}
              style={styles.start}
            />
          ) : null}
        </View>
        <View style={styles.tight}>
          <Checkbox
            checked={blind}
            onChange={(v) => set({ blind: v })}
            label="Don’t consider my interests"
          />
          <Text variant="caption" tone="secondary">
            {blind
              ? 'Nothing about you is used. The rarest things we know come first.'
              : likes
                ? 'We lean on what you like and say why. Tick this for true randomness.'
                : 'We don’t know what you like yet, so these start with the unusual. Pick interests in Profile to change that.'}
          </Text>
        </View>
        {care ? null : (
          <>
            <When date={date} today={today} finish={false} starts={clock12(setOff)} />
            <View style={styles.tight}>
              <PlaceField
                label="Set off from, and come home to"
                value={from}
                onChange={(v) => {
                  setNoStart(false);
                  ask({ from: v, fromTouched: true });
                }}
                placeholder="Address, postal code or station"
                exact
              />
              {noStart ? (
                <Text variant="caption" tone="accent" role="alert">
                  Say where you set off from, so the way there and back home is in the plan. A town
                  is enough.
                </Text>
              ) : null}
            </View>
            <Who own={false} />
            <PillButton
              label={
                busy
                  ? 'Reading the vibe…'
                  : quests.length > 1
                    ? 'Find my sidequests'
                    : 'Find my sidequest'
              }
              size="lg"
              variant="signal"
              iconLeft={Dices}
              onPress={() => void go()}
              disabled={busy}
            />
          </>
        )}
      </PageContainer>
    </Screen>
  );
}

/** Somebody who writes this needs a person, not a day out. */
function Care() {
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" role="alert">
        That sounds really heavy. You don’t have to carry it alone.
      </Text>
      <Text>
        If you might hurt yourself or are in danger now, call 995. To talk to someone at any hour,
        free, call Samaritans of Singapore on 1767, or the national mindline on 1771. Telling
        someone you trust today helps too.
      </Text>
      <View style={styles.wrap}>
        <PillButton
          label="Call 1767"
          variant="signal"
          onPress={() => void Linking.openURL('tel:1767')}
        />
        <PillButton
          label="Call 1771"
          variant="ink"
          onPress={() => void Linking.openURL('tel:1771')}
        />
      </View>
      <Text variant="caption" tone="secondary">
        What you wrote stays on this page. We don’t save it or send it anywhere.
      </Text>
    </Card>
  );
}

function Picking({ at }: { at: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { quests, blind, picks, set } = useSidequest();
  const plan = useMakePlan();
  const { date, setOff } = useDay();
  const quest = quests[at]!;
  const read = quest.read ?? aiPlanner.readVibe(quest.vibe);
  const x = useExplore('you', EMPTY_EXPLORE_FILTERS, read.activities);
  const [seed] = useState(() => Date.now());
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [width, setWidth] = useState(0);
  const before = picks.filter((p) => p.quest < at).at(-1)?.candidate ?? null;
  // Settled for a round: a pick must not deal the cards again under someone's thumb.
  const [taken] = useState(() => picks.filter((p) => p.quest !== at).map((p) => p.key));
  const ready = !x.pending && !x.looking;
  const spots = useMemo(
    () =>
      ready
        ? sidequestSpots<ExploreJudged>(x.everything, {
            wanted: read.activities.flatMap((k) => ACTIVITY_BY_KEY.get(k) ?? []),
            mine: !blind,
            cheap: read.cheap,
            today: x.today,
            had: new Set([...taken, ...seen]),
            near: before ? { lat: before.lat, lng: before.lng } : null,
            random: seededRandom(seedOf(seed, at, round)),
          })
        : [],
    // Dealt once a round. What loads later, or a heart, does not move the cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, round, blind],
  );
  const mine = picks.filter((p) => p.quest === at);
  const next = quests[at + 1];
  const columns = width >= 1000 ? 4 : width >= 640 ? 3 : 2;
  const cardWidth = width ? Math.floor((width - space.sm * (columns - 1)) / columns) : 0;
  const based = blind ? [] : [...new Set(spots.flatMap((s) => /^Because you like (.+)$/.exec(s.why ?? '')?.[1] ?? []))]; // prettier-ignore

  const pick = (j: ExploreJudged) => {
    const key = j.card.key;
    if (picks.some((p) => p.key === key)) {
      set({ picks: picks.filter((p) => p.key !== key) });
      return;
    }
    if (picks.length >= aiPlanner.MAX_SHARED) {
      toast(`${aiPlanner.MAX_SHARED} stops is a full day. Take one off first.`);
      return;
    }
    const candidate = j.card.item.kind === 'place' ? spotCandidate(j.card.item.place, new Date().toISOString()) : null; // prettier-ignore
    if (candidate)
      set({ picks: [...picks, { quest: at, key, candidate }].sort((a, b) => a.quest - b.quest) });
  };
  const deal = () => {
    const keep = new Set(mine.map((p) => p.key));
    set({ picks: picks.filter((p) => p.quest !== at || keep.has(p.key)) });
    setSeen(new Set([...seen, ...spots.map((s) => s.judged.card.key)]));
    setRound(round + 1);
  };
  const go = () => {
    if (next) set({ at: at + 1 });
    else void plan.make({ shared: asDay(picks.map((p) => p.candidate)), date, begins: setOff });
  };
  const title = quest.vibe.trim() || 'Surprise me';
  return (
    <View style={styles.flex}>
      <Screen>
        <PageContainer padded={false} style={styles.wide}>
          <Text variant="h1" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {quests.length > 1 ? (
            <Text
              variant="overline"
              tone="secondary"
            >{`Sidequest ${at + 1} of ${quests.length}`}</Text>
          ) : null}
          {!ready ? (
            <LoadingCards />
          ) : (
            <>
              <Text tone="secondary" accessibilityLiveRegion="polite">
                {said(read, quest.vibe, spots.length, blind, based)}
              </Text>
              <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                {cardWidth
                  ? spots.map(({ judged, why }) => (
                      <SpotCard
                        key={judged.card.key}
                        judged={judged}
                        why={why}
                        shared={x.shared}
                        width={cardWidth}
                        on={picks.some((p) => p.key === judged.card.key)}
                        onPick={() => pick(judged)}
                        onOpen={() => {
                          if (judged.card.item.kind === 'place')
                            router.push({ pathname: '/place/[id]', params: { id: judged.card.item.place.id } }); // prettier-ignore
                        }}
                      />
                    ))
                  : null}
              </View>
              <PillButton
                label={spots.length ? 'Give me 20 others' : 'Start again'}
                variant="ghost"
                iconLeft={RotateCcw}
                onPress={
                  spots.length
                    ? deal
                    : () => {
                        setSeen(new Set());
                        setRound(round + 1);
                      }
                }
                style={styles.start}
              />
              {plan.problem ? (
                <Card variant="paper">
                  <Text role="alert">{plan.problem}</Text>
                </Card>
              ) : null}
            </>
          )}
          <View style={styles.foot} />
        </PageContainer>
      </Screen>
      <View
        pointerEvents="box-none"
        style={[styles.sticky, { bottom: FLOATING_SPACE + Math.max(insets.bottom, 0) - space.sm }]}
      >
        <View
          style={[
            styles.bar,
            glassStyle(theme.dark),
            { borderColor: theme.colors.line, backgroundColor: theme.colors.raised },
          ]}
          accessibilityLiveRegion="polite"
        >
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={at ? 'Back to the sidequest before' : 'Change what I asked'}
            onPress={() => set({ at: at ? at - 1 : null })}
            disabled={plan.busy}
            style={styles.prev}
          >
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </PressableScale>
          <Text
            variant="bodyStrong"
            style={[styles.flex, { color: theme.colors.onBackground }]}
            numberOfLines={1}
          >
            {mine.length ? `${mine.length} picked` : 'Pick what you like'}
          </Text>
          <PillButton
            variant={mine.length || (!next && picks.length) ? 'signal' : 'ink'}
            iconRight={next ? ArrowRight : undefined}
            iconLeft={next ? undefined : WandSparkles}
            label={plan.busy ? 'Working out times…' : next ? (mine.length ? 'Next sidequest' : 'Skip') : 'Plan it all'} // prettier-ignore
            onPress={go}
            disabled={plan.busy || !ready || (!next && !picks.length)}
            style={styles.centre}
          />
        </View>
      </View>
    </View>
  );
}

/** What we made of their words, said plainly, so a wrong guess is easy to see. */
function said(
  r: aiPlanner.VibeRead,
  vibe: string,
  n: number,
  blind: boolean,
  based: readonly string[],
): string {
  if (!n) return 'You have seen everything we know for this one.';
  const count = n === 1 ? '1 place' : `${n} places`;
  const about = based.length ? ` Based on what you like: ${based.slice(0, 3).join(', ')}${based.length > 3 ? ' and more' : ''}.` : blind ? ' Your interests are not used.' : ''; // prettier-ignore
  if (!vibe.trim()) return `${count}, dealt at random.${about}`;
  if (r.how === 'none') return `We couldn’t place “${vibe.trim()}”, so here are ${count} at random.${about}`; // prettier-ignore
  if (r.how === 'ai' || r.how === 'guess') {
    const kinds = r.activities.slice(0, 4).flatMap((k) => ACTIVITY_BY_KEY.get(k)?.label.toLowerCase() ?? []); // prettier-ignore
    return `We took that as ${kinds.join(', ')}. ${count}.${about}`;
  }
  return `${count} for ${r.took!.toLowerCase()}.${about}`;
}

const styles = StyleSheet.create({
  title: { paddingTop: space.md },
  page: { gap: space.md, maxWidth: 880 },
  wide: { gap: space.sm, maxWidth: 1120 },
  gap: { gap: space.sm },
  tight: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  centre: { alignSelf: 'center' },
  foot: { height: 72 },
  prev: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.md,
  },
  bar: {
    width: '100%',
    maxWidth: 520,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: 30,
    borderWidth: 1,
  },
});
