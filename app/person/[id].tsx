import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
  Ban,
  Card,
  ChipGroup,
  EmptyState,
  Flag,
  ListingTile,
  LoadingCards,
  MessageCircle,
  PillButton,
  PlaceTile,
  ResponsiveGrid,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  UserMinus,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { FEATURES } from '@/lib/features';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import { PlanTogether } from '@/features/plans/PlanTogether';
import type { Person, Place, UserReportReason } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import {
  useChatActions,
  useFriendActions,
  useFriendHearts,
  useFriends,
  useFriendsInterested,
  useListings,
  useMyHearts,
  usePlaces,
} from '@/lib/queries';
import { palette, space } from '@/theme';

/** A friend's profile: their hearts (if they share them), your mutual hearts, and actions. */
export default function PersonScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const friends = useFriends();
  const person = friends.data?.friends.find((f) => f.id === id) ?? null;

  if (friends.isPending) {
    return (
      <Screen>
        <ScreenHeader fallback="/community" />
        <LoadingCards count={2} />
      </Screen>
    );
  }
  if (!person) {
    return (
      <Screen>
        <ScreenHeader fallback="/community" />
        <EmptyState
          headline="Profile {arrow} not available"
          body="You can only see the profiles of your friends."
        />
      </Screen>
    );
  }
  return <Profile person={person} />;
}

function Profile({ person }: { person: Person }) {
  const toast = useToast();
  const places = usePlaces();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const chats = useChatActions();
  const actions = useFriendActions();
  const [open, setOpen] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const { cardProps } = usePlaceCards();
  const listings = useListings();
  const friendsIn = useFriendsInterested();
  const [now] = useState(() => Date.now());

  const byId = new Map((places.data ?? []).map((p) => [p.id, p]));
  const theirs: Place[] = [];
  for (const [placeId, people] of friendHearts.data ?? []) {
    const place = byId.get(placeId);
    if (place && people.some((p) => p.id === person.id)) theirs.push(place);
  }
  theirs.sort((a, b) => a.name.localeCompare(b.name));
  const mutual = theirs.filter((p) => hearts.data?.has(p.id));
  const others = theirs.filter((p) => !hearts.data?.has(p.id));
  const openPlace = mutual.find((p) => p.id === open) ?? null;
  // Listings they chose to share their interest in (their listing visibility decides).
  const theirListings = (listings.data ?? []).filter((l) =>
    friendsIn.data?.get(l.id)?.some((f) => f.id === person.id),
  );

  async function message() {
    setOpening(true);
    try {
      const chatId = await chats.openDm(person.id);
      router.push({ pathname: '/chat/[id]', params: { id: chatId } });
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setOpening(false);
    }
  }

  async function remove() {
    if (
      !(await confirm(
        `Remove ${person.displayName}?`,
        'You will stop seeing each other’s hearts.',
        {
          confirmLabel: 'Remove',
          destructive: true,
        },
      ))
    )
      return;
    try {
      await actions.remove(person.id);
      router.replace('/community');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  async function block() {
    if (
      !(await confirm(
        `Block ${person.displayName}?`,
        'They will not be able to message you, find you or see your hearts. They are not told.',
        { confirmLabel: 'Block', destructive: true },
      ))
    )
      return;
    try {
      await actions.block(person.id);
      toast(`${person.displayName} blocked`);
      router.replace('/community');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <Screen>
      <ScreenHeader fallback="/community" overline={['Friend']} />
      <View style={styles.stack}>
        <Card variant="ink" contentStyle={styles.gap}>
          <View style={styles.headRow}>
            <Avatar
              name={person.displayName}
              url={person.avatarUrl}
              seed={person.id}
              size={64}
              ringColor={palette.ink2}
            />
            <View style={styles.flex}>
              <Text variant="h2" numberOfLines={1} role="heading" aria-level={1}>
                {person.displayName}
              </Text>
              <Text tone="secondary">@{person.username}</Text>
            </View>
          </View>
          <Text tone="secondary">
            {mutual.length
              ? `${mutual.length} mutual heart${mutual.length === 1 ? '' : 's'}`
              : 'No mutual hearts yet'}
          </Text>
          {FEATURES.directMessages ? (
            <PillButton
              label="Message"
              variant="signal"
              iconLeft={MessageCircle}
              loading={opening}
              onPress={() => void message()}
              style={styles.start}
            />
          ) : null}
        </Card>

        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            {`Mutual hearts (${mutual.length})`}
          </Text>
          <Text variant="caption" tone="secondary">
            You both want to go. Tap one to suggest a plan or decide together.
          </Text>
          {mutual.length ? (
            <ResponsiveGrid>
              {mutual.map((p) => (
                <PlaceTile
                  key={p.id}
                  {...cardProps(p)}
                  badge={open === p.id ? { label: 'Planning', tone: 'signal' } : null}
                  onPress={() => setOpen(open === p.id ? null : p.id)}
                />
              ))}
            </ResponsiveGrid>
          ) : (
            <Text tone="secondary">Heart some of their places and overlap shows up here.</Text>
          )}
          {openPlace ? (
            <View style={styles.gapSm}>
              <Text variant="bodyStrong">{`Plan ${openPlace.name} with ${person.displayName}`}</Text>
              <PlanTogether placeId={openPlace.id} friendIds={[person.id]} />
            </View>
          ) : null}
        </Card>

        {theirListings.length ? (
          <Card variant="paper" contentStyle={styles.gap}>
            <Text variant="h3" accessibilityRole="header">
              {`${person.displayName}’s hearted events (${theirListings.length})`}
            </Text>
            <ResponsiveGrid>
              {theirListings.map((l) => (
                <ListingTile
                  key={l.id}
                  item={l}
                  now={now}
                  onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
                />
              ))}
            </ResponsiveGrid>
          </Card>
        ) : null}

        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            {`${person.displayName}’s other hearts (${others.length})`}
          </Text>
          {others.length ? (
            <ResponsiveGrid>
              {others.map((p) => (
                <PlaceTile key={p.id} {...cardProps(p)} />
              ))}
            </ResponsiveGrid>
          ) : (
            <Text tone="secondary">
              {theirs.length
                ? 'Every place they hearted, you hearted too.'
                : 'Nothing to show. They have not hearted anything yet, or keep their hearts private.'}
            </Text>
          )}
        </Card>

        <View style={styles.row}>
          <PillButton label="Remove friend" variant="ghost" iconLeft={UserMinus} onPress={remove} />
          <PillButton label="Block" variant="ghost" iconLeft={Ban} onPress={block} />
        </View>
        <ReportPerson person={person} />
      </View>
    </Screen>
  );
}

const REPORT_REASONS: { value: UserReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'unsafe', label: 'Makes me feel unsafe' },
  { value: 'spam', label: 'Spam' },
  { value: 'impersonation', label: 'Pretending to be someone' },
  { value: 'underage', label: 'Under 13' },
  { value: 'other', label: 'Something else' },
];

/**
 * Report an account to the moderators (ADR-051). They are never told who reported them; only
 * admins read reports. Blocking is separate, so someone can do either or both.
 */
function ReportPerson({ person }: { person: Person }) {
  const toast = useToast();
  const actions = useFriendActions();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<UserReportReason[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  if (!open) {
    return (
      <PillButton
        label={`Report ${person.displayName}`}
        variant="ghost"
        iconLeft={Flag}
        onPress={() => setOpen(true)}
        style={styles.start}
      />
    );
  }
  async function send() {
    if (!reason[0]) return;
    setSending(true);
    try {
      await actions.report(person.id, reason[0], note.trim() || null);
      toast('Thanks. A moderator will look at it. They are not told who reported them.');
      setOpen(false);
      setReason([]);
      setNote('');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSending(false);
    }
  }
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3">{`What is happening with ${person.displayName}?`}</Text>
      <Text tone="secondary">
        Moderators read reports; {person.displayName} is not told who sent it. If you are in danger,
        call 999.
      </Text>
      <ChipGroup options={REPORT_REASONS} selected={reason} onChange={setReason} multiple={false} />
      <TextField
        label="Anything else? (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
      />
      <View style={styles.row}>
        <PillButton label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
        <PillButton
          label="Send report"
          variant="signal"
          disabled={!reason[0]}
          loading={sending}
          onPress={send}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  start: { alignSelf: 'flex-start' },
  heartRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36 },
});
