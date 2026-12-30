import {
  clockTime,
  dayDate,
  eligibilityLabel,
  LISTING_REPORT_LABELS,
  LISTING_REPORT_REASONS,
  nextStates,
  type ListingReportReason,
  PARTICIPATION_LABELS,
  priceLabel,
  RELATION_PHRASE,
  sourceLabel,
  TYPE_LABELS,
  whenLabel,
} from '@kaki/shared';
import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BadgeCheck,
  BottomSheet,
  Bookmark,
  Checkbox,
  CalendarButton,
  CalendarPlus,
  Building2,
  Card,
  ChevronRight,
  ChipGroup,
  DeadlineBadge,
  HeartButton,
  EmptyState,
  ErrorState,
  ExternalLink,
  EyeOff,
  Flag,
  RotateCcw,
  FriendStack,
  IconBadge,
  LoadingCards,
  MapCard,
  MapPin,
  Overline,
  PillButton,
  PressableScale,
  RegistrationStatus,
  RepresentativeLabel,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  TYPE_ICON,
  useToast,
  Users,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { FoundBy } from '@/features/finds/FoundBy';
import { useRequireSignIn, visitorHeart } from '@/features/auth/useRequireSignIn';
import { openMap } from '@/features/map/openMap';
import { useAddToPlan } from '@/features/drafts/AddToPlanSheet';
import { EventPhoto } from '@/features/listings/EventPhoto';
import { useListingHeart } from '@/features/listings/useListingHeart';
import { ShareButton } from '@/features/social/ShareSheet';
import { ProjectSection } from '@/features/projects/ProjectSection';
import { remindersSupported } from '@/features/reminders/device';
import {
  backend,
  MAX_TRACKER_NOTE_LENGTH,
  type ChosenState,
  type Listing,
  type ListingActivity,
} from '@/lib/backend';
import {
  useFriendsInterested,
  useGroups,
  useListing,
  useListingOrganisations,
  useMyActivity,
  useProject,
  useReportListing,
  useShareToGroup,
  useTracker,
  useHidden,
  useSetHidden,
} from '@/lib/queries';
import { openSite } from '@/features/site/openSite';
import { listingLink } from '@/lib/share';
import { palette, space } from '@/theme';

export default function ListingDetail() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const listing = useListing(id);
  return (
    <Screen>
      <ScreenHeader fallback="/ideas" />
      {listing.isPending ? (
        <LoadingCards count={2} height={240} />
      ) : listing.error ? (
        <ErrorState error={listing.error} onRetry={() => void listing.refetch()} />
      ) : !listing.data ? (
        <EmptyState
          headline="This listing {arrow} is not available"
          body="It may have been removed, or it is still waiting for review."
          actionLabel="Back to Ideas"
          onAction={() => router.replace('/ideas')}
        />
      ) : (
        <ListingBody listing={listing.data} />
      )}
    </Screen>
  );
}

function ListingBody({ listing: l }: { listing: Listing }) {
  const toast = useToast();
  const [now] = useState(() => Date.now());
  const activity = useMyActivity();
  const tracker = useTracker();
  const plan = useAddToPlan();
  const mine = activity.data?.get(l.id) ?? null;
  const [statusSheet, setStatusSheet] = useState(false);
  const [askRegistered, setAskRegistered] = useState(false);
  const heartFor = useListingHeart();
  const { signedIn, guard } = useRequireSignIn();

  // One anonymous view a time the page opens (ADR-053).
  useEffect(() => {
    void backend.metrics.countListing(l.id, 'view');
  }, [l.id]);

  const verified = l.sourceType === 'organiser' && l.organiserVerified;
  const when = whenLabel(l, now);
  const price = priceLabel(l.priceType, l.priceMin, l.priceMax);
  const eligibility = eligibilityLabel(l.minimumAge, l.maximumAge, l.eligibilityDescription);
  const where = [l.locationName, l.area, l.nearestMrt ? `${l.nearestMrt} MRT` : null]
    .filter(Boolean)
    .join(' · ');
  const closed = l.status === 'cancelled';
  // Projects that take applications in the app use those, not the organiser's link.
  const project = useProject(l.id, l.type === 'project');
  const registrationUrl =
    l.type === 'project' && project.data && project.data.applyBlock !== 'external'
      ? null
      : l.registrationUrl;

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      if (done) toast(done);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  async function openRegistration() {
    if (!l.registrationUrl) return;
    void backend.metrics.countListing(l.id, 'link');
    // Recorded as "link opened" only; we then ask, because a click is not a registration.
    // Visitors just open the form: there is no tracker to record it in.
    if (signedIn) await act(() => tracker.openedRegistration(l.id));
    await WebBrowser.openBrowserAsync(l.registrationUrl).catch(() => undefined);
    if (signedIn) setAskRegistered(true);
  }

  const choices: ChosenState[] = nextStates(mine?.state ?? null).filter(
    (s): s is ChosenState => s !== 'link_opened',
  );

  return (
    <View style={styles.stack}>
      {plan.sheet}
      <Card
        variant={l.imageUrl ? 'photo' : 'ink'}
        source={l.imageUrl}
        minHeight={l.imageUrl ? 320 : undefined}
        rimLight={l.imageUrl ? 'left' : false}
        contentStyle={styles.hero}
      >
        <View style={styles.heroTop}>
          <IconBadge icon={TYPE_ICON[l.type]} />
          <View style={styles.flex}>
            <Overline tone="white" parts={[TYPE_LABELS[l.type].one, l.category]} />
          </View>
          {l.status === 'pending' ? null : (
            <HeartButton
              {...heartFor(l)}
              {...(signedIn ? null : visitorHeart(guard('heart listings', () => undefined)))}
            />
          )}
        </View>
        <Text variant="h1" tone="white" accessibilityRole="header">
          {l.title}
        </Text>
        <View style={styles.organiser}>
          <Text tone="white" variant="bodyStrong">
            {`By ${l.organiserName}`}
          </Text>
          {verified ? (
            <View style={styles.verified}>
              <BadgeCheck size={16} color={palette.white} />
              <Text variant="caption" tone="white">
                Verified organiser
              </Text>
            </View>
          ) : (
            <Text variant="caption" tone="white">
              {sourceLabel(l.sourceType, false)}
            </Text>
          )}
        </View>
        <DeadlineBadge listing={l} now={now} showVerification />
        {l.imageUrl && l.imageRepresentative ? <RepresentativeLabel /> : null}
      </Card>
      {l.imageCredit ? (
        l.imageSourceUrl ? (
          <Text
            variant="caption"
            tone="secondary"
            accessibilityRole="link"
            accessibilityHint="Opens the photo's source page, with its author and licence"
            onPress={() => {
              if (l.imageSourceUrl) openSite(l.imageSourceUrl, 'Photo source');
            }}
            style={styles.creditLink}
          >
            Photo: {l.imageCredit}
          </Text>
        ) : (
          <Text variant="caption" tone="secondary">
            {l.photoAdded ? l.imageCredit : `Photo: ${l.imageCredit}`}
          </Text>
        )
      ) : null}

      <EventPhoto listing={l} />

      {l.status === 'pending' ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Waiting for review</Text>
          <Text variant="caption" tone="secondary">
            Only you can see this listing until our team checks and publishes it. You can withdraw
            it from Add a listing.
          </Text>
        </Card>
      ) : null}
      {l.friendsOnly ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Friends only</Text>
          <Text variant="caption" tone="secondary">
            A friend shared this. Only they and their friends can see it; our team has not checked
            it, so look at the details before you go.
          </Text>
        </Card>
      ) : null}
      {l.isSample ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">This is a SAMPLE listing</Text>
          <Text variant="caption" tone="secondary">
            It is made up to show how Hangoutz works. The organiser is a placeholder and the
            registration link goes to example.org, not a real form.
          </Text>
        </Card>
      ) : null}

      <Card variant="paper" contentStyle={styles.gap}>
        {mine ? (
          <View style={styles.row}>
            <RegistrationStatus state={mine.state} />
            <PillButton
              label="Update"
              size="sm"
              variant="ghost"
              onPress={() => setStatusSheet(true)}
            />
          </View>
        ) : null}
        {mine && mine.state === 'link_opened' ? (
          <View style={styles.actions}>
            <Text variant="caption" tone="secondary" style={styles.flex}>
              You opened the organiser&apos;s form. Only you know if you finished it.
            </Text>
            <PillButton
              label="I registered"
              size="sm"
              variant="signal"
              onPress={() =>
                void act(() => tracker.setState(l.id, 'registered'), 'Marked as registered')
              }
            />
          </View>
        ) : null}
        <View style={styles.actions}>
          {registrationUrl && !closed ? (
            <PillButton
              label="Register on the organiser's site"
              iconLeft={ExternalLink}
              variant="signal"
              onPress={() => void openRegistration()}
            />
          ) : null}
          {mine ? null : (
            <PillButton
              label="Save"
              iconLeft={Bookmark}
              variant="ink"
              onPress={guard(
                'save listings and track deadlines',
                () => void act(() => tracker.setState(l.id, 'saved'), 'Saved to My Activity'),
              )}
            />
          )}
        </View>
        <View style={styles.actions}>
          {l.startsAt && !closed ? (
            <CalendarButton
              title={l.title}
              startsAt={l.startsAt}
              location={where || null}
              notes={l.registrationUrl ?? undefined}
              size="sm"
              variant="ghost"
              onAdded={() =>
                signedIn &&
                void act(async () => {
                  if (!mine) await tracker.setState(l.id, 'saved');
                  await tracker.update(l.id, { calendarAdded: true });
                })
              }
            />
          ) : null}
          {closed || l.status === 'pending' ? null : (
            <PillButton
              label="Add to plan"
              iconLeft={CalendarPlus}
              size="sm"
              variant="ghost"
              onPress={() => plan.add({ kind: 'event', id: l.id }, l.title)}
            />
          )}
          {/* A pending listing is only visible to its submitter: nothing to share yet. */}
          {l.status === 'pending' ? null : (
            <ShareButton
              title={l.title}
              text={`Thought of you: ${l.title}`}
              url={listingLink(l.id)}
              size="sm"
              variant="ghost"
            />
          )}
          {l.informationUrl ? (
            <PillButton
              label="More information"
              iconLeft={ExternalLink}
              size="sm"
              variant="ghost"
              onPress={() => openSite(l.informationUrl!, l.title)}
            />
          ) : null}
        </View>
        {registrationUrl ? (
          <Text variant="caption" tone="secondary">
            You register with the organiser, not with Hangoutz. Afterwards, mark it here so your
            deadlines and reminders stay in one place.
          </Text>
        ) : null}
      </Card>

      {l.type === 'project' && signedIn ? <ProjectSection listing={l} /> : null}

      {closed || l.status === 'pending' || !signedIn ? null : <WithFriendsCard listing={l} />}

      {mine ? <TrackerCard listingId={l.id} mine={mine} /> : null}

      <Card variant="paper" contentStyle={styles.gap}>
        <Fact label="When" value={when ?? (l.commitmentDescription ? null : 'Any time')} />
        {l.occurrences.length ? (
          <Fact
            label="Also on"
            value={l.occurrences
              .filter((o) => !o.cancelled)
              .map(
                (o) => `${dayDate(Date.parse(o.startsAt))}, ${clockTime(Date.parse(o.startsAt))}`,
              )
              .join('\n')}
          />
        ) : null}
        <Fact label="Commitment" value={l.commitmentDescription} />
        <Fact
          label="Where"
          value={l.isOnline ? (where ? `${where} (and online)` : 'Online') : where || null}
        />
        <Fact label="Price" value={price} />
        <Fact label="Who can join" value={eligibility} />
        <Fact
          label="Skills that help"
          value={l.requiredSkills.length ? l.requiredSkills.join(', ') : null}
        />
        <Text>{l.description}</Text>
        <FoundBy kind="event" id={l.id} />
      </Card>

      {l.lat !== null && l.lng !== null ? (
        <MapCard
          id={l.id}
          name={l.locationName ?? l.title}
          address={l.address}
          lat={l.lat}
          lng={l.lng}
          detail={l.nearestMrt ? `${l.nearestMrt} MRT` : null}
        />
      ) : l.locationName || l.address ? (
        <Card variant="paper" contentStyle={styles.whereCard}>
          <Text variant="overline" tone="secondary">
            Where
          </Text>
          <Text variant="bodyStrong">{l.locationName ?? l.address}</Text>
          {l.locationName && l.address ? <Text tone="secondary">{l.address}</Text> : null}
          <PillButton
            label="Google Maps"
            size="sm"
            variant="ghost"
            iconLeft={MapPin}
            onPress={() => openMap({ name: l.locationName ?? l.address ?? '', address: l.address })}
          />
        </Card>
      ) : null}

      <Involved listing={l} />

      <Text variant="caption" tone="secondary">
        {l.verifiedAt
          ? `Details last checked ${dayDate(Date.parse(l.verifiedAt))}. Always confirm with the organiser.`
          : 'These details have not been checked by the Hangoutz team yet. Confirm with the organiser.'}
      </Text>
      {l.status === 'pending' || !signedIn ? null : (
        <View style={styles.foot}>
          <NotForMeButton id={l.id} title={l.title} />
          <ReportListing listingId={l.id} />
        </View>
      )}

      <BottomSheet visible={statusSheet} onClose={() => setStatusSheet(false)} title="Your status">
        <View style={styles.sheet}>
          {choices.map((s) => (
            <PillButton
              key={s}
              label={PARTICIPATION_LABELS[s]}
              variant="ghost"
              onPress={() => {
                setStatusSheet(false);
                void act(() => tracker.setState(l.id, s), 'Updated');
              }}
            />
          ))}
          <PillButton
            label="Remove from My Activity"
            variant="ghost"
            onPress={() => {
              setStatusSheet(false);
              void act(() => tracker.setState(l.id, null), 'Removed');
            }}
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={askRegistered}
        onClose={() => setAskRegistered(false)}
        title="Did you register?"
      >
        <View style={styles.sheet}>
          <Text tone="secondary">
            Hangoutz can&apos;t see the organiser&apos;s form, so only you can confirm it. We have
            noted that you opened the link.
          </Text>
          <PillButton
            label="Yes, I registered"
            variant="signal"
            onPress={() => {
              setAskRegistered(false);
              void act(() => tracker.setState(l.id, 'registered'), 'Marked as registered');
            }}
          />
          <PillButton
            label="I applied, waiting to hear"
            variant="ghost"
            onPress={() => {
              setAskRegistered(false);
              void act(() => tracker.setState(l.id, 'applied'), 'Marked as applied');
            }}
          />
          <PillButton label="Not yet" variant="ghost" onPress={() => setAskRegistered(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}

/** Journey B (spec v2 section 3): see which friends are keen, share it with a group, make a plan. */
const REASONS = LISTING_REPORT_REASONS.map((r) => ({ value: r, label: LISTING_REPORT_LABELS[r] }));

/** Spec 4.1 "Reporting": goes to the moderators only, never with the reporter's name. */
/**
 * Who is involved and how (ADR-039): one listing, several organisations, each labelled with its
 * relation. Only confirmed links reach the public; SAMPLE links say so.
 */
function Involved({ listing: l }: { listing: Listing }) {
  const orgs = useListingOrganisations(l.id);
  const links = orgs.data ?? [];
  if (!links.length) {
    return l.organisationId ? (
      <PillButton
        label={`More from ${l.organiserName}`}
        iconLeft={Building2}
        variant="ghost"
        onPress={() =>
          router.push({ pathname: '/organisation/[id]', params: { id: l.organisationId! } })
        }
        style={styles.start}
      />
    ) : null;
  }
  return (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <Text variant="h3" accessibilityRole="header">
        Who&apos;s involved
      </Text>
      {links.map((x) => {
        const notes = [
          x.organisation.verified ? 'Verified organisation' : null,
          x.organisation.isSample ? 'SAMPLE link' : null,
          !x.confirmed && !x.organisation.isSample
            ? 'Not confirmed yet: only you can see this'
            : null,
        ].filter(Boolean);
        return (
          <PressableScale
            key={`${x.organisation.id}-${x.relation}`}
            onPress={() =>
              router.push({ pathname: '/organisation/[id]', params: { id: x.organisation.id } })
            }
            accessibilityRole="link"
            accessibilityLabel={`${RELATION_PHRASE[x.relation]} ${x.organisation.name}${notes.length ? `, ${notes.join(', ')}` : ''}`}
            style={styles.involved}
          >
            <View style={styles.flex}>
              <Text variant="caption" tone="secondary">
                {RELATION_PHRASE[x.relation]}
              </Text>
              <Text variant="bodyStrong">{x.organisation.name}</Text>
              {notes.length ? (
                <Text variant="caption" tone="secondary">
                  {notes.join(' · ')}
                </Text>
              ) : null}
            </View>
            <ChevronRight size={18} color={palette.muted} />
          </PressableScale>
        );
      })}
      <Text variant="caption" tone="secondary">
        Each organisation is named for what it does here. Only an organisation shown as organiser
        runs this listing.
      </Text>
    </Card>
  );
}

/** Private: this event is never suggested to them again, until they bring it back. */
function NotForMeButton({ id, title }: { id: string; title: string }) {
  const toast = useToast();
  const setHidden = useSetHidden();
  const gone = useHidden().set.has(`event:${id}`);
  return (
    <PillButton
      label={gone ? 'Show it again' : 'Not for me'}
      iconLeft={gone ? RotateCcw : EyeOff}
      size="sm"
      variant="ghost"
      onPress={() =>
        void setHidden({ type: 'event', id }, title, !gone).catch((e: unknown) =>
          toast(errorMessage(e)),
        )
      }
    />
  );
}

function ReportListing({ listingId }: { listingId: string }) {
  const toast = useToast();
  const report = useReportListing();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ListingReportReason | null>(null);
  const [note, setNote] = useState('');
  const close = () => {
    setOpen(false);
    setReason(null);
    setNote('');
  };
  return (
    <>
      <PillButton
        label="Report a problem"
        iconLeft={Flag}
        size="sm"
        variant="ghost"
        onPress={() => setOpen(true)}
        style={styles.start}
      />
      <BottomSheet visible={open} onClose={close} title="What's wrong?">
        <View style={styles.sheet}>
          <ChipGroup
            options={REASONS}
            selected={reason ? [reason] : []}
            multiple={false}
            onChange={(v) => setReason((v[0] as ListingReportReason | undefined) ?? null)}
            accessibilityLabel="Reason"
          />
          <TextField
            label="Anything we should know? (optional)"
            value={note}
            onChangeText={setNote}
            multiline
            numberOfLines={3}
            maxLength={500}
          />
          <Text variant="caption" tone="secondary">
            Only the Hangoutz team sees reports, and never who sent them.
          </Text>
          <PillButton
            label="Send report"
            variant="signal"
            disabled={!reason}
            loading={report.isPending}
            onPress={() =>
              reason &&
              report.mutate(
                { listingId, reason, note },
                {
                  onSuccess: () => {
                    close();
                    toast('Thanks. Our team will check it.');
                  },
                  onError: (e) => toast(errorMessage(e)),
                },
              )
            }
          />
        </View>
      </BottomSheet>
    </>
  );
}

function WithFriendsCard({ listing: l }: { listing: Listing }) {
  const friendsIn = useFriendsInterested();
  const groups = useGroups();
  const share = useShareToGroup();
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const friends = friendsIn.data?.get(l.id) ?? [];
  const myGroups = groups.data ?? [];
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Go with friends
      </Text>
      {friends.length ? (
        <FriendStack friends={friends} suffix="hearted this" size={28} />
      ) : (
        <Text variant="caption" tone="secondary">
          No friends have hearted this yet. Only friends who choose to share their hearts ever show
          here.
        </Text>
      )}
      <View style={styles.actions}>
        <PillButton
          label="Plan with friends"
          iconLeft={Users}
          size="sm"
          variant="ink"
          onPress={() =>
            router.push({
              pathname: '/plan/new',
              params: {
                listingId: l.id,
                ...(friends.length ? { invitees: friends.map((f) => f.id).join(',') } : {}),
              },
            })
          }
        />
        <PillButton
          label="Share with a group"
          size="sm"
          variant="ghost"
          onPress={() =>
            myGroups.length
              ? setSheet(true)
              : toast('Make a group in Community first, then share listings with it')
          }
        />
      </View>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Share with a group">
        <View style={styles.sheet}>
          <Text tone="secondary">
            It goes on the group&apos;s shared list, where everyone in the group can see it.
          </Text>
          {myGroups.map((g) => (
            <PillButton
              key={g.id}
              label={g.name}
              variant="ghost"
              onPress={() => {
                setSheet(false);
                void share.share(g.id, l.id).then(
                  () => toast(`Shared with ${g.name}`),
                  (e: unknown) => toast(errorMessage(e)),
                );
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </Card>
  );
}

/** The person's own tracker for this listing: reminders and a private note. */
function TrackerCard({ listingId, mine }: { listingId: string; mine: ListingActivity }) {
  const tracker = useTracker();
  const toast = useToast();
  const [note, setNote] = useState(mine.note ?? '');
  const changed = note.trim() !== (mine.note ?? '');
  const save = (patch: Parameters<typeof tracker.update>[1], done: string) =>
    void tracker.update(listingId, patch).then(
      () => toast(done),
      (e: unknown) => toast(errorMessage(e)),
    );
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Your tracker
      </Text>
      <Checkbox
        label="Remind me before the deadline and the day before it starts"
        checked={mine.reminders}
        onChange={(reminders) =>
          save({ reminders }, reminders ? 'Reminders on for this listing' : 'Reminders off')
        }
      />
      {remindersSupported ? null : (
        <Text variant="caption" tone="secondary">
          Reminders are sent by the Hangoutz phone app. On the web, add it to your calendar instead.
        </Text>
      )}
      {mine.calendarAdded ? (
        <Text variant="caption" tone="secondary">
          You added this to your calendar.
        </Text>
      ) : null}
      <TextField
        label="Private note"
        hint="Only you can see this. Up to 500 characters."
        value={note}
        onChangeText={(t) => setNote(t.slice(0, MAX_TRACKER_NOTE_LENGTH))}
        multiline
        maxLength={MAX_TRACKER_NOTE_LENGTH}
        placeholder="What to bring, who you're going with, your application number..."
      />
      {changed ? (
        <PillButton
          label="Save note"
          size="sm"
          variant="ink"
          onPress={() => save({ note: note.trim() || null }, 'Note saved')}
        />
      ) : null}
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="secondary" style={styles.factLabel}>
        {label}
      </Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  whereCard: { gap: space.xs },
  stack: { gap: space.md, maxWidth: 760, width: '100%', alignSelf: 'center' },
  hero: { gap: space.sm },
  creditLink: { textDecorationLine: 'underline' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  involved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
    minHeight: 44,
  },
  organiser: { gap: 4 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gap: { gap: space.md },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  fact: { flexDirection: 'row', gap: space.md },
  factLabel: { width: 110, paddingTop: 2 },
  factValue: { flex: 1 },
  sheet: { gap: space.sm, alignItems: 'stretch' },
  start: { alignSelf: 'flex-start' },
  flex: { flex: 1, minWidth: 180 },
});
