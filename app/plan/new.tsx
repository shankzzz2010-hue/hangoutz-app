import { MAX_PLAN_CHOICES, MAX_PLAN_STOPS, type PlanKind, type PriceBand } from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Check,
  Checkbox,
  ChevronDown,
  Sparkles,
  Vote,
  X,
  Zap,
  ChipGroup,
  LoadingCards,
  Pencil,
  PillButton,
  Plus,
  Screen,
  ScreenHeader,
  Share2,
  Text,
  TextField,
  Trash2,
  useToast,
  WheelPicker,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { AskComposer } from '@/features/plans/ask/AskComposer';
import { LocationField } from '@/features/plans/LocationField';
import { parsePlan, type ParsedPlan } from '@/features/plans/parse';
import { StopEditor } from '@/features/plans/StopEditor';
import { buildSuggestions } from '@/features/plans/suggest';
import { defaultTitle, formatDay, formatTime } from '@/features/plans/time';
import { whenLabel } from '@/features/plans/timeline';
import { WhenPicker } from '@/features/plans/WhenPicker';
import type { GuestListMode, Place, PlanDetail, StopDraft, StopLocation } from '@/lib/backend';
import {
  useFriendHearts,
  useFriends,
  useGroups,
  useMyHearts,
  useMyVisits,
  usePlan,
  usePlanActions,
  usePlaces,
  useListings,
} from '@/lib/queries';
import { sharePlan } from '@/lib/share';
import { space } from '@/theme';

const BUDGETS = [
  { value: 'any', label: 'Any budget' },
  { value: '0', label: 'Free' },
  { value: '1', label: '$0 – $10' },
  { value: '2', label: '$10 – $25' },
  { value: '3', label: '$25 – $50' },
  { value: '4', label: '$50 – $75' },
  { value: '5', label: '$75+' },
] as const;
type Budget = (typeof BUDGETS)[number]['value'];

const CLOSES = [
  { value: 'none', label: 'No deadline' },
  { value: '6', label: 'In 6 hours' },
  { value: '24', label: 'In 24 hours' },
  { value: '48', label: 'In 2 days' },
];

const KINDS: { value: PlanKind; label: string }[] = [
  { value: 'spontaneous', label: 'Soon' },
  { value: 'scheduled', label: 'Pick a date' },
  { value: 'decide', label: 'Give friends options' },
];

const KIND_HINT: Record<PlanKind, string> = {
  spontaneous: 'Something soon, like supper tonight. Only the friends you pick see it.',
  scheduled: 'A day and time to aim for. Friends say going, interested, maybe or can’t.',
  decide: 'Not sure where yet? List a few options, see what everyone is up for, then you pick.',
};

/** Where a plan goes when nobody has picked a place yet. */
const UNDECIDED = 'Place to be decided';

const GUEST_MODES: { value: GuestListMode; label: string }[] = [
  { value: 'creator', label: 'I pick' },
  { value: 'vote', label: 'Decide together' },
];

type Params = {
  placeId?: string;
  groupId?: string;
  /** Comma-separated friend ids, e.g. the friends who share a heart. */
  invitees?: string;
  mode?: GuestListMode;
  only?: string;
  /** Start from a listing: its title, time and location, and the friends interested in it. */
  listingId?: string;
  /** Plan again: copy an earlier plan's activity, places and people (not its times). */
  from?: string;
  kind?: PlanKind;
  /** Prefill the one-line box, e.g. from Home's "Going out?" */
  text?: string;
  /** A friend's plan as a template: catalogue place ids in order, and its title. */
  template?: string;
  title?: string;
  /** Options to vote on, as catalogue place ids (from a collection). */
  options?: string;
  /** The long form: voting, budget, deadline and more stops. */
  more?: string;
};

/**
 * Asking friends out is one short screen (AskComposer, v4 section 4). Votes, copies of earlier
 * plans and plans with several stops keep the long form.
 */
export default function NewPlan() {
  const places = usePlaces();
  const params = useLocalSearchParams<Params>();
  const { listingId, from } = params;
  const long =
    !!from ||
    !!params.more ||
    !!params.template ||
    params.kind === 'decide' ||
    params.mode === 'vote';
  const listings = useListings();
  const source = usePlan(from ?? '');
  if (places.isPending || (listingId && listings.isPending) || (from && source.isPending)) {
    return (
      <Screen>
        <ScreenHeader title={long ? 'New plan' : 'Ask your friends'} fallback="/plans" />
        <LoadingCards />
      </Screen>
    );
  }
  if (!long)
    return (
      <AskComposer
        places={places.data ?? []}
        start={{
          place: places.data?.find((p) => p.id === params.placeId) ?? null,
          listing: listings.data?.find((l) => l.id === listingId) ?? null,
          groupId: params.groupId ?? null,
          invitees: params.invitees ? params.invitees.split(',').filter(Boolean) : [],
          text: params.text ?? '',
        }}
      />
    );
  return <NewPlanForm places={places.data ?? []} source={from ? (source.data ?? null) : null} />;
}

const placeLocation = (p: Place): StopLocation => ({
  placeId: p.id,
  name: p.name,
  address: p.address,
  lat: p.lat,
  lng: p.lng,
});

function NewPlanForm({ places, source }: { places: Place[]; source: PlanDetail | null }) {
  const { profile } = useAuth();
  const params = useLocalSearchParams<Params>();
  const toast = useToast();
  const hearts = useMyHearts();
  const visits = useMyVisits();
  const friendHearts = useFriendHearts();
  const friends = useFriends();
  const groups = useGroups();
  const actions = usePlanActions();

  // Clock and draft seed read once per mount, so render stays pure.
  const [now] = useState(() => Date.now());
  const [seed] = useState(() => `draft-${Math.random().toString(36).slice(2)}`);

  const listings = useListings();
  // Read once: the form then owns these values.
  const [listing] = useState(() =>
    params.listingId ? (listings.data?.find((l) => l.id === params.listingId) ?? null) : null,
  );
  const [kind, setKind] = useState<PlanKind>(
    () =>
      source?.kind ??
      (params.kind && KINDS.some((k) => k.value === params.kind) ? params.kind : 'scheduled'),
  );
  const [line, setLine] = useState(() => params.text ?? '');
  const [parsed, setParsed] = useState<ParsedPlan | null>(null);
  const [choices, setChoices] = useState<{ label: string; placeId: string | null }[]>(() =>
    source?.choices.length
      ? source.choices.map((c) => ({ label: c.label, placeId: c.placeId }))
      : (params.options ?? '')
          .split(',')
          .flatMap((id) => {
            const p = places.find((x) => x.id === id);
            return p ? [{ label: p.name.slice(0, 80), placeId: p.id }] : [];
          })
          .slice(0, MAX_PLAN_CHOICES),
  );
  const [choiceText, setChoiceText] = useState('');
  // Open when the plan starts with more than one stop, so the extra stops are seen.
  const [details, setDetails] = useState(
    () => (source?.stops.length ?? 0) > 1 || (params.template ?? '').includes(','),
  );
  // Read once: a friend's plan used as a template (only places still in the catalogue).
  const [templatePlaces] = useState(() =>
    source
      ? []
      : (params.template ?? '')
          .split(',')
          .map((id) => places.find((p) => p.id === id))
          .filter((p): p is Place => !!p)
          .slice(0, 8),
  );
  const [title, setTitle] = useState(() =>
    source
      ? source.title
      : listing
        ? listing.title.slice(0, 60)
        : (templatePlaces.length || params.options) && params.title
          ? params.title.slice(0, 60)
          : '',
  );
  const [startsAt, setStartsAt] = useState<string | null>(() =>
    listing?.startsAt && Date.parse(listing.startsAt) > now ? listing.startsAt : null,
  );
  const [location, setLocation] = useState<StopLocation | null>(() => {
    if (listing && (listing.locationName || listing.address)) {
      return {
        placeId: null,
        name: listing.locationName ?? listing.title,
        address: listing.address,
        lat: listing.lat,
        lng: listing.lng,
      };
    }
    const fromTemplate = templatePlaces[0];
    if (fromTemplate) return placeLocation(fromTemplate);
    const first = source?.stops[0]?.location;
    if (first && first.name !== UNDECIDED && first.name !== 'To be decided') return { ...first };
    const p = places.find((x) => x.id === params.placeId);
    return p ? placeLocation(p) : null;
  });
  const [note, setNote] = useState(() =>
    listing ? `For ${listing.title}. Register on the organiser's site first.`.slice(0, 200) : '',
  );
  const [more, setMore] = useState<StopDraft[]>(() =>
    source
      ? source.stops
          .slice(1)
          .map((x) => ({ startsAt: null, location: { ...x.location }, note: x.note }))
      : templatePlaces
          .slice(1)
          .map((p) => ({ startsAt: null, location: placeLocation(p), note: null })),
  );
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [budget, setBudget] = useState<Budget>('any');
  const [closes, setCloses] = useState<string[]>(['none']);
  const [groupId, setGroupId] = useState<string[]>(params.groupId ? [params.groupId] : []);
  const [invitees, setInvitees] = useState<string[]>(() =>
    source
      ? source.members.map((m) => m.id).filter((id) => id !== profile?.id)
      : params.invitees
        ? params.invitees.split(',').filter(Boolean)
        : [],
  );
  const [mode, setMode] = useState<GuestListMode[]>([params.mode === 'vote' ? 'vote' : 'creator']);
  const [busy, setBusy] = useState(false);

  const group = groups.data?.find((g) => g.id === groupId[0]) ?? null;
  const audienceIds = group ? group.members.map((m) => m.id) : invitees;
  const budgetMax = budget === 'any' ? null : (Number(budget) as PriceBand);
  const start = startsAt ? new Date(startsAt) : null;

  // A few hundred places at most, so this runs per render rather than being memoised.
  const ideas = buildSuggestions({
    seed,
    now: new Date(now),
    places,
    hearts: hearts.data ?? new Set(),
    visits: visits.data ?? new Map(),
    friendHearts: friendHearts.data ?? new Map(),
    audienceIds,
    budgetMax,
    areas: [],
    tags: [],
    startsAt: start,
    interests: profile?.interests ?? [],
  })
    .suggestions.map((s) => places.find((p) => p.id === s.placeId))
    .filter((p): p is Place => !!p)
    .slice(0, 5);

  const hours = closes[0] && closes[0] !== 'none' ? Number(closes[0]) : null;
  const deadline =
    hours === null ? null : Math.min(now + hours * 3_600_000, start ? start.getTime() : Infinity);
  const clamped = hours !== null && start !== null && start.getTime() < now + hours * 3_600_000;
  const lastTime = more.at(-1)?.startsAt ?? startsAt;
  const nextDefault = lastTime
    ? new Date(Date.parse(lastTime) + 2 * 3_600_000).toISOString()
    : null;

  function readLine() {
    const p = parsePlan(line, places, now);
    if (!p.title && !p.place && !p.startsAt)
      return toast('Try something like “supper at Lau Pa Sat on Friday”');
    setParsed(p);
  }

  function applyParsed(p: ParsedPlan) {
    if (p.title) setTitle(p.title);
    if (p.startsAt) setStartsAt(p.startsAt);
    const pl = p.place ? places.find((x) => x.id === p.place!.id) : undefined;
    if (pl) setLocation(placeLocation(pl));
    if (p.spontaneous && kind !== 'decide') setKind('spontaneous');
    setParsed(null);
  }

  function addChoice(label: string, placeId: string | null) {
    const clean = label.trim().slice(0, 80);
    if (!clean || choices.length >= MAX_PLAN_CHOICES) return;
    if (choices.some((c) => c.label.toLowerCase() === clean.toLowerCase())) return;
    setChoices((c) => [...c, { label: clean, placeId }]);
    setChoiceText('');
  }

  async function create() {
    if (start && start.getTime() < now - 5 * 60_000) return toast('That time has already passed');
    if (kind === 'decide' && choices.length < 2) return toast('Add at least two options');
    setBusy(true);
    const finalTitle = title.trim() || defaultTitle(start);
    const firstStop: StopLocation =
      kind === 'decide' || !location
        ? { placeId: null, name: UNDECIDED, address: null, lat: null, lng: null }
        : location;
    try {
      const plan = await actions.create({
        title: finalTitle,
        kind,
        choices: kind === 'decide' ? choices : [],
        voteDeadline: deadline === null ? null : new Date(deadline).toISOString(),
        budgetMax,
        groupId: group?.id ?? null,
        inviteeIds: group ? [] : invitees,
        stops: [
          { startsAt, location: firstStop, note: note.trim() || null },
          ...(kind === 'decide' ? [] : more),
        ],
        guestListMode: mode[0] ?? 'creator',
      });
      router.replace({ pathname: '/plan/[id]', params: { id: plan.id } });
      const r = await sharePlan(finalTitle, plan.shareCode);
      if (r === 'copied') toast('Link copied. Paste it in your group chat.');
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  const friendList = friends.data?.friends ?? [];
  const nobody = !group && invitees.length === 0;
  const cta =
    kind === 'decide' ? 'Ask everyone' : kind === 'spontaneous' ? 'Send it' : 'Create & share';
  return (
    <Screen>
      <ScreenHeader title={source ? 'Plan it again' : 'New plan'} fallback="/plans" />
      <View style={styles.stack}>
        <Card variant="paper" contentStyle={styles.gap}>
          <ChipGroup
            options={KINDS}
            selected={[kind]}
            onChange={(v) => v[0] && setKind(v[0])}
            multiple={false}
            accessibilityLabel="Kind of plan"
          />
          <Text variant="caption" tone="secondary">
            {KIND_HINT[kind]}
          </Text>

          {!source ? (
            <View style={styles.gapSm}>
              <TextField
                label="Say it like a message (optional)"
                value={line}
                onChangeText={setLine}
                maxLength={140}
                placeholder="Anyone free for supper at Lau Pa Sat this Friday?"
                onSubmitEditing={readLine}
                returnKeyType="done"
              />
              {line.trim().length > 2 && !parsed ? (
                <PillButton
                  label="Fill in the plan"
                  size="sm"
                  variant="ghost"
                  iconLeft={Sparkles}
                  onPress={readLine}
                  style={styles.start}
                />
              ) : null}
              {parsed ? (
                <Card variant="ink" contentStyle={styles.gapSm}>
                  <Text variant="overline" tone="secondary">
                    Is this right?
                  </Text>
                  <Text variant="bodyStrong">{parsed.title || 'Untitled plan'}</Text>
                  <Text variant="caption" tone="secondary">
                    {[
                      parsed.place ? `At ${parsed.place.name}` : 'Place not set',
                      parsed.startsAt
                        ? `${formatDay(new Date(parsed.startsAt))}, ${formatTime(new Date(parsed.startsAt))}${parsed.timeGuessed ? ' (usual time, change it below)' : ''}`
                        : 'Time not set',
                      'Friends: pick below',
                    ].join(' · ')}
                  </Text>
                  <View style={styles.row}>
                    <PillButton
                      label="Use this"
                      size="sm"
                      variant="paper"
                      iconLeft={Check}
                      onPress={() => applyParsed(parsed)}
                    />
                    <PillButton
                      label="Not quite"
                      size="sm"
                      variant="ghost"
                      iconLeft={X}
                      onPress={() => setParsed(null)}
                    />
                  </View>
                </Card>
              ) : null}
            </View>
          ) : null}

          <TextField
            label="What are we doing?"
            value={title}
            onChangeText={setTitle}
            maxLength={60}
            placeholder={kind === 'decide' ? 'Saturday out' : defaultTitle(start)}
          />
          <WhenPicker value={startsAt} onChange={setStartsAt} now={now} label="When (optional)" />

          {kind === 'decide' ? (
            <View style={styles.gapSm}>
              <Text variant="overline" tone="secondary">
                {`Options · ${choices.length} of ${MAX_PLAN_CHOICES}`}
              </Text>
              {choices.map((c, i) => (
                <View key={`${c.label}-${i}`} style={styles.optionRow}>
                  <Text style={styles.flex}>{`${i + 1}. ${c.label}`}</Text>
                  <PillButton
                    label="Remove"
                    size="sm"
                    variant="ghost"
                    iconLeft={Trash2}
                    accessibilityLabel={`Remove ${c.label}`}
                    onPress={() => setChoices((x) => x.filter((_, j) => j !== i))}
                  />
                </View>
              ))}
              {choices.length < MAX_PLAN_CHOICES ? (
                <>
                  <TextField
                    label="Add an option"
                    value={choiceText}
                    onChangeText={setChoiceText}
                    maxLength={80}
                    placeholder="Bowling, a movie, Lau Pa Sat…"
                    onSubmitEditing={() => addChoice(choiceText, null)}
                    returnKeyType="done"
                  />
                  {choiceText.trim() ? (
                    <PillButton
                      label="Add option"
                      size="sm"
                      variant="ink"
                      iconLeft={Plus}
                      onPress={() => addChoice(choiceText, null)}
                      style={styles.start}
                    />
                  ) : null}
                  {ideas.length ? (
                    <>
                      <Text variant="caption" tone="secondary">
                        Or add a place your friends and you might like:
                      </Text>
                      <ChipGroup
                        options={ideas
                          .filter((p) => !choices.some((c) => c.placeId === p.id))
                          .map((p) => ({ value: p.id, label: p.name }))}
                        selected={[]}
                        onChange={(v) => {
                          const p = places.find((x) => x.id === v[0]);
                          if (p) addChoice(p.name, p.id);
                        }}
                        multiple={false}
                        wrap
                        accessibilityLabel="Suggested places to add as options"
                      />
                    </>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : (
            <>
              <LocationField value={location} onChange={setLocation} places={places} />
              {!location ? (
                <Text variant="caption" tone="secondary">
                  Not sure yet? Leave it empty: the plan says “place to be decided” and friends can
                  suggest one.
                </Text>
              ) : null}
              {!location && ideas.length ? (
                <>
                  <Text variant="overline" tone="secondary">
                    Suggested for you
                  </Text>
                  <ChipGroup
                    options={ideas.map((p) => ({ value: p.id, label: p.name }))}
                    selected={[]}
                    onChange={(v) => {
                      const p = places.find((x) => x.id === v[0]);
                      if (p) setLocation(placeLocation(p));
                    }}
                    multiple={false}
                    wrap
                    accessibilityLabel="Suggested places"
                  />
                </>
              ) : null}
            </>
          )}
        </Card>

        <Card variant="ink" contentStyle={styles.gap}>
          <Text variant="h3">Who can see it</Text>
          <Text variant="caption" tone="secondary">
            Only the friends or group you pick, and anyone you send the link to. Nothing is posted
            publicly, and nobody sees where you are.
          </Text>
          {groups.data?.length ? (
            <ChipGroup
              options={groups.data.map((g) => ({ value: g.id, label: g.name }))}
              selected={groupId}
              onChange={setGroupId}
              multiple={false}
              accessibilityLabel="Group"
            />
          ) : null}
          {!group ? (
            friendList.length ? (
              friendList.map((f) => (
                <Checkbox
                  key={f.id}
                  label={f.displayName}
                  checked={invitees.includes(f.id)}
                  onChange={(on) =>
                    setInvitees((x) => (on ? [...x, f.id] : x.filter((y) => y !== f.id)))
                  }
                />
              ))
            ) : (
              <Text variant="caption" tone="secondary">
                No friends on the app yet? No problem: share the link and anyone can answer.
              </Text>
            )
          ) : (
            <Text variant="caption" tone="secondary">
              {group.members.map((m) => m.displayName).join(', ')}
            </Text>
          )}
          {nobody && friendList.length ? (
            <Text variant="caption" tone="secondary">
              Nobody picked: only you see it until you share the link.
            </Text>
          ) : null}
        </Card>

        <PillButton
          label={details ? 'Fewer details' : 'More details: notes, stops, budget, deadline'}
          variant="ghost"
          size="sm"
          iconRight={ChevronDown}
          onPress={() => setDetails((x) => !x)}
          style={styles.start}
        />

        {details ? (
          <>
            <Card variant="paper" contentStyle={styles.gap}>
              <TextField
                label="Note (optional)"
                value={note}
                onChangeText={setNote}
                maxLength={200}
                placeholder="Meet at exit B, bring a jacket…"
              />
              <Text variant="overline" tone="secondary">
                Budget per person
              </Text>
              <WheelPicker
                options={BUDGETS}
                value={budget}
                onChange={setBudget}
                accessibilityLabel="Budget per person"
              />
              <Text variant="overline" tone="secondary">
                Who decides who else joins
              </Text>
              <ChipGroup
                options={GUEST_MODES}
                selected={mode}
                onChange={(v) => setMode(v.length ? (v as GuestListMode[]) : ['creator'])}
                multiple={false}
                accessibilityLabel="Who decides who else joins"
              />
              <Text variant="overline" tone="secondary">
                Deadline for suggestions
              </Text>
              <ChipGroup
                options={CLOSES}
                selected={closes}
                onChange={(v) => setCloses(v.length ? v : ['none'])}
                multiple={false}
                accessibilityLabel="Deadline for suggestions"
              />
              <Text variant="caption" tone="secondary">
                {hours === null
                  ? 'Friends can answer and suggest changes until you confirm.'
                  : clamped
                    ? 'The plan starts sooner, so the deadline is when it starts.'
                    : 'When it passes you decide: confirm, give more time, or archive.'}
              </Text>
            </Card>

            {kind !== 'decide'
              ? more.map((s, i) =>
                  editing === i ? (
                    <Card key={i} variant="paper">
                      <StopEditor
                        title={`Stop ${i + 2}`}
                        initial={s}
                        now={now}
                        places={places}
                        submitLabel="Save stop"
                        onSubmit={(d) => {
                          setMore((m) => m.map((x, j) => (j === i ? d : x)));
                          setEditing(null);
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    </Card>
                  ) : (
                    <Card key={i} variant="paper" contentStyle={styles.gapSm}>
                      <Text variant="overline" tone="accent">
                        {`Stop ${i + 2} · ${whenLabel(s.startsAt)}`}
                      </Text>
                      <Text variant="h3">{s.location.name}</Text>
                      {s.note ? <Text tone="secondary">{s.note}</Text> : null}
                      <View style={styles.row}>
                        <PillButton
                          label="Edit"
                          size="sm"
                          variant="ghost"
                          iconLeft={Pencil}
                          onPress={() => setEditing(i)}
                        />
                        <PillButton
                          label="Remove"
                          size="sm"
                          variant="ghost"
                          iconLeft={Trash2}
                          onPress={() => setMore((m) => m.filter((_, j) => j !== i))}
                        />
                      </View>
                    </Card>
                  ),
                )
              : null}
            {kind === 'decide' ? null : editing === 'new' ? (
              <Card variant="paper">
                <StopEditor
                  title={`Stop ${more.length + 2}`}
                  initial={null}
                  defaultStartsAt={nextDefault}
                  now={now}
                  places={places}
                  submitLabel="Add stop"
                  onSubmit={(d) => {
                    setMore((m) => [...m, d]);
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              </Card>
            ) : more.length + 1 < MAX_PLAN_STOPS && editing === null && location ? (
              <PillButton
                label="Add another stop"
                variant="ink"
                iconLeft={Plus}
                onPress={() => setEditing('new')}
                style={styles.start}
              />
            ) : null}
          </>
        ) : null}

        <PillButton
          label={cta}
          variant="signal"
          size="lg"
          iconLeft={kind === 'decide' ? Vote : kind === 'spontaneous' ? Zap : undefined}
          iconRight={kind === 'scheduled' ? Share2 : undefined}
          loading={busy}
          disabled={kind === 'decide' && choices.length < 2}
          onPress={create}
          fullWidth
        />
        <Text variant="caption" tone="secondary" align="center">
          Friends answer going, interested, maybe or can’t from the link and can suggest changes. No
          app needed.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  start: { alignSelf: 'flex-start' },
  flex: { flex: 1 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
