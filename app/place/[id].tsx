import {
  allDay,
  formatHours,
  hoursNow,
  openAt,
  isWeekend,
  kindLabel,
  NICHE_BY_KEY,
  PLACE_KIND_BY_KEY,
  priceBandLabel,
  TAG_LABELS,
  dayDate,
} from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  CalendarPlus,
  Card,
  Checkbox,
  EyeOff,
  CATEGORY_LABEL,
  ChipGroup,
  CircleCheck,
  ErrorState,
  EmptyState,
  Flag,
  FriendStack,
  HeartButton,
  LoadingCards,
  Navigation,
  Overline,
  PillButton,
  RepresentativeLabel,
  RotateCcw,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@/components';
import { AfterVisit } from '@/features/planpage/AfterVisit';
import { sgDay } from '@/features/plans/savedHangout';
import { errorMessage } from '@/components/QueryState';
import { SignInNeeded, useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { useAddToPlan } from '@/features/drafts/AddToPlanSheet';
import { FoundBy } from '@/features/finds/FoundBy';
import { RateIt, Reviews } from '@/features/places/Ratings';
import { ShareButton } from '@/features/social/ShareSheet';
import { PlacePhotoActions } from '@/features/places/PlacePhotoActions';
import { PlaceRail } from '@/features/places/PlaceRail';
import { PlanTogether } from '@/features/plans/PlanTogether';
import type { HiddenTarget, Place, ReportReason } from '@/lib/backend';
import { PlacePinMap } from '@/features/map/PlacePinMap';
import { StreetView } from '@/features/map/StreetView';
import { GooglePhoto } from '@/features/places/GooglePhoto';
import {
  friendsFor,
  useFriendHearts,
  useGoogleHours,
  useGooglePhoto,
  useMyHearts,
  useCollectionActions,
  useCollections,
  useHidden,
  useSetHidden,
  useMyVisits,
  usePlace,
  usePlacePhotos,
  usePlaces,
  useReportPlace,
  useToggleHeart,
  useToggleVisit,
} from '@/lib/queries';
import { openMap } from '@/features/map/openMap';
import { openSite } from '@/features/site/openSite';
import { GooglePictures } from '@/features/site/GooglePictures';
import { WebsiteButton } from '@/features/site/WebsiteButton';
import { placeLink } from '@/lib/share';
import { palette, space } from '@/theme';

export default function PlaceDetail() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const place = usePlace(id);

  return (
    <Screen>
      <ScreenHeader fallback="/ideas" />
      {place.isPending ? (
        <LoadingCards count={2} height={260} />
      ) : place.error ? (
        <ErrorState error={place.error} onRetry={() => void place.refetch()} />
      ) : !place.data ? (
        <EmptyState
          headline="This place {arrow} moved on"
          body="It may have closed or been hidden while we check it."
          actionLabel="Back to Ideas"
          onAction={() => router.replace('/ideas')}
        />
      ) : (
        <PlaceBody place={place.data} />
      )}
    </Screen>
  );
}

const monthOf = (ym: string) =>
  new Date(`${ym}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
/** Whose hours these are and how old, so nobody takes an old note for today's sign. */
const hoursSource = (p: Place) => {
  const from = p.hoursFrom;
  if (!from) return 'Hours change. Check before you go.';
  return from.source === 'own_site'
    ? `From the place’s own website, checked ${monthOf(from.on)}. Public holidays can be different.`
    : `© OpenStreetMap contributors, last updated ${monthOf(from.on)}. Public holidays can be different, so check before you go.`;
};

function PlaceBody({ place }: { place: Place }) {
  const toast = useToast();
  const hearts = useMyHearts();
  const visits = useMyVisits();
  const friendHearts = useFriendHearts();
  const toggleHeart = useToggleHeart();
  const toggleVisit = useToggleVisit();
  const { signedIn, guard } = useRequireSignIn();
  const plan = useAddToPlan();
  const friends = friendsFor(friendHearts.data, place.id);
  const visited = visits.data?.has(place.id) ?? false;
  const mutual = hearts.data?.has(place.id) ?? false;
  const hours = allDay(place.openingHours) ? [{ day: 'Every day', text: '24 hours' }] : formatHours(place.openingHours); // prettier-ignore
  const openNow = openAt(place.openingHours, new Date());
  const live = useGoogleHours(place.id, !place.openingHours && !place.closed?.sure && !place.name.startsWith('SAMPLE')); // prettier-ignore

  const photos = usePlacePhotos(place.id);
  const gallery = photos.data ?? [];
  const [shown, setShown] = useState(0);
  // One taken down leaves the last place in the row empty.
  const photo = gallery[Math.min(shown, gallery.length - 1)] ?? null;
  const heroUrl = photo?.url ?? place.photoUrl;
  const google = useGooglePhoto(place.id, !!place.openData && !photos.isPending && !heroUrl).data;
  const [street, setStreet] = useState(false);
  const kind = place.kind ? PLACE_KIND_BY_KEY.get(place.kind) : undefined;
  const niche = place.niche ? NICHE_BY_KEY.get(place.niche) : undefined;

  const stationLabel = place.nearestMrtCode
    ? `${place.nearestMrtCode} ${place.nearestMrtName ?? ''}`.trim()
    : null;

  return (
    <View style={styles.stack}>
      <Card
        variant={heroUrl ? 'photo' : 'ink'}
        source={heroUrl}
        minHeight={heroUrl ? 300 : undefined}
        rimLight={heroUrl ? 'left' : false}
      >
        {heroUrl && (photo ? photo.representative : place.photoRepresentative) ? (
          <RepresentativeLabel />
        ) : null}
        <View style={styles.heroBottom}>
          <Overline
            tone="white"
            parts={[
              kind?.label ?? CATEGORY_LABEL[place.category],
              place.area,
              stationLabel && place.walkMinutes != null
                ? `${stationLabel} ${place.walkMinutes} min walk`
                : stationLabel,
            ]}
          />
          <View style={styles.titleRow}>
            <Text variant="h1" tone="white" style={styles.flex} accessibilityRole="header">
              {place.name}
            </Text>
            <HeartButton
              hearted={hearts.data?.has(place.id) ?? false}
              onToggle={(on) => {
                if (!signedIn) {
                  guard('heart places', () => undefined)();
                  throw new SignInNeeded();
                }
                return toggleHeart(place.id, on);
              }}
              onError={(e) => {
                if (!(e instanceof SignInNeeded)) toast(errorMessage(e));
              }}
              subject={place.name}
              appearance="overlay"
              size={26}
            />
          </View>
        </View>
      </Card>

      {google ? <GooglePhoto photo={google} name={place.name} /> : null}
      {!heroUrl && !google && !photos.isPending ? (
        <StreetView place={place} onShown={setStreet} />
      ) : null}

      {gallery.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbs}
        >
          {gallery.map((g, i) => (
            <Pressable
              key={g.id}
              onPress={() => setShown(i)}
              accessibilityRole="button"
              accessibilityLabel={`Photo ${i + 1} of ${gallery.length}`}
              accessibilityState={{ selected: i === shown }}
              style={[styles.thumb, i === shown ? styles.thumbOn : null]}
            >
              <Image
                source={g.thumbUrl ?? g.url}
                style={styles.thumbImg}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {place.closed ? (
        <Gone closed={place.closed} />
      ) : place.closesOn ? (
        <Card variant="paper">
          <Text>{`The building it is in shuts on ${dayDate(Date.parse(place.closesOn))}, so go before then.`}</Text>
        </Card>
      ) : null}
      <PlacePhotoActions
        placeId={place.id}
        name={place.name}
        photo={photo}
        empty={
          !photos.isPending &&
          (!heroUrl || (photo ? photo.representative : place.photoRepresentative))
        }
      />

      <Card variant="paper" contentStyle={styles.gap}>
        <View style={styles.metaRow}>
          <Text variant="data">
            {place.priceKnown === false ? 'Price not known' : priceBandLabel(place.priceBand)}
          </Text>
          {niche ? <Text tone="secondary">{niche.label}</Text> : null}
          {hoursNow(place.openingHours, new Date()) ? (
            <Text variant="bodyStrong" tone={openNow ? 'primary' : 'secondary'}>
              {hoursNow(place.openingHours, new Date())}
            </Text>
          ) : null}
          {place.indoor ? <Text tone="secondary">Indoors</Text> : null}
        </View>
        {place.tags.length ? (
          <Text variant="caption" tone="secondary">
            {place.tags.map((t) => TAG_LABELS[t]).join(' · ')}
          </Text>
        ) : null}
        <Text>{place.description}</Text>
        {place.openData ? (
          <Text variant="caption" tone="secondary">
            Nobody at Hangoutz has checked this one yet, so look it up before you go. © Overture
            Maps Foundation.
          </Text>
        ) : null}
        <FoundBy kind="place" id={place.id} />
        <Text variant="caption" tone="secondary">
          {place.address}
        </Text>
        {place.pinDoubted ? (
          <Text variant="caption" tone="secondary">
            We could not confirm this exact spot with OneMap, so check the address before you go.
          </Text>
        ) : null}
        <View style={styles.start}>
          <WebsiteButton place={place} />
        </View>
        {friends.length ? (
          <FriendStack friends={friends.slice(0, 3)} total={friends.length} />
        ) : signedIn ? (
          <Text variant="caption" tone="secondary">
            None of your friends have hearted this yet.
          </Text>
        ) : null}
      </Card>

      {mutual && friends.length ? (
        <Card variant="ink" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Mutual heart
          </Text>
          <Text tone="secondary">
            {`You and ${friends.map((f) => f.displayName).join(', ')} all want to go. Make it happen: suggest a plan yourself, or decide together, including who else joins.`}
          </Text>
          <PlanTogether placeId={place.id} friendIds={friends.map((f) => f.id)} />
        </Card>
      ) : null}

      <View style={styles.actions}>
        <PillButton
          label={visited ? 'You’ve been here' : 'I’ve been here'}
          variant={visited ? 'ink' : 'ghost'}
          iconLeft={CircleCheck}
          onPress={guard('mark places as visited', () =>
            toggleVisit(place.id, !visited).catch((e: unknown) => toast(errorMessage(e))),
          )}
        />
        <PillButton
          label="Add to plan"
          variant="signal"
          iconLeft={CalendarPlus}
          onPress={() => plan.add({ kind: 'place', id: place.id }, place.name)}
        />
        <PillButton
          label="Ask friends"
          variant="ghost"
          onPress={guard('make plans with friends', () =>
            router.push({ pathname: '/plan/new', params: { placeId: place.id } }),
          )}
        />
        <ShareButton
          title={place.name}
          text={`Want to go to ${place.name}?`}
          url={placeLink(place.id)}
        />
      </View>
      <View style={styles.google}>
        <PillButton
          label="Google Maps"
          variant="ink"
          size="sm"
          iconLeft={Navigation}
          onPress={() => openMap(place)}
        />
        <GooglePictures name={place.name} where={place.area} />
      </View>

      {visited && signedIn ? (
        <Card variant="paper" contentStyle={styles.gap}>
          <RateIt name={place.name} place={{ placeId: place.id }} />
          <AfterVisit
            name={place.name}
            place={{ placeId: place.id }}
            weekend={isWeekend(sgDay(visits.data?.get(place.id) ?? new Date().toISOString()))}
          />
        </Card>
      ) : null}

      {plan.sheet}
      {signedIn ? <Reviews placeId={place.id} /> : null}

      <Card variant="paper" contentStyle={styles.gap}>
        {/* Google's content may not sit beside another map. */}
        {google || street || live.data ? null : <PlacePinMap place={place} />}
        <Text variant="caption" tone="secondary">
          {stationLabel
            ? `${stationLabel} MRT${place.walkMinutes != null ? ` · about ${place.walkMinutes} min walk` : ''}`
            : place.address}
        </Text>
      </Card>

      {hours.length ? (
        <Card variant="ink" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Opening hours
          </Text>
          {hours.map((h) => (
            <View key={h.day} style={styles.hoursRow}>
              <Text tone="secondary">{h.day}</Text>
              <Text>{h.text}</Text>
            </View>
          ))}
          <Text variant="caption" tone="secondary">
            {hoursSource(place)}
          </Text>
        </Card>
      ) : live.data ? (
        <Card variant="ink" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Opening hours
          </Text>
          {live.data.openNow === null ? null : (
            <Text variant="bodyStrong">{live.data.openNow ? 'Open now' : 'Closed now'}</Text>
          )}
          {live.data.lines.map((l) => (
            <Text key={l}>{l}</Text>
          ))}
          <Text variant="caption" tone="secondary">
            From Google Maps, this week. Check before you go.
          </Text>
        </Card>
      ) : live.isFetching ? null : (
        <Text variant="caption" tone="secondary">
          Hours not known. Nobody has told us when this place opens, so check before you go.
        </Text>
      )}

      {signedIn ? <NotForMeCard place={place} /> : null}

      {signedIn ? <AddToCollection placeId={place.id} /> : null}

      <MoreLikeThis place={place} />

      {(photo?.credit ?? place.photoCredit) ? (
        (photo?.sourceUrl ?? place.photoSourceUrl) ? (
          <Text
            variant="caption"
            tone="secondary"
            accessibilityRole="link"
            accessibilityHint="Opens the photo's source page, with its author and licence"
            onPress={() => {
              const url = photo?.sourceUrl ?? place.photoSourceUrl;
              if (url) openSite(url, 'Photo source');
            }}
            style={styles.creditLink}
          >
            Photo: {photo?.credit ?? place.photoCredit}
          </Text>
        ) : (
          <Text variant="caption" tone="secondary">
            Photo: {photo?.credit ?? place.photoCredit}
          </Text>
        )
      ) : null}

      {signedIn ? <ReportCard placeId={place.id} /> : null}
    </View>
  );
}

/** "Not for me": this place, or every place of its kind. Private, with a way back. */
function NotForMeCard({ place }: { place: Place }) {
  const hidden = useHidden();
  const setHidden = useSetHidden();
  const toast = useToast();
  const kind = kindLabel(place.kind);
  const change = (target: HiddenTarget, name: string, on: boolean) =>
    void setHidden(target, name, on).catch((e: unknown) => toast(errorMessage(e)));
  const it = { type: 'place', id: place.id } as const;
  const all = { type: 'kind', id: place.kind ?? '' } as const;
  const gone = hidden.set.has(`place:${place.id}`);
  const kindGone = !!place.kind && hidden.set.has(`kind:${place.kind}`);
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="caption" tone="secondary">
        {gone || kindGone
          ? 'You said this is not for you, so we never suggest it. Only you know.'
          : 'Not your thing? We will never suggest it again. Only you will know.'}
      </Text>
      <View style={styles.actions}>
        <PillButton
          label={gone ? 'Show it again' : 'Not for me'}
          size="sm"
          variant="ghost"
          iconLeft={gone ? RotateCcw : EyeOff}
          onPress={() => change(it, place.name, !gone)}
        />
        {kind && (gone || kindGone) ? (
          <PillButton
            label={kindGone ? `Show this kind again: ${kind}` : `Hide this whole kind: ${kind}`}
            size="sm"
            variant="ghost"
            onPress={() => change(all, kind, !kindGone)}
          />
        ) : null}
      </View>
    </Card>
  );
}

/** Your collections (and ones you can edit), each a tick box for this place. */
function AddToCollection({ placeId }: { placeId: string }) {
  const collections = useCollections();
  const actions = useCollectionActions();
  const toast = useToast();
  const editable = (collections.data ?? []).filter((c) => c.role !== 'view');
  if (collections.data === null) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Add to collection
      </Text>
      {editable.length === 0 ? (
        <Text tone="secondary">You have no collections yet.</Text>
      ) : (
        editable.map((c) => (
          <Checkbox
            key={c.id}
            label={c.owner ? `${c.name} (${c.owner.displayName})` : c.name}
            checked={c.placeIds.includes(placeId)}
            onChange={(on) =>
              void actions.setPlace(c.id, placeId, on).catch((e: unknown) => toast(errorMessage(e)))
            }
          />
        ))
      )}
      <PillButton
        label="New collection"
        size="sm"
        variant="ghost"
        onPress={() => router.push('/saved')}
        style={styles.start}
      />
    </Card>
  );
}

/** Other places of the same kind, photos first: the next idea after this one. */
function MoreLikeThis({ place }: { place: Place }) {
  const places = usePlaces();
  const hidden = useHidden().set;
  const similar = useMemo(
    () =>
      place.kind
        ? (places.data ?? [])
            .filter(
              (p) =>
                (place.niche ? p.niche === place.niche : p.kind === place.kind) &&
                p.id !== place.id &&
                !hidden.has(`place:${p.id}`),
            )
            .sort((a, b) => Number(!a.photoUrl) - Number(!b.photoUrl))
            .slice(0, 10)
        : [],
    [places.data, place.kind, place.niche, place.id, hidden],
  );
  if (similar.length < 2 || !place.kind || hidden.has(`kind:${place.kind}`)) return null;
  const label = PLACE_KIND_BY_KEY.get(place.kind)?.label ?? 'places';
  return <PlaceRail title="More like this" caption={label} places={similar} />;
}

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'closed', label: 'It has closed' },
  { value: 'moved', label: 'It has moved' },
  { value: 'wrong_info', label: 'Wrong info' },
  { value: 'inappropriate', label: 'Inappropriate' },
  { value: 'other', label: 'Other' },
];

/** What a place that may be gone says about itself, first thing on its page. */
const GONE = {
  own_list: 'Its own website lists its outlets, and this address is not one of them.',
  own_site: 'Its own website says it has closed.',
  building: 'The building it is in has shut, or its shops were asked to move out.',
  reports: 'More than one person here told us so.',
  checked: 'We checked.',
} as const;
function Gone({ closed }: { closed: NonNullable<Place['closed']> }) {
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {closed.sure ? 'This place has closed' : 'This place may have closed or moved'}
      </Text>
      <Text>{`${GONE[closed.why]}${closed.sure ? '' : ' Check before you go.'}`}</Text>
    </Card>
  );
}

function ReportCard({ placeId }: { placeId: string }) {
  const toast = useToast();
  const report = useReportPlace();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason[]>([]);
  const [note, setNote] = useState('');

  if (!open) {
    return (
      <PillButton
        label="Report an issue"
        variant="ghost"
        iconLeft={Flag}
        onPress={() => setOpen(true)}
        style={styles.report}
      />
    );
  }
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3">What is wrong?</Text>
      <ChipGroup options={REASONS} selected={reason} onChange={setReason} multiple={false} />
      <TextField
        label="Anything else? (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
      />
      <View style={styles.actions}>
        <PillButton label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
        <PillButton
          label="Send report"
          variant="signal"
          disabled={!reason[0]}
          loading={report.isPending}
          onPress={() => {
            if (!reason[0]) return;
            report.mutate(
              { placeId, reason: reason[0], note: note.trim() || undefined },
              {
                onSuccess: () => {
                  toast('Thanks. We will check it.');
                  setOpen(false);
                  setReason([]);
                  setNote('');
                },
                onError: (e) => toast(errorMessage(e)),
              },
            );
          }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  google: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  thumbs: { gap: space.xs },
  thumb: {
    width: 88,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbOn: { borderColor: palette.signal },
  thumbImg: { width: '100%', height: '100%' },
  start: { alignSelf: 'flex-start' },
  stack: { gap: space.sm },
  creditLink: { textDecorationLine: 'underline' },
  heroBottom: { flex: 1, justifyContent: 'flex-end', gap: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  flex: { flex: 1 },
  gap: { gap: space.sm },
  metaRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.lineDark,
    paddingVertical: space.xxs,
  },
  report: { alignSelf: 'flex-start' },
});
