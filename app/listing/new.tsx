import {
  CATEGORIES,
  listingSubmissionSchema,
  SUBMITTABLE_TYPES,
  TYPE_LABELS,
  type PriceType,
  type SubmittableType,
} from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Autocomplete,
  Camera,
  Card,
  Checkbox,
  ChipGroup,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { PhotoRules } from '@/features/listings/EventPhoto';
import { planningAreaAt } from '@/features/map/areas';
import { AddPlaceForm } from '@/features/places/AddPlaceCard';
import { useAddPhoto, type ReadyPhoto } from '@/features/places/useAddPhoto';
import { LocationField } from '@/features/plans/LocationField';
import { WhenPicker } from '@/features/plans/WhenPicker';
import { backend, type StopLocation, type Submission } from '@/lib/backend';
import {
  useMyOrganisations,
  useMySubmissions,
  useOrganisationDirectory,
  useSubmissionActions,
} from '@/lib/queries';
import { radius, space } from '@/theme';

type Posting = SubmittableType | 'place';
/** A place is not a listing: it has no date, and it is live at once (ADR-119). */
const POSTING: { value: Posting; label: string }[] = [
  { value: 'place', label: 'Place' },
  ...SUBMITTABLE_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t].one })),
];
const CATS = CATEGORIES.filter((c) => c.key !== 'study_spaces').map((c) => ({
  value: c.key,
  label: c.label,
}));
const PRICES: { value: PriceType; label: string }[] = [
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
  { value: 'donation', label: 'Donation' },
  { value: 'varies', label: 'Varies' },
];
const AGES = [
  { value: 'any', label: 'All ages' },
  { value: '13', label: '13+' },
  { value: '16', label: '16+' },
  { value: '18', label: '18+' },
];
const MODES = [
  { value: 'place', label: 'In person' },
  { value: 'online', label: 'Online' },
];

const STATUS_TEXT: Record<string, string> = {
  pending: 'Waiting for review',
  published: 'Published',
  rejected: 'Not published',
  cancelled: 'Cancelled',
  archived: 'Archived',
};

/**
 * Add a listing (spec 8.1, 8.2): anyone signed in can send in a workshop, event or other
 * opportunity they know about. It waits for review and only its submitter sees it until a
 * moderator publishes it. Who sent it in is never shown.
 */
export default function NewListing() {
  const toast = useToast();
  const { submit } = useSubmissionActions();
  const [now] = useState(() => Date.now());
  const { org: orgParam, what } = useLocalSearchParams<{ org?: string; what?: string }>();
  const [type, setType] = useState<SubmittableType>('workshop');
  const [aPlace, setAPlace] = useState(what === 'place' && !orgParam);
  const [audience, setAudience] = useState<'friends' | 'public'>('public');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const myOrgs = useMyOrganisations();
  const directory = useOrganisationDirectory();
  // Any published organisation (and your own) can be posted for, with its passkey.
  const postable = [
    ...(myOrgs.data ?? []).filter((o) => o.status !== 'rejected'),
    ...(directory.data ?? []).filter(
      (o) => !o.isSample && !(myOrgs.data ?? []).some((m) => m.id === o.id),
    ),
  ];
  const [postAs, setPostAs] = useState<'me' | 'org'>(orgParam ? 'org' : 'me');
  const [orgId, setOrgId] = useState<string | null>(orgParam ?? null);
  const [passkey, setPasskey] = useState('');
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const postingOrg = postAs === 'org' ? (postable.find((o) => o.id === orgId) ?? null) : null;
  const [organiserText, setOrganiser] = useState('');
  // Posting for an organisation uses its name; otherwise whatever was typed.
  const organiser = postingOrg ? postingOrg.name : organiserText;
  const [mode, setMode] = useState<'place' | 'online'>('place');
  const [location, setLocation] = useState<StopLocation | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [price, setPrice] = useState<PriceType>('free');
  const [amount, setAmount] = useState('');
  const [age, setAge] = useState('any');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [photo, setPhoto] = useState<ReadyPhoto | null>(null);
  const picker = useAddPhoto();
  const { profile } = useAuth();
  const [honest, setHonest] = useState(false);
  /** Errors show after the first try, then update live as fields are fixed. */
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const online = mode === 'online';
  const area =
    !online && location?.lat != null && location.lng != null
      ? (planningAreaAt(location.lat, location.lng)?.name ?? null)
      : null;

  const input = {
    type,
    title,
    category: category ?? '',
    description,
    organiserName: organiser,
    isOnline: online,
    locationName: online ? null : (location?.name ?? null),
    address: online ? null : (location?.address ?? null),
    area,
    lat: online ? null : (location?.lat ?? null),
    lng: online ? null : (location?.lng ?? null),
    startsAt,
    endsAt: null,
    registrationDeadline: deadline,
    priceType: price,
    priceMin: price === 'paid' && amount.trim() ? Number(amount) : null,
    registrationUrl,
    sourceUrl,
    minimumAge: age === 'any' ? null : Number(age),
    organisationId: postingOrg?.id ?? null,
    // Organisation listings are always public.
    audience: postingOrg ? 'public' : audience,
  } as const;
  const parsed = listingSubmissionSchema.safeParse(input);
  const problems: Record<string, string> = {};
  for (const i of parsed.error?.issues ?? []) problems[String(i.path[0])] ??= i.message;
  if (price === 'paid' && amount.trim() && !Number.isFinite(Number(amount)))
    problems.priceMin = 'Numbers only, e.g. 15';
  if (!honest) problems.honest = 'Please confirm';
  if (postAs === 'org' && !postingOrg) problems.org = 'Pick the organisation';
  if (postingOrg && passkey.trim().length < 8) problems.passkey = 'Enter its passkey';
  const errors = tried ? problems : {};

  async function send() {
    setTried(true);
    if (!parsed.success || Object.keys(problems).length > 0) {
      toast('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      if (postingOrg) {
        const ok = await backend.organisations.unlockPosting(postingOrg.id, passkey.trim());
        if (!ok) {
          setPasskeyError('That passkey is not right. Ask the organisation for it.');
          toast('That passkey is not right');
          setBusy(false);
          return;
        }
      }
      const { id } = await submit(parsed.data);
      // The event is in either way: a photo that fails can be added from its own page.
      if (photo)
        await backend.listings
          .addPhoto(id, photo)
          .catch(() =>
            toast('Your event is in, but the photo did not upload. Add it on its page.'),
          );
      toast(
        input.audience === 'friends'
          ? 'Live now. Only your friends can see it.'
          : 'Sent for review. We’ll publish it once it’s checked.',
      );
      router.replace({ pathname: '/listing/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  /** Same thing, new date: everything but the dates, the passkey and the promise. */
  async function again(id: string) {
    try {
      const l = await backend.listings.get(id);
      if (!l) return toast('That listing is not there any more');
      if ((SUBMITTABLE_TYPES as readonly string[]).includes(l.type))
        setType(l.type as SubmittableType);
      setAudience(l.friendsOnly ? 'friends' : 'public');
      setTitle(l.title);
      setCategory(l.categoryKey);
      setDescription(l.description);
      setPostAs(l.organisationId ? 'org' : 'me');
      setOrgId(l.organisationId);
      setOrganiser(l.organisationId ? '' : l.organiserName);
      setMode(l.isOnline ? 'online' : 'place');
      setLocation(
        l.locationName
          ? { placeId: null, name: l.locationName, address: l.address, lat: l.lat, lng: l.lng }
          : null,
      );
      setStartsAt(null);
      setDeadline(null);
      setPrice(l.priceType ?? 'free');
      setAmount(l.priceMin ? String(l.priceMin) : '');
      setAge(AGES.some((a) => a.value === String(l.minimumAge)) ? String(l.minimumAge) : 'any');
      setRegistrationUrl(l.registrationUrl ?? '');
      setSourceUrl(l.sourceUrl ?? '');
      setHonest(false);
      setTried(false);
      toast('Filled in. Pick the new date.');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  const err = (k: string) => errors[k] ?? null;
  const photoCard = (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Add a photo
      </Text>
      {photo ? (
        <Image
          source={photo.full}
          style={styles.photo}
          contentFit="cover"
          accessibilityLabel="The photo you picked"
        />
      ) : null}
      <View style={styles.photoRow}>
        <PillButton
          label={picker.stage ?? (photo ? 'Change it' : 'Choose a photo')}
          size="sm"
          variant={photo ? 'ghost' : 'ink'}
          iconLeft={Camera}
          disabled={!!picker.stage || busy}
          onPress={() => void picker.pick().then((p) => p && setPhoto(p))}
        />
        {photo ? (
          <PillButton
            label="Remove it"
            size="sm"
            variant="ghost"
            iconLeft={Trash2}
            onPress={() => setPhoto(null)}
          />
        ) : null}
      </View>
      <PhotoRules username={profile?.username} />
    </Card>
  );
  return (
    <Screen>
      <ScreenHeader title="Post" fallback="/ideas" />
      <View style={styles.stack}>
        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            What are you posting?
          </Text>
          <ChipGroup
            options={POSTING}
            selected={[aPlace ? 'place' : type]}
            multiple={false}
            wrap
            onChange={(v) => {
              if (!v[0]) return;
              setAPlace(v[0] === 'place');
              if (v[0] !== 'place') setType(v[0]);
            }}
            accessibilityLabel="What are you posting?"
          />
          <Text variant="caption" tone="secondary">
            {aPlace
              ? 'Anywhere in Singapore people can go. It is live for everyone straight away. Your name is not on it, unless you add a photo.'
              : 'Share it with your friends straight away, or with everyone once our team has checked it.'}
          </Text>
        </Card>

        {aPlace ? (
          <>
            {photoCard}
            <Card variant="paper">
              <AddPlaceForm
                photo={photo}
                onAdded={(id) => router.replace({ pathname: '/place/[id]', params: { id } })}
              />
            </Card>
          </>
        ) : (
          <>
            <PostAgain onPick={(id) => void again(id)} />

            {postingOrg ? null : (
              <Card variant="paper" contentStyle={styles.gap}>
                <Text variant="h3" accessibilityRole="header">
                  Who can see it?
                </Text>
                <ChipGroup
                  options={[
                    { value: 'friends', label: 'Friends only' },
                    { value: 'public', label: 'Everyone' },
                  ]}
                  selected={[audience]}
                  multiple={false}
                  onChange={(v) => v[0] && setAudience(v[0] as 'friends' | 'public')}
                  accessibilityLabel="Who can see it"
                />
                <Text variant="caption" tone="secondary">
                  {audience === 'friends'
                    ? 'Live straight away. Only you and your friends see it, with your name on it.'
                    : 'Our team checks it first, then anyone can find it. Your name is not on it, unless you add a photo.'}
                </Text>
              </Card>
            )}

            {photoCard}

            <Card variant="paper" contentStyle={styles.gap}>
              <Text variant="h3" accessibilityRole="header">
                About it
              </Text>
              <TextField
                label="Title"
                value={title}
                onChangeText={setTitle}
                maxLength={140}
                placeholder="e.g. Screen printing for beginners"
                error={err('title')}
              />
              <View style={styles.gapSm}>
                <Text variant="caption" tone="secondary">
                  Category
                </Text>
                <ChipGroup
                  options={CATS}
                  selected={category ? [category] : []}
                  multiple={false}
                  onChange={(v) => setCategory(v[0] ?? null)}
                  accessibilityLabel="Category"
                />
                {err('category') ? (
                  <Text variant="caption" tone="accent">
                    {err('category')}
                  </Text>
                ) : null}
              </View>
              <TextField
                label="Description"
                value={description}
                onChangeText={setDescription}
                maxLength={2000}
                multiline
                numberOfLines={5}
                hint="In your own words: please don't paste someone else's text or poster."
                error={err('description')}
              />
              <View style={styles.gapSm}>
                <Text variant="caption" tone="secondary">
                  Post as
                </Text>
                <ChipGroup
                  options={[
                    { value: 'me', label: 'Just me' },
                    { value: 'org', label: 'An organisation' },
                  ]}
                  selected={[postAs]}
                  multiple={false}
                  onChange={(v) => v[0] && setPostAs(v[0] as 'me' | 'org')}
                  accessibilityLabel="Post as"
                />
              </View>
              {postAs === 'org' ? (
                <View style={styles.gapSm}>
                  <Autocomplete
                    label="Organisation"
                    placeholder="Type its name"
                    options={postable.map((o) => ({ value: o.id, label: o.name }))}
                    selected={postingOrg ? [{ value: postingOrg.id, label: postingOrg.name }] : []}
                    onChange={(next) => {
                      setOrgId(next[0]?.value ?? null);
                      setPasskeyError(null);
                    }}
                  />
                  {err('org') ? (
                    <Text variant="caption" tone="accent">
                      {err('org')}
                    </Text>
                  ) : null}
                  <TextField
                    label="Organisation passkey"
                    value={passkey}
                    onChangeText={(t) => {
                      setPasskey(t);
                      setPasskeyError(null);
                    }}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={64}
                    hint="Organisations get a passkey from the Hangoutz team. Ask yours for it."
                    error={passkeyError ?? err('passkey')}
                  />
                  {postingOrg ? (
                    <Text variant="caption" tone="secondary">
                      {postingOrg.verified
                        ? `Shown as from ${postingOrg.name}, a verified organiser, once our team has checked it.`
                        : `Shown as from ${postingOrg.name} once our team has checked it.`}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <TextField
                  label="Who runs it?"
                  value={organiserText}
                  onChangeText={setOrganiser}
                  maxLength={120}
                  placeholder="Organisation, club or person"
                  error={err('organiserName')}
                />
              )}
            </Card>

            <Card variant="paper" contentStyle={styles.gap}>
              <Text variant="h3" accessibilityRole="header">
                When and where
              </Text>
              <WhenPicker value={startsAt} onChange={setStartsAt} now={now} label="Starts" />
              {err('startsAt') ? (
                <Text variant="caption" tone="accent">
                  {err('startsAt')}
                </Text>
              ) : null}
              <WhenPicker
                value={deadline}
                onChange={setDeadline}
                now={now}
                label="Registration closes (optional)"
              />
              <ChipGroup
                options={MODES}
                selected={[mode]}
                multiple={false}
                onChange={(v) => v[0] && setMode(v[0] as 'place' | 'online')}
                accessibilityLabel="In person or online"
              />
              {online ? null : (
                <>
                  <LocationField value={location} onChange={setLocation} label="Where" />
                  {area ? (
                    <Text variant="caption" tone="secondary">
                      {`On the map in ${area}`}
                    </Text>
                  ) : null}
                  {err('locationName') ? (
                    <Text variant="caption" tone="accent">
                      {err('locationName')}
                    </Text>
                  ) : null}
                </>
              )}
            </Card>

            <Card variant="paper" contentStyle={styles.gap}>
              <Text variant="h3" accessibilityRole="header">
                Cost and who can join
              </Text>
              <ChipGroup
                options={PRICES}
                selected={[price]}
                multiple={false}
                onChange={(v) => v[0] && setPrice(v[0])}
                accessibilityLabel="Price"
              />
              {price === 'paid' ? (
                <TextField
                  label="Price (S$)"
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="15"
                  error={err('priceMin')}
                />
              ) : null}
              <ChipGroup
                options={AGES}
                selected={[age]}
                multiple={false}
                onChange={(v) => v[0] && setAge(v[0])}
                accessibilityLabel="Minimum age"
              />
            </Card>

            <Card variant="paper" contentStyle={styles.gap}>
              <Text variant="h3" accessibilityRole="header">
                Links
              </Text>
              <TextField
                label="Registration link"
                value={registrationUrl}
                onChangeText={setRegistrationUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://"
                hint="The organiser's own form or page."
                error={err('registrationUrl')}
              />
              <TextField
                label="Where did you see it?"
                value={sourceUrl}
                onChangeText={setSourceUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://"
                hint="A post or page our reviewers can check. Not shown publicly."
                error={err('sourceUrl')}
              />
              <Checkbox
                label="This is a real opportunity and the details are right, as far as I know"
                checked={honest}
                onChange={setHonest}
              />
              {err('honest') ? (
                <Text variant="caption" tone="accent">
                  {err('honest')}
                </Text>
              ) : null}
              <PillButton label="Send for review" onPress={send} loading={busy} />
            </Card>

            <MySubmissions />
          </>
        )}
      </View>
    </Screen>
  );
}

/** The last few you posted, one of each title. */
function PostAgain({ onPick }: { onPick: (id: string) => void }) {
  const subs = useMySubmissions().data ?? [];
  const list = subs
    .filter((s, i) => s.status !== 'rejected' && subs.findIndex((x) => x.title === s.title) === i)
    .slice(0, 5);
  if (!list.length) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Running one again?
      </Text>
      <Text variant="caption" tone="secondary">
        Pick it and only the date is left to fill in.
      </Text>
      <View style={styles.row}>
        {list.map((s) => (
          <PillButton
            key={s.id}
            label={s.title.length > 32 ? `${s.title.slice(0, 31)}…` : s.title}
            accessibilityLabel={`Fill in from ${s.title}`}
            size="sm"
            variant="ghost"
            onPress={() => onPick(s.id)}
          />
        ))}
      </View>
    </Card>
  );
}

function MySubmissions() {
  const toast = useToast();
  const subs = useMySubmissions();
  const { withdraw } = useSubmissionActions();
  const list = subs.data ?? [];
  if (list.length === 0) return null;
  async function remove(s: Submission) {
    try {
      await withdraw(s.id);
      toast('Withdrawn');
    } catch (e) {
      toast(errorMessage(e));
    }
  }
  return (
    <View style={styles.gapSm}>
      <Text variant="h3" accessibilityRole="header">
        You sent in
      </Text>
      {list.map((s) => (
        <Card
          key={s.id}
          variant="paper"
          contentStyle={styles.gapSm}
          onPress={
            s.status === 'rejected'
              ? undefined
              : () => router.push({ pathname: '/listing/[id]', params: { id: s.id } })
          }
          accessibilityLabel={`${s.title}, ${STATUS_TEXT[s.status] ?? s.status}`}
        >
          <Text variant="overline" tone="secondary">
            {`${TYPE_LABELS[s.type].one} · ${STATUS_TEXT[s.status] ?? s.status}`}
          </Text>
          <Text variant="bodyStrong">{s.title}</Text>
          {s.rejectionReason ? (
            <Text variant="caption" tone="secondary">
              {`Reviewer's note: ${s.rejectionReason}`}
            </Text>
          ) : null}
        </Card>
      ))}
      {list.some((s) => s.status === 'pending') ? (
        <View style={styles.row}>
          {list
            .filter((s) => s.status === 'pending')
            .map((s) => (
              <PillButton
                key={s.id}
                label={`Withdraw “${s.title.length > 24 ? `${s.title.slice(0, 23)}…` : s.title}”`}
                size="sm"
                variant="ghost"
                iconLeft={Trash2}
                onPress={() => void remove(s)}
              />
            ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  photo: { width: '100%', height: 200, borderRadius: radius.sm },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
