import { interestLabel } from '@kaki/shared';
import Constants from 'expo-constants';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Ban,
  Bookmark,
  EyeOff,
  Heart,
  Building2,
  Card,
  ChevronRight,
  Compass,
  ChipGroup,
  FileText,
  ListingTile,
  Lock,
  MessageCircle,
  LogOut,
  MapPin,
  Overline,
  Pencil,
  PillButton,
  Plus,
  PlaceTile,
  PressableScale,
  ResponsiveGrid,
  Screen,
  Shield,
  Text,
  TextField,
  Trash2,
  useToast,
  type LucideIcon,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { TryPersonal } from '@/features/auth/GuestCards';
import { tabStore, useGuest } from '@/features/auth/guestMode';
import { JoinCard } from '@/features/auth/JoinCard';
import { useDraft } from '@/features/planpage/draftStore';
import { GUEST_KEY, useKeptStore } from '@/features/planpage/kept';
import { DemoBanner } from '@/features/auth/DemoBanner';
import { ProfileHero } from '@/features/profile/ProfileHero';
import { PictureSheet } from '@/features/profile/PictureSheet';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import { backend, type HeartsVisibility, type Place } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { FEATURES } from '@/lib/features';
import {
  useFriends,
  useFriendsInterested,
  useListings,
  useMyActivity,
  useMyHearts,
  useMyVisits,
  usePlaces,
  usePlans,
  useUpdateProfile,
  useRadarAllowed,
} from '@/lib/queries';
import { palette, space, useThemePreference, type ThemePreference } from '@/theme';

const APPEARANCE = [
  { value: 'system' as const, label: 'System' },
  { value: 'light' as const, label: 'Light' },
  { value: 'dark' as const, label: 'Dark' },
];

const VISIBILITY = [
  { value: 'friends' as const, label: 'Friends can see' },
  { value: 'private' as const, label: 'Only me' },
];

export default function ProfileTab() {
  return useAuth().status === 'guest' ? <GuestProfile /> : <Mine />;
}

/** No name, picture or public account: what an account is for, and the few settings that need none. */
function GuestProfile() {
  const themePref = useThemePreference((st) => st.preference);
  const setThemePref = useThemePreference((st) => st.set);
  return (
    <Screen barTitle="Profile" contentStyle={styles.guest}>
      <Text variant="h1" accessibilityRole="header">
        You’re a guest
      </Text>
      <JoinCard
        title="Make it yours"
        body="With an account you get a name, a picture, your hearts and your plans in one place."
      />
      <TryPersonal />
      <Overline parts={['Appearance']} />
      <ChipGroup
        options={APPEARANCE}
        selected={[themePref]}
        multiple={false}
        accessibilityLabel="Appearance"
        onChange={(v) => v[0] && setThemePref(v[0] as ThemePreference)}
      />
      <View style={styles.guestLinks}>
        <PillButton
          label="Privacy"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/legal/privacy')}
        />
        <PillButton
          label="Terms"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/legal/terms')}
        />
        <PillButton
          label="Contact us"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/legal/contact')}
        />
      </View>
      <PillButton
        label="Leave guest mode"
        size="sm"
        variant="ghost"
        iconLeft={LogOut}
        onPress={() => {
          useKeptStore.setState({ list: [] });
          tabStore()?.removeItem(GUEST_KEY);
          useDraft.getState().clear();
          useGuest.getState().leave();
        }}
        style={styles.guestOut}
      />
    </Screen>
  );
}

function Mine() {
  const toast = useToast();
  const { profile, session } = useAuth();
  const update = useUpdateProfile();
  const { go } = useLocalSearchParams<{ go?: string }>();
  const [picturing, setPicturing] = useState(false);
  // From the shortcut on the tab itself.
  if (go === 'picture' && !picturing) setPicturing(true);
  const places = usePlaces();
  const hearts = useMyHearts();
  const visits = useMyVisits();
  const friends = useFriends();
  const plans = usePlans();
  const activity = useMyActivity();
  const tracked = activity.data?.size ?? 0;
  const themePref = useThemePreference((st) => st.preference);
  const setThemePref = useThemePreference((st) => st.set);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.displayName ?? '');
  const { cardProps } = usePlaceCards();
  const listings = useListings();
  const friendsIn = useFriendsInterested();
  const [now] = useState(() => Date.now());

  if (!profile) return null;
  const joined = (plans.data ?? []).filter((p) => p.isCreator || p.myResponse === 'yes').length;
  const friendCount = friends.data?.friends.length ?? 0;
  const likes = profile.interests.length + profile.customInterests.length;
  const byId = new Map((places.data ?? []).map((p) => [p.id, p]));
  const hearted = [...(hearts.data ?? [])].map((id) => byId.get(id)).filter((p): p is Place => !!p);
  const visited = [...(visits.data ?? [])]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .map(([id, on]) => ({ place: byId.get(id), on }))
    .filter((v): v is { place: Place; on: string } => !!v.place);
  // Listings you hearted or saved, newest first, with their photos.
  const interested = (listings.data ?? []).filter((l) => {
    const st = activity.data?.get(l.id)?.state;
    return st === 'interested' || st === 'saved';
  });

  function saveName() {
    update.mutate(
      { displayName: name.trim() },
      {
        onSuccess: () => {
          setEditing(false);
          toast('Name updated');
        },
        onError: (e) => toast(errorMessage(e)),
      },
    );
  }

  async function signOut() {
    if (
      !(await confirm('Sign out?', 'You can sign back in with your email any time.', {
        confirmLabel: 'Sign out',
      }))
    )
      return;
    backend.auth.signOut().catch((e: unknown) => toast(errorMessage(e)));
  }

  async function deleteAccount() {
    const ok = await confirm(
      'Delete your account?',
      'This permanently deletes your profile, hearts, visits, friends, groups and the plans you created. Your name on other people’s plans becomes "Former member". This cannot be undone.',
      { confirmLabel: 'Delete everything', destructive: true },
    );
    if (!ok) return;
    try {
      await backend.auth.deleteAccount();
      toast('Your account has been deleted');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <Screen barTitle="Profile">
      <Overline parts={['Profile', session?.email]} />
      {picturing ? (
        <PictureSheet
          profile={profile}
          visible
          onClose={() => {
            router.setParams({ go: undefined });
            setPicturing(false);
          }}
        />
      ) : null}
      <View style={styles.stack}>
        <ProfileHero
          id={profile.id}
          name={profile.displayName}
          username={profile.username}
          url={profile.avatarUrl}
          onPicture={() => setPicturing(true)}
          stats={[
            {
              value: joined,
              label: joined === 1 ? 'Plan' : 'Plans',
              onPress: () => router.push('/plans'),
            },
            { value: hearted.length, label: hearted.length === 1 ? 'Heart' : 'Hearts' },
            {
              value: friendCount,
              label: friendCount === 1 ? 'Friend' : 'Friends',
              onPress: () => router.push('/friends'),
            },
          ]}
          likes={[...profile.interests.map(interestLabel), ...profile.customInterests]}
        >
          {editing ? (
            <View style={[styles.gap, styles.editName]}>
              <TextField
                label="Display name"
                value={name}
                onChangeText={setName}
                maxLength={30}
                autoFocus
              />
              <View style={styles.row}>
                <PillButton
                  label="Save"
                  size="sm"
                  variant="signal"
                  onPress={saveName}
                  loading={update.isPending}
                />
                <PillButton
                  label="Cancel"
                  size="sm"
                  variant="ghost"
                  onPress={() => setEditing(false)}
                />
              </View>
            </View>
          ) : (
            <PillButton
              label="Edit name"
              size="sm"
              variant="ghost"
              iconLeft={Pencil}
              onPress={() => setEditing(true)}
              style={styles.centre}
            />
          )}
        </ProfileHero>

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            {`My hearts (${hearted.length})`}
          </Text>
          {hearted.length ? (
            <ResponsiveGrid>
              {hearted.map((p) => (
                <PlaceTile key={p.id} {...cardProps(p)} />
              ))}
            </ResponsiveGrid>
          ) : (
            <Text tone="secondary">Heart places in Places and they will show up here.</Text>
          )}
        </Card>

        {interested.length ? (
          <Card variant="paper" contentStyle={styles.gap}>
            <Text variant="h3" accessibilityRole="header">
              {`Hearted events (${interested.length})`}
            </Text>
            <ResponsiveGrid>
              {interested.map((l) => (
                <ListingTile
                  key={l.id}
                  item={l}
                  now={now}
                  friends={friendsIn.data?.get(l.id) ?? []}
                  onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
                />
              ))}
            </ResponsiveGrid>
          </Card>
        ) : null}

        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            Your things
          </Text>
          <LinkRow
            icon={Heart}
            label="What I like"
            caption={
              likes
                ? `${likes} ${likes === 1 ? 'interest' : 'interests'} picked`
                : 'Pick a few and Explore starts with them'
            }
            onPress={() =>
              router.push({ pathname: '/onboarding/interests', params: { edit: '1' } })
            }
          />
          <LinkRow
            icon={EyeOff}
            label="Not for me"
            caption="What you hid, with a way back. Only you see it"
            onPress={() => router.push('/settings/not-for-me')}
          />
          <LinkRow
            icon={Lock}
            label="Your details"
            caption="Birth year, gender and area. Only you see them"
            onPress={() => router.push('/settings/details')}
          />
          <LinkRow
            icon={Bookmark}
            label="My activity"
            caption={
              tracked
                ? `${tracked} saved or tracked · deadlines and reminders`
                : 'Saved, hearted, registered, deadlines and reminders'
            }
            onPress={() => router.push('/activity')}
          />
          <LinkRow
            icon={Plus}
            label="Post an event or a place"
            caption="Share what you are running; see what you have posted"
            onPress={() => router.push('/listing/new')}
          />
          <LinkRow
            icon={MapPin}
            label="Places and third spaces"
            caption="Cafes, parks and study spots; add one that is missing"
            onPress={() => router.push('/places')}
          />
          {FEATURES.organisations ? (
            <LinkRow
              icon={Building2}
              label="Your organisation"
              caption="Register a club or group to post under its name"
              onPress={() => router.push('/organisation')}
            />
          ) : null}
        </Card>

        <TeamRow />

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Who sees my hearts
          </Text>
          <ChipGroup
            options={VISIBILITY}
            selected={[profile.heartsVisibility]}
            multiple={false}
            accessibilityLabel="Who sees my hearts"
            onChange={(v) => {
              const next = v[0] as HeartsVisibility | undefined;
              if (!next || next === profile.heartsVisibility) return;
              update.mutate(
                { heartsVisibility: next },
                {
                  onSuccess: () =>
                    toast(
                      next === 'private'
                        ? 'Your hearts are now private'
                        : 'Friends can see your hearts',
                    ),
                  onError: (e) => toast(errorMessage(e)),
                },
              );
            }}
          />
          <Text variant="caption" tone="secondary">
            {profile.heartsVisibility === 'private'
              ? 'Only you see your hearts and visits. Friends won’t see overlap with you.'
              : 'Your accepted friends see what you heart and visit. No one else does.'}
          </Text>
        </Card>

        {visited.length ? (
          <Card variant="paper" contentStyle={styles.gap}>
            <Text variant="h3" accessibilityRole="header">
              Visited
            </Text>
            {visited.map(({ place, on }) => (
              <LinkRow
                key={place.id}
                label={place.name}
                caption={on}
                onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
              />
            ))}
          </Card>
        ) : null}

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Appearance
          </Text>
          <ChipGroup
            options={APPEARANCE}
            selected={[themePref]}
            multiple={false}
            accessibilityLabel="Appearance"
            onChange={(v) => {
              const next = v[0] as ThemePreference | undefined;
              if (next) setThemePref(next);
            }}
          />
        </Card>

        <Card variant="paper" contentStyle={styles.gapSm}>
          <LinkRow
            icon={Lock}
            label="Privacy centre"
            caption="What we store, who sees it, your controls"
            onPress={() => router.push('/settings/privacy')}
          />
          <LinkRow
            icon={Ban}
            label="Blocked people"
            onPress={() => router.push('/settings/blocked')}
          />
          <LinkRow
            icon={Shield}
            label="Privacy Policy"
            onPress={() => router.push('/legal/privacy')}
          />
          <LinkRow
            icon={FileText}
            label="Terms of Use"
            onPress={() => router.push('/legal/terms')}
          />
          <LinkRow
            icon={MessageCircle}
            label="Contact us"
            caption="Report harm, ask about your data, or say hello"
            onPress={() => router.push('/legal/contact')}
          />
          <LinkRow
            icon={FileText}
            label="Credits"
            caption="Where our map and place data comes from"
            onPress={() => router.push('/legal/credits')}
          />
          <LinkRow icon={LogOut} label="Sign out" onPress={signOut} />
        </Card>

        <DemoBanner compact />

        <PillButton
          label="Delete account"
          variant="ghost"
          iconLeft={Trash2}
          onPress={deleteAccount}
          style={styles.start}
        />
        <Text variant="caption" tone="secondary">
          Version {Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
      </View>
    </Screen>
  );
}

/** The way into the weekly review. Only the Hangoutz team ever sees it. */
function TeamRow() {
  const allowed = useRadarAllowed(backend.mode !== 'demo');
  if (!allowed.data) return null;
  return (
    <Card variant="paper">
      <LinkRow
        icon={Compass}
        label="Weekly review"
        caption="New finds waiting for you. About ten minutes."
        onPress={() => router.push('/radar')}
      />
    </Card>
  );
}

function LinkRow({
  icon: Icon,
  label,
  caption,
  onPress,
}: {
  icon?: LucideIcon;
  label: string;
  caption?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.link}
    >
      {Icon ? <Icon size={20} color={palette.signal} strokeWidth={1.75} /> : null}
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" tone="secondary">
            {caption}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={18} color={palette.mutedInk} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  guest: { gap: space.md },
  guestLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  guestOut: { alignSelf: 'flex-start' },
  pencil: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.signal,
    borderWidth: 2,
    borderColor: palette.ink2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stack: { gap: space.sm, marginTop: space.xs },
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.xs },
  heartRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36 },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  start: { alignSelf: 'flex-start' },
  editName: { alignSelf: 'stretch' },
  centre: { alignSelf: 'center' },
});
