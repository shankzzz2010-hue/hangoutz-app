import { aiPlanner } from '@kaki/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  Avatar,
  CalendarDays,
  CalendarGrid,
  calendarLimits,
  Card,
  ChipGroup,
  Compass,
  PageContainer,
  Pencil,
  PillButton,
  Plus,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  UserPlus,
  useToast,
  WandSparkles,
  X,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { WithTabs } from '@/features/nav/WithTabs';
import { askedSteps, isTown, useDraft, type Row } from '@/features/planpage/draftStore';
import { moved, Mover } from '@/features/planpage/Reorder';
import { useStartNearMe } from '@/features/planpage/startNearMe';
import { Unfinished } from '@/features/planpage/Unfinished';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { FillField } from '@/features/planpage/WhereField';
import { ideaSteps } from '@/features/plans/inspo';
import { parseTime } from '@/features/plans/timeline';
import { backend, isDemo } from '@/lib/backend';
import { useFriends, useGroups, useMyBasics, useWeek } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { radius, space, useTheme } from '@/theme';

const EXAMPLES: readonly { label: string; rows: Row[] }[] = [
  {
    label: 'Run, lunch, movie, Korean',
    rows: [
      { what: 'Run', where: 'Jurong Lake Gardens' },
      { what: 'McDonald’s', where: '' },
      { what: 'Watch a movie', where: '' },
      { what: 'Korean food', where: '' },
    ],
  },
  {
    label: 'VR, spa, Astons',
    rows: [
      { what: 'VR arena', where: '' },
      { what: 'Balinese spa', where: '' },
      { what: 'Dinner at Astons', where: '' },
    ],
  },
  {
    label: 'Pottery and a cat cafe',
    rows: [
      { what: 'Pottery class', where: '' },
      { what: 'Cat cafe', where: 'Bugis' },
    ],
  },
];
const BUDGETS: readonly { label: string; from: number | null; to: number | null }[] = [
  { label: 'Any', from: null, to: null },
  { label: 'Under $20', from: null, to: 20 },
  { label: '$20 to $40', from: 20, to: 40 },
  { label: '$40 to $60', from: 40, to: 60 },
  { label: '$60 to $100', from: 60, to: 100 },
  { label: '$100+', from: 100, to: null },
];

/**
 * Describe your day (ADR-071): one way in. A row for each thing, with a place if they have one in
 * mind and a note if they are picky (ADR-078); the planner keeps their order and keeps them close.
 */
export default function AskScreen() {
  const { idea, date: asked } = useLocalSearchParams<{ idea?: string; date?: string }>();
  const toast = useToast();
  const st = useDraft();
  const { ask } = st;
  const plan = useMakePlan();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<aiPlanner.OptionsResult | null>(null);

  // "Plan inspo" and Explore open this with something written in (?idea=).
  useEffect(() => {
    const rows = ideaSteps(idea);
    if (rows.length) ask({ steps: rows });
  }, [idea, ask]);

  // The weather on Home opens this on a day (?date=).
  useEffect(() => {
    if (asked && /^\d{4}-\d{2}-\d{2}$/.test(asked)) ask({ date: asked });
  }, [asked, ask]);
  // Your own town is the start until you say otherwise. It is on the screen, so you can change it.
  const home = useMyBasics().data?.homeArea ?? null;
  useEffect(() => {
    if (home && !useDraft.getState().fromTouched && !useDraft.getState().from) ask({ from: home });
  }, [home, ask]);

  const steps = askedSteps(st.steps);
  const words = steps.map((s) => s.what).join(', ');
  const today = aiPlanner.sgDateOf(new Date(now));
  const late = new Date(now + 8 * 3_600_000).getUTCHours() >= 14;
  // A day named in their own words wins over the day we suggest.
  const saidDate = words ? aiPlanner.parseRules(words, new Date(now)).date : undefined;
  const date = st.date ?? saidDate ?? (late ? aiPlanner.addDays(today, 1) : today);
  const vibe =
    steps.length === 1 && !steps[0]!.where && !steps[0]!.note
      ? aiPlanner.VIBES.find((v) => v.label === steps[0]!.what)
      : null;
  // A feeling has no one kind of place, so it is answered with a few very different ones.
  const choices = !!vibe;
  const working = busy || plan.busy;
  const doing = useStages(plan.busy);

  async function look() {
    setBusy(true);
    try {
      setFound(
        await backend.aiPlanner.options({
          text: vibe?.text ?? words,
          date,
          near: false,
          matters: st.budget != null && st.budget <= 20 ? 'cost' : 'any',
          ...(st.from.trim() ? { start: st.from.trim() } : {}),
          ...(st.groupId ? { groupId: st.groupId } : {}),
        }),
      );
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <WithTabs>
      <Screen>
        <PageContainer padded={false} style={styles.page}>
          <ScreenHeader inline title="Describe your day" fallback="/home" />
          {found ? (
            <Options
              found={found}
              asked={vibe?.label ?? words}
              busy={plan.busy}
              onBack={() => setFound(null)}
              onChoose={(c) => void plan.make({ around: [c], date: found.date ?? date })}
            />
          ) : (
            <View style={styles.form}>
              <Unfinished limit={1} />
              <Rows />
              <When date={date} today={today} />
              <Budget />
              <Who />
              <PillButton
                label={
                  busy
                    ? 'Finding real places…'
                    : plan.busy
                      ? doing
                      : choices
                        ? 'Show me options'
                        : 'Find my options'
                }
                size="lg"
                variant="signal"
                iconLeft={choices ? Compass : WandSparkles}
                onPress={() => void (choices ? look() : plan.make({ date }))}
                disabled={working || !steps.length || tooEarly(st.startTime, st.endTime)}
              />
              {plan.problem ? (
                <Card variant="paper" contentStyle={styles.form}>
                  <Text variant="h3" role="alert">
                    {plan.problem}
                  </Text>
                </Card>
              ) : null}
              <Text variant="caption" tone="secondary">
                {choices
                  ? 'A feeling, not a place yet, so you’ll pick from a few real ones first.'
                  : 'Your order is kept: activity 1 comes first. You’ll see every place that fits, like as many as you want, then choose the best.'}
              </Text>
              <SourceNote />
              {plan.question ? (
                <Card variant="paper" contentStyle={styles.form}>
                  <Text variant="h3">{plan.question.text}</Text>
                  <View style={styles.wrap}>
                    {plan.question.quickAnswers.map((a) => (
                      <PillButton
                        key={a.value}
                        size="sm"
                        variant="ghost"
                        label={a.label}
                        onPress={() => void plan.make({ date: a.value })}
                        disabled={working}
                      />
                    ))}
                  </View>
                </Card>
              ) : null}
            </View>
          )}
        </PageContainer>
      </Screen>
    </WithTabs>
  );
}

/** What the planner is on, in the order it does it, so a few seconds don't feel stuck. */
const STAGES = ['Finding real places…', 'Checking what’s open…', 'Working out the routes…'];
function useStages(on: boolean): string {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN((x) => Math.min(x + 1, STAGES.length - 1)), 3000);
    return () => {
      clearInterval(t);
      setN(0);
    };
  }, [on]);
  return STAGES[n]!;
}

function Remove({
  label,
  below,
  onPress,
}: {
  label: string;
  below?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.remove, below && styles.below, pressed && styles.pressed]}
    >
      <X size={20} color={theme.colors.onBackgroundMuted} />
    </Pressable>
  );
}

/** The grey words in a note: the kind of thing it can look for, for this kind of activity. */
const notesLike = (what: string) =>
  /food|eat|lunch|dinner|breakfast|brunch|supper|cafe|coffee|restaurant|hawker|sushi|ramen|korean|thai|bbq|mc ?donald/i.test(what) // prettier-ignore
    ? 'Halal, outdoor seating, good for groups'
    : /run|jog|walk|cycl|bike|hike|swim|sport|gym|ball|tennis|badminton|climb|skat|park|beach/i.test(what) // prettier-ignore
      ? 'Outdoors, showers, drinking water, parking'
      : 'Indoors, toilets, parking, step-free';

/** One row for each thing they want to do, where if they know, and anything it must have. */
function Rows() {
  const steps = useDraft((s) => s.steps);
  const ask = useDraft((s) => s.ask);
  const set = (i: number, patch: Partial<Row>) =>
    ask({ steps: steps.map((r, n) => (n === i ? { ...r, ...patch } : r)) });
  const blank = steps.every((r) => !r.what.trim());
  const only = steps.length === 1 ? steps[0]!.what : '';
  const [added, setAdded] = useState(0);
  const nearMe = useStartNearMe();
  const wide = useWindowDimensions().width >= 760;
  const where = (r: Row, i: number) => (
    <View style={styles.where}>
      <FillField
        bare
        label="Where"
        accessibilityLabel={`Where for activity ${i + 1}, optional`}
        value={r.where}
        onChange={(v) => {
          set(i, { where: v });
          if (aiPlanner.isNearMe(v) && !aiPlanner.isNearMe(r.where)) void nearMe();
        }}
        maxLength={80}
        placeholder={i ? aiPlanner.NEAR_THE_REST : aiPlanner.NEAR_ME}
        fill={i ? aiPlanner.NEAR_THE_REST : aiPlanner.NEAR_ME}
        places
      />
    </View>
  );
  return (
    <View style={styles.form}>
      <View style={styles.gap}>
        <Text variant="h3" accessibilityRole="header">
          What do you want to do?
        </Text>
        {steps.map((r, i) => (
          <View key={i} style={styles.activity}>
            {steps.length > 1 ? (
              <Mover
                stacked
                name={r.what.trim() || `activity ${i + 1}`}
                index={i}
                count={steps.length}
                onMove={(by) => ask({ steps: moved(steps, i, by) })}
              />
            ) : null}
            <View style={styles.fields}>
              <View style={styles.row}>
                <View style={styles.what}>
                  <TextField
                    bare
                    label={`Activity ${i + 1}`}
                    placeholder={i ? 'Then what?' : 'Run, movie, Korean food'}
                    autoFocus={i > 0 && i === added}
                    value={r.what}
                    onChangeText={(what) => set(i, { what })}
                    maxLength={120}
                  />
                </View>
                {wide ? where(r, i) : null}
                {steps.length > 1 ? (
                  <Remove
                    label={`Remove activity ${i + 1}`}
                    onPress={() => ask({ steps: steps.filter((_, n) => n !== i) })}
                  />
                ) : null}
              </View>
              <View style={styles.row}>
                {wide ? null : where(r, i)}
                <View style={styles.what}>
                  <TextField
                    bare
                    label="Notes"
                    accessibilityLabel={`Notes for activity ${i + 1}, optional`}
                    value={r.note ?? ''}
                    onChangeText={(note) => set(i, { note })}
                    placeholder={wide ? `Notes: ${notesLike(r.what).toLowerCase()}` : 'Notes'}
                    maxLength={160}
                  />
                </View>
              </View>
            </View>
          </View>
        ))}
        {wide ? null : (
          <Text variant="caption" tone="secondary">
            {`Notes can say: ${notesLike(steps.at(-1)!.what).toLowerCase()}.`}
          </Text>
        )}
        {steps.length < aiPlanner.MAX_STEPS ? (
          <PillButton
            size="sm"
            variant="ghost"
            iconLeft={Plus}
            label="Add another"
            onPress={() => {
              setAdded(steps.length);
              ask({ steps: [...steps, { what: '', where: '' }] });
            }}
            style={styles.start}
          />
        ) : null}
      </View>
      {steps.length === 1 ? (
        <View style={styles.tight}>
          <Text variant="overline" tone="secondary">
            Not sure? Pick a feeling
          </Text>
          <ChipGroup
            options={aiPlanner.VIBES.map((v) => ({ value: v.label as string, label: v.label }))}
            selected={[only]}
            multiple={false}
            wrap
            accessibilityLabel="Pick a feeling"
            onChange={(v) => ask({ steps: [{ what: v[0] ?? '', where: '' }] })}
          />
        </View>
      ) : null}
      {blank ? (
        <View style={styles.tight}>
          <Text variant="overline" tone="secondary">
            Or start from an example
          </Text>
          <ChipGroup
            options={EXAMPLES.map((e) => ({ value: e.label, label: e.label }))}
            selected={[]}
            multiple={false}
            wrap
            accessibilityLabel="Examples"
            onChange={(v) => {
              const e = EXAMPLES.find((x) => x.label === v[0]);
              if (e) ask({ steps: e.rows });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

function When({ date, today }: { date: string; today: string }) {
  const { startTime, endTime } = useDraft();
  const ask = useDraft((s) => s.ask);
  const week = useWeek();
  const [choosing, setChoosing] = useState(false);
  const tomorrow = aiPlanner.addDays(today, 1);
  const other = date !== today && date !== tomorrow;
  const label = `${DAY[aiPlanner.weekday(date)]} ${Number(date.slice(8))} ${MONTH[Number(date.slice(5, 7)) - 1]}`;
  const sky = week.data?.find((d) => d.date === date);
  const noon = (d: string) => new Date(`${d}T12:00:00+08:00`);
  const limits = calendarLimits(noon(today));
  return (
    <>
      <View style={styles.tight}>
        <Text variant="overline" tone="secondary">
          Which day
        </Text>
        <ChipGroup
          options={[
            { value: 'today', label: 'Today' },
            { value: 'tomorrow', label: 'Tomorrow' },
            { value: 'other', label: other ? label : 'Choose a day', icon: CalendarDays },
          ]}
          selected={[choosing || other ? 'other' : date === tomorrow ? 'tomorrow' : 'today']}
          multiple={false}
          wrap
          accessibilityLabel="Which day"
          onChange={(v) => {
            if (v[0] === 'today' || v[0] === 'tomorrow') {
              setChoosing(false);
              ask({ date: v[0] === 'today' ? today : tomorrow });
              // Tapping the chosen one again clears it: only "Choose a day" does anything then.
            } else if (v[0] === 'other' || choosing || other) setChoosing((c) => !c);
          }}
        />
        {choosing ? (
          <View style={styles.calendar}>
            <CalendarGrid
              value={noon(date)}
              min={limits.min}
              max={limits.max}
              onChange={(d) => {
                ask({ date: aiPlanner.sgDateOf(d) });
                setChoosing(false);
              }}
            />
          </View>
        ) : null}
        {sky ? (
          <Text variant="caption" tone="secondary">
            {`Weather: ${sky.text.toLowerCase()}${sky.high != null ? `, up to ${sky.high}°` : ''}`}
          </Text>
        ) : null}
      </View>
      <View style={styles.pair}>
        <TimeBox
          label="Start (optional)"
          value={startTime}
          onChange={(v) => ask({ startTime: v })}
        />
        <TimeBox
          label="Finish by (optional)"
          value={endTime}
          onChange={(v) => ask({ endTime: v })}
          problem={tooEarly(startTime, endTime) ? 'That is before you start' : null}
        />
      </View>
    </>
  );
}

const tooEarly = (from: string | null, to: string | null) => !!from && !!to && to <= from;
const said = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'am' : 'pm'}`;
};
const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Any time at all, typed how people write it: 7pm, 7.30pm, 19:30. What we read is shown below. */
function TimeBox(props: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  problem?: string | null;
}) {
  const [typed, setTyped] = useState(props.value ? said(props.value) : '');
  const bad = typed.trim().length > 3 && parseTime(typed) === null;
  return (
    <View style={styles.half}>
      <TextField
        label={props.label}
        value={typed}
        onChangeText={(t) => {
          setTyped(t);
          const m = t.trim() ? parseTime(t) : null;
          props.onChange(m === null ? null : toHHMM(m));
        }}
        placeholder="Any, or 7.30pm"
        maxLength={10}
        autoCapitalize="none"
        autoCorrect={false}
        error={bad ? 'Try 7pm, 7.30pm or 19:30' : (props.problem ?? null)}
        {...(props.value && said(props.value) !== typed.trim() ? { hint: said(props.value) } : {})}
      />
    </View>
  );
}

function Budget() {
  const { budget, budgetFrom } = useDraft();
  const ask = useDraft((s) => s.ask);
  const now = BUDGETS.find((b) => b.from === budgetFrom && b.to === budget) ?? BUDGETS[0]!;
  return (
    <View style={styles.tight}>
      <Text variant="overline" tone="secondary">
        Budget each
      </Text>
      <ChipGroup
        options={BUDGETS.map((b) => ({ value: b.label, label: b.label }))}
        selected={[now.label]}
        multiple={false}
        wrap
        accessibilityLabel="Budget for each person"
        onChange={(v) => {
          const b = BUDGETS.find((x) => x.label === v[0]) ?? BUDGETS[0]!;
          ask({ budget: b.to, budgetFrom: b.from });
        }}
      />
    </View>
  );
}

/** Everyone and where they set off from, so the plan is fair to all of them. */
function Who() {
  const groups = useGroups();
  const friends = useFriends();
  const { from, groupId, others } = useDraft();
  const mine = friends.data?.friends ?? [];
  const free = mine.filter((f) => !others.some((o) => o.id === f.id)).slice(0, 12);
  const ask = useDraft((s) => s.ask);
  const set = (i: number, patch: Partial<(typeof others)[number]>) =>
    ask({ others: others.map((o, n) => (n === i ? { ...o, ...patch } : o)) });
  return (
    <View style={styles.gap}>
      <Text variant="overline" tone="secondary">
        Who is coming, and from where
      </Text>
      {groups.data?.length ? (
        <ChipGroup
          options={[
            { value: '', label: 'No group' },
            ...groups.data.map((g) => ({ value: g.id, label: g.name })),
          ]}
          selected={[groupId ?? '']}
          multiple={false}
          wrap
          accessibilityLabel="Which group is coming"
          onChange={(v) => ask({ groupId: v[0] || null })}
        />
      ) : null}
      <TextField
        label="You’re coming from (optional)"
        value={from}
        onChangeText={(v) => ask({ from: v, fromTouched: true })}
        maxLength={60}
        placeholder="Town, MRT station or postal code"
      />
      {others.map((o, i) => {
        const friend = o.id ? mine.find((f) => f.id === o.id) : undefined;
        return (
          <View key={o.id ?? i} style={styles.row}>
            {friend ? (
              <View style={styles.friend}>
                <Avatar
                  name={friend.displayName}
                  url={friend.avatarUrl}
                  seed={friend.id}
                  size={36}
                />
                <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
                  {friend.displayName}
                </Text>
              </View>
            ) : (
              <View style={styles.where}>
                <TextField
                  label="Name"
                  accessibilityLabel={`Friend ${i + 1}, name`}
                  value={o.name}
                  onChangeText={(name) => set(i, { name })}
                  maxLength={30}
                />
              </View>
            )}
            <View style={styles.what}>
              <TextField
                label="Coming from (optional)"
                accessibilityLabel={`${o.name.trim() || `Friend ${i + 1}`}, town or MRT station`}
                value={o.area}
                onChangeText={(area) => set(i, { area })}
                maxLength={40}
                placeholder="Town or MRT station"
                {...(o.area.trim() && !isTown(o.area) && o.area.trim().length > 2
                  ? { error: 'A town or station is enough' }
                  : {})}
              />
            </View>
            <Remove
              below
              label={`Remove ${o.name.trim() || `friend ${i + 1}`}`}
              onPress={() => ask({ others: others.filter((_, n) => n !== i) })}
            />
          </View>
        );
      })}
      {free.length && others.length < 8 ? (
        <ChipGroup
          options={free.map((f) => ({ value: f.id, label: `+ ${f.displayName}` }))}
          selected={[]}
          multiple={false}
          accessibilityLabel="Add a friend"
          onChange={(v) => {
            const f = mine.find((x) => x.id === v[0]);
            if (f) ask({ others: [...others, { id: f.id, name: f.displayName, area: '' }] });
          }}
        />
      ) : null}
      {others.length < 8 ? (
        <PillButton
          size="sm"
          variant="ghost"
          iconLeft={UserPlus}
          label="Add someone else"
          onPress={() => ask({ others: [...others, { name: '', area: '' }] })}
          style={styles.start}
        />
      ) : null}
      <Text variant="caption" tone="secondary">
        Friends on Hangoutz need nothing more: we go by the hearts they share with you. Towns are
        used for this plan only, then forgotten, and the AI never sees them.
      </Text>
    </View>
  );
}

function SourceNote() {
  const { session } = useAuth();
  if (!isDemo && session) return null;
  return (
    <Text variant="caption" tone="secondary">
      {isDemo
        ? 'The demo uses open map data only. The live app searches Google Maps.'
        : 'Sign in to search Google Maps. Without it, plans use open map data, which misses many places.'}
    </Text>
  );
}

/** Three to five real places side by side, each with what is different about it. */
function Options(props: {
  found: aiPlanner.OptionsResult;
  asked: string;
  busy: boolean;
  onBack: () => void;
  onChoose: (c: aiPlanner.Candidate) => void;
}) {
  const { found } = props;
  const wide = useWindowDimensions().width >= 760;
  const cards = found.options.map((o) => (
    <OptionCard
      key={o.candidate.id}
      option={o}
      wide={wide}
      busy={props.busy}
      onChoose={() => props.onChoose(o.candidate)}
    />
  ));
  return (
    <View style={styles.form} accessibilityLiveRegion="polite">
      <Text variant="h2" accessibilityRole="header">
        {found.options.length > 1
          ? `${found.options.length} to compare`
          : found.options.length
            ? 'One that fits'
            : 'Nothing that fits yet'}
      </Text>
      <Text tone="secondary">
        {[`For “${found.asked ?? props.asked}”.`, found.note].filter(Boolean).join(' ')}
      </Text>
      {wide ? (
        <View style={styles.options}>{cards}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.strip}>
          {cards}
        </ScrollView>
      )}
      <PillButton
        size="sm"
        variant="ghost"
        iconLeft={Pencil}
        label="Change what I asked"
        onPress={props.onBack}
        disabled={props.busy}
        style={styles.start}
      />
    </View>
  );
}

function OptionCard({
  option: o,
  wide,
  busy,
  onChoose,
}: {
  option: aiPlanner.PlaceOption;
  wide: boolean;
  busy: boolean;
  onChoose: () => void;
}) {
  const theme = useTheme();
  const c = o.candidate;
  return (
    <View
      style={[
        styles.option,
        wide ? styles.optionWide : styles.optionNarrow,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
      ]}
    >
      <Text variant="caption" tone="secondary">
        {o.type}
      </Text>
      <Text variant="h3">{c.name}</Text>
      {c.address ? (
        <Text variant="caption" tone="secondary">
          {c.address}
        </Text>
      ) : null}
      <View style={styles.tight}>
        {o.different.map((d) => (
          <Text key={d}>{d}</Text>
        ))}
      </View>
      <View style={[styles.facts, { borderColor: theme.colors.line }]}>
        {o.facts.map((f) => (
          <View key={f.label} style={styles.fact}>
            <Text variant="caption" tone="secondary">
              {f.label}
            </Text>
            <Text variant="caption" style={f.best ? styles.best : undefined}>
              {f.value}
            </Text>
          </View>
        ))}
      </View>
      {c.attribution ? (
        <Text variant="caption" tone="secondary">
          {c.attribution}
        </Text>
      ) : null}
      <PillButton
        size="sm"
        variant="ink"
        label={busy ? 'Working…' : 'Build my day around this'}
        accessibilityLabel={`${busy ? 'Working…' : 'Build my day around this'}: ${c.name}`}
        onPress={onChoose}
        disabled={busy}
        style={styles.choose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.sm, maxWidth: 880 },
  form: { gap: space.sm },
  tight: { gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  gap: { gap: space.xs },
  pressed: { opacity: 0.6 },
  remove: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  // Beside a field with a label, level with the field itself.
  below: { marginTop: 26 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  activity: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  fields: { flex: 1, minWidth: 0, gap: 6 },
  what: { flex: 5, minWidth: 0 },
  where: { flex: 5, minWidth: 0 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  half: { flex: 1, minWidth: 140 },
  calendar: { maxWidth: 380 },
  friend: {
    flex: 5,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: 24,
    minHeight: 52,
  },
  shrink: { flexShrink: 1 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  strip: { gap: space.sm, paddingBottom: space.sm },
  start: { alignSelf: 'flex-start' },
  optionWide: { flexGrow: 1, flexBasis: 250 },
  optionNarrow: { width: 236 },
  option: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.xs,
  },
  facts: { borderTopWidth: 1, paddingTop: space.xs, gap: space.xxs },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  best: { fontWeight: '700' },
  choose: { marginTop: 'auto' },
});
