import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Check,
  Heart,
  LocateFixed,
  MapPin,
  PillButton,
  PlaceImage,
  PressableScale,
  Screen,
  ScreenHeader,
  Send,
  Text,
  TextField,
  UserPlus,
  Users,
  useToast,
  type LucideIcon,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { distanceTo, formatDistance, useNearMe } from '@/features/places/nearMe';
import {
  MAX_ASK_LENGTH,
  type Listing,
  type Person,
  type Place,
  type PlanAudience,
  type StopLocation,
} from '@/lib/backend';
import {
  useChatActions,
  useCloseFriends,
  useFriendHearts,
  useFriends,
  useGroupActions,
  useGroups,
  useMyHearts,
  useMyVisits,
  usePlanActions,
} from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

import { LocationField } from '../LocationField';
import { parsePlan } from '../parse';
import { buildSuggestions } from '../suggest';
import { WhenPicker } from '../WhenPicker';
import { CloseFriendsSheet } from './CloseFriends';
import { PinDropSheet } from './PinDropSheet';

export type AskStart = {
  place: Place | null;
  listing: Listing | null;
  groupId: string | null;
  invitees: string[];
  text: string;
};

const placeAt = (p: Place): StopLocation => ({
  placeId: p.id,
  name: p.name,
  address: p.address,
  lat: p.lat,
  lng: p.lng,
});

/** Good matches kept for the row, before distance has its say. */
const POOL = 24;
const SHOWN = 8;

/**
 * Asking friends out without AI (v4 section 4): when, message, where, who, on one screen. The
 * message is the plan's text, so there is no title to fill in, and only the message is required.
 */
export function AskComposer({ places, start }: { places: Place[]; start: AskStart }) {
  const toast = useToast();
  const friends = useFriends();
  const groups = useGroups();
  const close = useCloseFriends();
  const actions = usePlanActions();
  const groupActions = useGroupActions();
  const chats = useChatActions();
  const [now] = useState(() => Date.now());

  const listing = start.listing;
  const [body, setBody] = useState(() =>
    (
      start.text ||
      (listing
        ? `Anyone want to go to ${listing.title}?`
        : start.place
          ? `Anyone free to go to ${start.place.name}?`
          : '')
    ).slice(0, MAX_ASK_LENGTH),
  );
  // What was picked by hand wins; until then the message fills it in ("prata tomorrow 7pm").
  const [when, setWhen] = useState<{ at: string | null } | null>(() =>
    listing?.startsAt && Date.parse(listing.startsAt) > now ? { at: listing.startsAt } : null,
  );
  const [where, setWhere] = useState<{ loc: StopLocation | null } | null>(() => {
    if (listing && (listing.locationName || listing.address))
      return {
        loc: {
          placeId: null,
          name: (listing.locationName ?? listing.title).slice(0, 80),
          address: listing.address,
          lat: listing.lat,
          lng: listing.lng,
        },
      };
    return start.place ? { loc: placeAt(start.place) } : null;
  });
  const read = useMemo(() => {
    if (body.trim().length < 4) return { at: null, loc: null };
    const p = parsePlan(body, places, now);
    const at = p.startsAt && Date.parse(p.startsAt) > now ? p.startsAt : null;
    const place = p.place ? places.find((x) => x.id === p.place!.id) : undefined;
    return { at, loc: place ? placeAt(place) : null };
  }, [body, places, now]);
  const startsAt = when ? when.at : read.at;
  const location = where ? where.loc : read.loc;

  const [audience, setAudience] = useState<PlanAudience>(
    start.groupId ? 'group' : start.invitees.length ? 'picked' : 'friends',
  );
  const [groupId, setGroupId] = useState<string | null>(start.groupId);
  const [people, setPeople] = useState<string[]>(start.invitees);
  const [pinning, setPinning] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [busy, setBusy] = useState(false);

  const friendList = friends.data?.friends ?? [];
  const picked = people.filter((id) => friendList.some((f) => f.id === id));
  const closeCount = close.data?.length ?? 0;
  const groupList = groups.data ?? [];
  const group = groupList.find((g) => g.id === groupId) ?? null;

  /** What still stops it from being sent, in words. */
  const missing = !body.trim()
    ? 'Write a message first'
    : startsAt && Date.parse(startsAt) < now
      ? 'That time has passed. Pick a later one'
      : !friendList.length
        ? 'Add a friend first'
        : audience === 'close' && !closeCount
          ? 'Choose your close friends first'
          : audience === 'group' && !group
            ? 'Pick a group'
            : audience === 'picked' && !picked.length
              ? 'Pick at least one friend'
              : null;

  async function send(to: PlanAudience, group?: string) {
    setBusy(true);
    try {
      await actions.ask({
        body: body.trim(),
        audience: to,
        startsAt,
        location,
        people: to === 'picked' ? picked : undefined,
        groupId: to === 'group' ? group : undefined,
      });
      setSplitting(false);
      // Where it went is where you land: the chat it is in, or your ring in Plans.
      if (to === 'group' || (to === 'picked' && picked.length === 1)) {
        toast('Sent');
        const id = to === 'group' ? await chats.openGroup(group!) : await chats.openDm(picked[0]!);
        router.replace({ pathname: '/chat/[id]', params: { id } });
      } else if (to === 'picked') {
        toast(`Sent to ${picked.length} chats`);
        router.replace('/community');
      } else {
        toast('Sent');
        router.replace('/plans');
      }
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function press() {
    if (missing) return toast(missing);
    if (audience === 'picked' && picked.length > 1) return setSplitting(true);
    void send(audience, group?.id);
  }

  async function sendAsGroup(name: string) {
    setBusy(true);
    try {
      const made = await groupActions.create(name, picked);
      await send('group', made.id);
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Ask your friends" fallback="/plans" />
      <View style={styles.stack}>
        <WhenPicker value={startsAt} onChange={(at) => setWhen({ at })} now={now} casual />

        <TextField
          label="Message"
          value={body}
          onChangeText={(t) => setBody(t.slice(0, MAX_ASK_LENGTH))}
          placeholder="Anyone free to go Mac’s tonight?"
          multiline
          numberOfLines={2}
          hint={
            listing?.registrationUrl
              ? 'Sign up on the organiser’s site too. Hangoutz doesn’t do that for you.'
              : body.length > MAX_ASK_LENGTH - 40
                ? `${body.length}/${MAX_ASK_LENGTH}`
                : undefined
          }
        />

        <View style={styles.tight}>
          <LocationField
            label="Where (optional)"
            value={location}
            onChange={(loc) => setWhere({ loc })}
            places={places}
          />
          <View style={styles.row}>
            <PillButton
              label="Drop a pin on the map"
              size="sm"
              variant="ghost"
              iconLeft={MapPin}
              onPress={() => setPinning(true)}
            />
          </View>
          {location ? null : (
            <Suggested places={places} now={now} onPick={(p) => setWhere({ loc: placeAt(p) })} />
          )}
        </View>

        <View style={styles.tight}>
          <Text variant="overline" tone="secondary">
            Who
          </Text>
          <View
            {...(Platform.OS === 'web'
              ? { role: 'radiogroup' as const }
              : { accessibilityRole: 'radiogroup' as const })}
            accessibilityLabel="Who gets it"
            style={styles.tight}
          >
            <Choice
              icon={Users}
              title="All friends"
              hint="Every friend sees it. Never the public."
              on={audience === 'friends'}
              onPress={() => setAudience('friends')}
            />
            <Choice
              icon={Heart}
              title="Close friends"
              hint={
                closeCount
                  ? `${closeCount} ${closeCount === 1 ? 'person' : 'people'} on your private list. They don’t know they’re on it.`
                  : 'A private list only you can see.'
              }
              on={audience === 'close'}
              onPress={() => {
                setAudience('close');
                if (!closeCount && friendList.length) setListOpen(true);
              }}
            />
            {audience === 'close' && friendList.length ? (
              <View style={styles.row}>
                <PillButton
                  label={closeCount ? 'Edit close friends' : 'Choose close friends'}
                  size="sm"
                  variant="ghost"
                  onPress={() => setListOpen(true)}
                />
              </View>
            ) : null}
            <Choice
              icon={Send}
              title="A group"
              hint="The whole plan goes into that group’s chat."
              on={audience === 'group'}
              onPress={() => {
                setAudience('group');
                if (!group && groupList.length === 1) setGroupId(groupList[0]!.id);
              }}
            />
            {audience === 'group' ? (
              groupList.length ? (
                <View style={styles.wrap}>
                  {groupList.map((g) => (
                    <PillButton
                      key={g.id}
                      label={g.name}
                      size="sm"
                      variant={g.id === groupId ? 'ink' : 'ghost'}
                      selected={g.id === groupId}
                      onPress={() => setGroupId(g.id)}
                    />
                  ))}
                </View>
              ) : (
                <Text tone="secondary">
                  No groups yet. Pick a few friends below and we’ll offer to make one.
                </Text>
              )
            ) : null}
            <Choice
              icon={UserPlus}
              title="Friends"
              hint="The whole plan goes into your chat with each one."
              on={audience === 'picked'}
              onPress={() => setAudience('picked')}
            />
          </View>
          {audience === 'picked' ? (
            <View style={styles.wrap}>
              {friendList.map((f) => (
                <FriendChip
                  key={f.id}
                  friend={f}
                  on={picked.includes(f.id)}
                  onPress={() =>
                    setPeople((p) =>
                      p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id],
                    )
                  }
                />
              ))}
            </View>
          ) : null}
          {friends.data && !friendList.length ? (
            <View style={styles.tight}>
              <Text tone="secondary">You need a friend on Hangoutz to ask.</Text>
              <View style={styles.row}>
                <PillButton
                  label="Add a friend"
                  size="sm"
                  variant="ink"
                  iconLeft={UserPlus}
                  onPress={() => router.push('/friends')}
                />
              </View>
            </View>
          ) : null}
        </View>

        <PillButton
          label="Send"
          size="lg"
          variant="signal"
          iconLeft={Send}
          fullWidth
          loading={busy && !splitting}
          onPress={press}
        />
        <Text variant="caption" tone="secondary">
          {startsAt
            ? 'It disappears when the plan starts. Friends who say yes keep the plan and its chat.'
            : 'With no time set it disappears after 24 hours. Friends who say yes keep the plan and its chat.'}
        </Text>
        <View style={styles.row}>
          <PillButton
            label="Need a few options, a budget or more stops?"
            size="sm"
            variant="ghost"
            onPress={() =>
              router.replace({ pathname: '/plan/new', params: { more: '1', text: body } })
            }
          />
        </View>
      </View>

      <PinDropSheet
        visible={pinning}
        onClose={() => setPinning(false)}
        onPick={(loc) => {
          setWhere({ loc });
          setPinning(false);
        }}
      />
      <CloseFriendsSheet visible={listOpen} onClose={() => setListOpen(false)} />
      <BottomSheet
        visible={splitting}
        onClose={() => setSplitting(false)}
        title="Send separately, or make a group?"
      >
        {splitting ? (
          <Split
            names={friendList
              .filter((f) => picked.includes(f.id))
              .map((f) => f.displayName.split(' ')[0]!)}
            busy={busy}
            onSeparate={() => void send('picked')}
            onGroup={(name) => void sendAsGroup(name)}
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

function Split({
  names,
  busy,
  onSeparate,
  onGroup,
}: {
  names: string[];
  busy: boolean;
  onSeparate: () => void;
  onGroup: (name: string) => void;
}) {
  const [group, setGroup] = useState(false);
  const [name, setName] = useState('');
  const clean = name.trim();
  return (
    <View style={styles.stack}>
      <Text tone="secondary">
        {group
          ? 'The plan goes into the new group’s chat.'
          : `Separately, ${names.length > 3 ? `${names.slice(0, 3).join(', ')} and the others` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} each get it on their own and don’t see who else you asked. In a group, everyone sees everyone.`}
      </Text>
      {group ? (
        <>
          <TextField
            label="Group name"
            value={name}
            onChangeText={(t) => setName(t.slice(0, 40))}
            placeholder="Supper people"
            autoFocus
          />
          <PillButton
            label="Make the group and send"
            variant="signal"
            fullWidth
            loading={busy}
            disabled={!clean}
            onPress={() => onGroup(clean)}
          />
        </>
      ) : (
        <>
          <PillButton
            label="Send separately"
            variant="signal"
            fullWidth
            loading={busy}
            onPress={onSeparate}
          />
          <PillButton
            label="Make a group"
            variant="ghost"
            iconLeft={Users}
            fullWidth
            disabled={busy}
            onPress={() => setGroup(true)}
          />
        </>
      )}
    </View>
  );
}

/** One way to send it: a radio with a line that says who that is. */
function Choice({
  icon: Icon,
  title,
  hint,
  on,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  on: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const a11y =
    Platform.OS === 'web'
      ? { role: 'radio' as const, 'aria-checked': on }
      : { accessibilityRole: 'radio' as const, accessibilityState: { checked: on } };
  return (
    <Pressable
      {...a11y}
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: theme.colors.raised,
          borderColor: on ? palette.signal : theme.colors.line,
        },
        pressed && styles.pressed,
      ]}
    >
      <Icon size={20} color={theme.colors.onBackground} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="secondary">
          {hint}
        </Text>
      </View>
      <View
        style={[
          styles.dot,
          on
            ? { backgroundColor: palette.signal, borderColor: palette.signal }
            : { borderColor: theme.colors.onBackgroundMuted },
        ]}
      >
        {on ? <Check size={14} color={palette.white} strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );
}

function FriendChip({ friend, on, onPress }: { friend: Person; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const a11y =
    Platform.OS === 'web'
      ? { role: 'checkbox' as const, 'aria-checked': on }
      : { accessibilityRole: 'checkbox' as const, accessibilityState: { checked: on } };
  return (
    <Pressable
      {...a11y}
      accessibilityLabel={friend.displayName}
      onPress={onPress}
      style={({ pressed }) => [
        styles.friend,
        {
          backgroundColor: theme.colors.raised,
          borderColor: on ? palette.signal : theme.colors.line,
        },
        pressed && styles.pressed,
      ]}
    >
      <Avatar name={friend.displayName} url={friend.avatarUrl} seed={friend.id} size={28} />
      <Text variant="bodyStrong">{friend.displayName.split(' ')[0]}</Text>
      {on ? <Check size={16} color={palette.signal} strokeWidth={3} /> : null}
    </Pressable>
  );
}

/**
 * "Suggested for you": your hearts, interests and friends' hearts, and how far it is once you tap
 * "Near me". Your position stays on this device.
 */
function Suggested({
  places,
  now,
  onPick,
}: {
  places: Place[];
  now: number;
  onPick: (p: Place) => void;
}) {
  const { profile } = useAuth();
  const toast = useToast();
  const hearts = useMyHearts();
  const visits = useMyVisits();
  const friendHearts = useFriendHearts();
  const { me, locating, locate } = useNearMe();
  const [seed] = useState(() => `ask-${new Date(now).toISOString().slice(0, 10)}`);
  const ideas = useMemo(() => {
    const byId = new Map(places.map((p) => [p.id, p]));
    const ranked = buildSuggestions({
      seed,
      now: new Date(now),
      places,
      hearts: hearts.data ?? new Set(),
      visits: visits.data ?? new Map(),
      friendHearts: friendHearts.data ?? new Map(),
      audienceIds: [],
      budgetMax: null,
      areas: [],
      tags: [],
      startsAt: null,
      interests: profile?.interests ?? [],
    })
      .ranked.map((s) => byId.get(s.placeId))
      .filter((p): p is Place => !!p)
      .slice(0, POOL);
    if (!me) return ranked.slice(0, SHOWN);
    // Every kilometre costs about one place in the order, so near and good beat either alone.
    return ranked
      .map((p, i) => ({ p, score: i + distanceTo(me, p) / 1000 }))
      .sort((a, b) => a.score - b.score)
      .slice(0, SHOWN)
      .map((x) => x.p);
  }, [seed, now, places, hearts.data, visits.data, friendHearts.data, profile?.interests, me]);
  if (!ideas.length) return null;

  const why = (p: Place) =>
    hearts.data?.has(p.id)
      ? 'You saved it'
      : friendHearts.data?.get(p.id)?.length
        ? 'A friend saved it'
        : me
          ? formatDistance(distanceTo(me, p))
          : p.area;

  return (
    <View style={styles.tight}>
      <View style={styles.between}>
        <Text variant="overline" tone="secondary">
          Suggested for you
        </Text>
        {me ? null : (
          <PillButton
            label="Near me"
            size="sm"
            variant="ghost"
            iconLeft={LocateFixed}
            loading={locating}
            onPress={() =>
              void locate().then(
                (r) =>
                  r !== 'ok' && toast('Couldn’t get your location. You can still pick a place.'),
              )
            }
          />
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.ideas}
      >
        {ideas.map((p) => (
          <PressableScale
            key={p.id}
            onPress={() => onPick(p)}
            accessibilityRole="button"
            style={styles.idea}
          >
            <PlaceImage place={p} style={styles.photo} showLabel={false} />
            <Text variant="bodyStrong" numberOfLines={2}>
              {p.name}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {why(p)}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  tight: { gap: space.xs },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    minHeight: 56,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderWidth: 1.5,
    borderRadius: 24,
    paddingLeft: 6,
    paddingRight: space.sm,
    minHeight: 44,
  },
  ideas: { gap: space.sm, paddingBottom: space.xxs },
  idea: { width: 132, gap: 2 },
  photo: { width: 132, height: 88, borderRadius: radius.card / 2, marginBottom: 4 },
});
