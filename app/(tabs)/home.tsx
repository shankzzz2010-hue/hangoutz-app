import { dailyFind, sgDay } from '@kaki/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  Dices,
  Avatar,
  CalendarPlus,
  Card,
  Compass,
  LiveBadge,
  MapIcon,
  PageContainer,
  Pencil,
  PillButton,
  PressableScale,
  Screen,
  Sparkles,
  SurfaceContext,
  Text,
  UserPlus,
  Users,
  WandSparkles,
  type LucideIcon,
} from '@/components';
import { disc, heroSurface, lift, redGlow, surfaceStyle } from '@/components/glass';
import { useAuth } from '@/features/auth/AuthProvider';
import { GuestNote, TryPersonal } from '@/features/auth/GuestCards';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { Flow, FlowPiece, useFlowBox, useNarrow } from '@/features/home/Flow';
import { Skyline } from '@/features/home/Skyline';
import { StatusButton } from '@/features/home/StatusButton';
import { WeatherCard } from '@/features/home/WeatherCard';
import { TellUsCard } from '@/features/interests/TellUsCard';
import { planDashboard } from '@/features/plans/lifecycle';
import { InviteCard } from '@/features/social/InviteCard';
import { pendingInvite } from '@/features/social/pendingInvite';
import type { Person } from '@/lib/backend';
import { useFriendNotes, useFriends, usePlaces, usePlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { layout, palette, radius, space, useTheme } from '@/theme';

/**
 * Home is for planning (ADR-064, ADR-077): the greeting, the planner beside the weather, your
 * friends and invitations in real numbers, and the invite card. What friends are asking lives in
 * Plans and in chats.
 */
export default function Home() {
  const { profile, status } = useAuth();
  const guest = status === 'guest';
  const now = useNow();
  const friends = useFriends();
  const plans = usePlans();
  const small = useNarrow();
  const [invite, setInvite] = useState<string | null>(null);

  useEffect(() => {
    void pendingInvite.get().then(setInvite);
    // A brand-new account picks what it likes next, then lands on Explore.
    void onboardingFlag.isSet().then((on) => {
      if (on) router.push('/onboarding/interests');
    });
  }, []);

  const friendList = friends.data?.friends ?? [];
  const incoming = friends.data?.incoming.length ?? 0;
  const board = plans.data ? planDashboard(plans.data, now) : null;
  const invitations = board?.invitations.length ?? 0;
  const first = profile?.displayName.split(' ')[0] ?? '';

  return (
    <Screen bleed barTitle="Home">
      <PageContainer style={styles.page}>
        <View style={styles.hello}>
          <View style={styles.flex}>
            <Text variant="display" accessibilityRole="header" numberOfLines={2}>
              {first || 'Hangoutz'}
            </Text>
            <Text tone="secondary" style={styles.motto}>
              Discover. Plan. Hang out.
            </Text>
          </View>
          {guest ? null : <StatusButton />}
        </View>

        {guest ? <GuestNote /> : <LiveFriends friends={friendList} now={now} />}

        <View style={styles.gap}>
          <View style={styles.head}>
            <WandSparkles size={20} color={palette.signal} />
            <Text variant="h2" accessibilityRole="header">
              Let’s plan your day
            </Text>
          </View>
          <Flow style={small ? styles.doorsSmall : styles.doors}>
            <Door
              to="/plan/sidequest"
              icon={Dices}
              title="Give me a sidequest"
              body="Bored? Say a vibe and how long you have. Get up to 50 places that fit, on a map too."
              short="Say a vibe. We find the places."
              go="Go"
            />
            <Door
              to="/plan/ai"
              icon={Pencil}
              title="Describe your day"
              body="A run, lunch, a movie: add what you want. We find real places and the way there."
              short="A run, lunch, a movie. We plan it."
              go="Start"
            />
            <WeatherCard />
          </Flow>
          <Quick />
        </View>
      </PageContainer>

      <Skyline />

      <PageContainer style={styles.rest}>
        <SurpriseMe />

        <TodaysFind now={now} />

        {guest ? <TryPersonal /> : null}

        {profile && !profile.interests.length && !profile.customInterests.length ? (
          <TellUsCard />
        ) : null}

        {invite ? <PendingInvite username={invite} onDone={() => setInvite(null)} /> : null}

        {/* Overview, real numbers only. A guest has none. */}
        {guest ? null : (
          <View style={styles.stats}>
            <Stat
              label={friendList.length === 1 ? 'friend' : 'friends'}
              value={friendList.length}
              extra={incoming ? `${incoming} new request${incoming === 1 ? '' : 's'}` : null}
              onPress={() => router.push('/friends')}
            />
            <Stat
              label={invitations === 1 ? 'invitation' : 'invitations'}
              value={invitations}
              highlight={invitations > 0}
              onPress={() => router.push('/plans')}
            />
          </View>
        )}

        {profile ? (
          <InviteCard username={profile.username} compact={friendList.length > 0} />
        ) : null}
      </PageContainer>
    </Screen>
  );
}

/** The two ways to plan (ADR-071, ADR-087), the same card twice, on the curve that ends at the weather. */
function Door(props: {
  to: '/plan/ai' | '/plan/sidequest';
  icon: LucideIcon;
  title: string;
  body: string;
  /** The same, for a card a third of a phone wide. */
  short: string;
  go: string;
}) {
  const { box, onLayout } = useFlowBox();
  const { dark, colors } = useTheme();
  const small = useNarrow();
  const look = disc(dark);
  const Icon = props.icon;
  return (
    <SurfaceContext value={dark ? 'dark' : 'light'}>
      <View
        {...lift}
        onLayout={onLayout}
        style={[heroSurface(dark), styles.door, small && styles.third]}
      >
        {dark ? <FlowPiece box={box} /> : null}
        <PressableScale
          onPress={() => router.push(props.to)}
          accessibilityRole="button"
          style={[styles.doorIn, small && styles.doorSmall]}
        >
          <View style={[styles.doorIcon, { backgroundColor: look.backgroundColor }]}>
            <Icon size={small ? 21 : 24} color={look.icon} />
          </View>
          <Text variant={small ? 'h3' : 'h2'} style={small && styles.titleSmall}>
            {props.title}
          </Text>
          <Text
            variant={small ? 'caption' : 'body'}
            style={[styles.grow, { color: colors.onBackground }]}
          >
            {small ? props.short : props.body}
          </Text>
          <View style={[styles.go, small && styles.goSmall]}>
            <Text variant="bodyStrong" tone="white">
              {props.go}
            </Text>
            <ArrowRight size={small ? 16 : 18} color={palette.white} />
          </View>
        </PressableScale>
      </View>
    </SurfaceContext>
  );
}

const QUICK = [
  { label: 'New plan', icon: CalendarPlus, to: '/plan/ai' },
  { label: 'Explore', icon: Compass, to: '/ideas' },
  { label: 'Friends', icon: Users, to: '/community' },
  { label: 'Map', icon: MapIcon, to: '/ideas?go=map' },
] as const;
function Quick() {
  const theme = useTheme();
  return (
    <View style={styles.stats}>
      {QUICK.map(({ label, icon: Icon, to }) => (
        <PressableScale
          key={label}
          {...lift}
          onPress={() => router.push(to)}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[surfaceStyle(theme.dark), styles.quick]}
        >
          <View
            style={[
              styles.quickIcon,
              { backgroundColor: theme.dark ? 'rgba(255,90,97,0.14)' : palette.blush },
            ]}
          >
            <Icon size={22} color={theme.dark ? palette.signalOnDark : palette.signalText} />
          </View>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.quickLabel}>
            {label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

/** Friends who said "Going now" in the last three hours. They wrote it; nothing here watches anyone. */
function LiveFriends({ friends, now }: { friends: readonly Person[]; now: number }) {
  const theme = useTheme();
  const notes = useFriendNotes();
  const live = (notes.data ?? [])
    .filter((n) => n.kind === 'going' && Date.parse(n.expiresAt) > now)
    .flatMap((n) => {
      const who = friends.find((f) => f.id === n.userId);
      return who ? [{ n, who }] : [];
    });
  if (!live.length) return null;
  return (
    <View style={styles.gapSm}>
      {live.slice(0, 3).map(({ n, who }) => (
        <PressableScale
          key={n.userId}
          {...lift}
          onPress={() => router.push({ pathname: '/person/[id]', params: { id: who.id } })}
          accessibilityRole="button"
          style={[surfaceStyle(theme.dark), styles.live]}
        >
          <Avatar name={who.displayName} url={who.avatarUrl} seed={who.id} size={40} />
          <Text style={styles.flex} numberOfLines={2}>
            <Text variant="bodyStrong">{who.displayName.split(' ')[0]}</Text>
            {`  ${n.body || 'is out now'}`}
          </Text>
          <View style={styles.badge}>
            <LiveBadge />
          </View>
        </PressableScale>
      ))}
    </View>
  );
}

/**
 * A place with a real photo of itself, a new one at midnight, the same for everyone. The date picks
 * it (dailyFind), and a place joins by itself once it has a photo, so nobody ever updates this.
 */
const FINDS = new Set(['outdoor', 'museum', 'hawker', 'sport', 'other']);
function TodaysFind({ now }: { now: number }) {
  const places = usePlaces();
  const day = sgDay(now);
  // One whose photo will not load today gives way to another.
  const [broken, setBroken] = useState<readonly string[]>([]);
  const p = useMemo(
    () =>
      dailyFind(
        (places.data ?? []).filter(
          (x) =>
            x.photoUrl &&
            !x.photoRepresentative &&
            FINDS.has(x.category) &&
            // Anyone may see Home.
            !/casino/i.test(x.name) &&
            !broken.includes(x.id),
        ),
        day,
      ),
    [places.data, day, broken],
  );
  if (!p) return null;
  return (
    <View style={styles.gap}>
      <View style={styles.between}>
        <Text variant="h2" accessibilityRole="header">
          Today’s find
        </Text>
        <PillButton
          label="See more"
          accessibilityLabel="See more places in Explore"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/ideas')}
        />
      </View>
      <Card
        variant="photo"
        source={p.photoUrl}
        onImageError={() => setBroken((b) => [...b, p.id])}
        minHeight={260}
        onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id } })}
        accessibilityLabel={`${p.name}, ${p.area}`}
        accessibilityHint="Opens the place"
      >
        <Text variant="h1" tone="white" numberOfLines={2}>
          {p.name}
        </Text>
        <View style={styles.between}>
          <Text tone="white" style={styles.flex} numberOfLines={1}>
            {p.area}
          </Text>
          <View style={styles.round}>
            <ArrowRight size={20} color={palette.white} />
          </View>
        </View>
      </Card>
    </View>
  );
}

function SurpriseMe() {
  const theme = useTheme();
  return (
    <PressableScale
      {...lift}
      onPress={() => router.push('/surprise')}
      accessibilityRole="button"
      style={[surfaceStyle(theme.dark), styles.surprise]}
    >
      <Sparkles size={24} color={theme.dark ? palette.goldOnDark : palette.goldText} />
      <View style={styles.flex}>
        <Text variant="h3">Surprise me</Text>
        <Text variant="caption" tone="secondary">
          Spin the wheel. Only the most unusual places we know are on it.
        </Text>
      </View>
      <ArrowRight size={20} color={theme.colors.onBackground} />
    </PressableScale>
  );
}

function Stat({
  label,
  value,
  extra,
  highlight,
  onPress,
}: {
  label: string;
  value: number;
  extra?: string | null;
  highlight?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      {...lift}
      onPress={onPress}
      accessibilityRole="button"
      style={[
        surfaceStyle(theme.dark),
        styles.stat,
        highlight ? { borderColor: palette.signal } : null,
      ]}
    >
      <Text variant="h2">{String(value)}</Text>
      <Text variant="caption" tone="secondary" numberOfLines={2}>
        {label}
      </Text>
      {extra ? (
        <Text variant="caption" tone="accent" numberOfLines={1}>
          {extra}
        </Text>
      ) : null}
    </PressableScale>
  );
}

function PendingInvite({ username, onDone }: { username: string; onDone: () => void }) {
  return (
    <Card variant="ink" contentStyle={styles.gapSm}>
      <Text variant="h3">{`You opened an invite from @${username}`}</Text>
      <Text tone="secondary">Send them a friend request? Nothing is shared until they accept.</Text>
      <View style={styles.row}>
        <PillButton
          label="See invite"
          size="sm"
          variant="signal"
          iconLeft={UserPlus}
          onPress={() => {
            onDone();
            router.push({ pathname: '/add/[username]', params: { username } });
          }}
        />
        <PillButton
          label="Dismiss"
          size="sm"
          variant="ghost"
          onPress={() => {
            void pendingInvite.clear();
            onDone();
          }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.xl, paddingTop: space.lg },
  rest: { gap: space.xl, paddingTop: space.md, paddingBottom: space.huge },
  hello: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  doorsSmall: { flexDirection: 'row', gap: space.xs },
  doors: { flexDirection: 'row', gap: space.sm },
  door: { flex: 1.2, borderRadius: radius.card, overflow: 'hidden' },
  third: { flex: 1.12, minWidth: 0 },
  doorIn: { flexGrow: 1, gap: space.sm, padding: space.lg },
  doorSmall: { gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.md },
  titleSmall: { fontSize: 17, lineHeight: 20 },
  goSmall: { height: 40, paddingHorizontal: 14, gap: 6 },
  quickLabel: { fontSize: 14, lineHeight: 18 },
  doorIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  surprise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    borderColor: 'rgba(240,199,102,0.45)',
  },
  motto: { marginTop: space.xxs },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: palette.signal,
    ...redGlow,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.signal,
    ...redGlow,
  },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.card,
  },
  badge: { alignSelf: 'center' },
  quick: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: space.sm,
    borderRadius: radius.card,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', gap: space.xs },
  stat: {
    flex: 1,
    minHeight: layout.minTouch * 2,
    borderRadius: radius.card,
    padding: space.sm,
    gap: 2,
  },
});
