import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  Card,
  PageContainer,
  Pencil,
  PillButton,
  Screen,
  Sparkles,
  Text,
  UserPlus,
  WandSparkles,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { WeatherCard } from '@/features/home/WeatherCard';
import { TellUsCard } from '@/features/interests/TellUsCard';
import { planDashboard } from '@/features/plans/lifecycle';
import { InviteCard } from '@/features/social/InviteCard';
import { pendingInvite } from '@/features/social/pendingInvite';
import { useFriends, usePlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { layout, palette, radius, space, useTheme } from '@/theme';

/**
 * Home is for planning (ADR-064, ADR-077): the greeting, the planner beside the weather, your
 * friends and invitations in real numbers, and the invite card. What friends are asking lives in
 * Plans and in chats.
 */
export default function Home() {
  const { profile } = useAuth();
  const now = useNow();
  const friends = useFriends();
  const plans = usePlans();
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
        <Text variant="h1" accessibilityRole="header">
          {first ? `Hi ${first}` : 'Hangoutz'}
        </Text>

        <View style={styles.gap}>
          <View style={styles.head}>
            <WandSparkles size={20} color={palette.signal} />
            <Text variant="h2" accessibilityRole="header">
              Let’s plan your day
            </Text>
          </View>
          <View style={styles.doors}>
            <Describe />
            <WeatherCard />
          </View>
          <SurpriseMe />
        </View>

        {profile && !profile.interests.length && !profile.customInterests.length ? (
          <TellUsCard />
        ) : null}

        {invite ? <PendingInvite username={invite} onDone={() => setInvite(null)} /> : null}

        {/* Overview, real numbers only. */}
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

        {profile ? (
          <InviteCard username={profile.username} compact={friendList.length > 0} />
        ) : null}
      </PageContainer>
    </Screen>
  );
}

/** Home is for planning: one way in (ADR-071). */
function Describe() {
  return (
    <Pressable
      onPress={() => router.push('/plan/ai')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.door, pressed && styles.pressed]}
    >
      <View style={styles.doorIcon}>
        <Pencil size={24} color={palette.white} />
      </View>
      <Text variant="h2" tone="white">
        Describe your day
      </Text>
      <Text tone="white" style={styles.flex}>
        A run, lunch, a movie: add what you want, or just a feeling. We find real places close
        together and the way there for everyone.
      </Text>
      <ArrowRight size={24} color={palette.white} />
    </Pressable>
  );
}

function SurpriseMe() {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/surprise')}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.surprise,
        { backgroundColor: theme.colors.raised, borderColor: palette.gold },
        pressed && styles.pressed,
      ]}
    >
      <Sparkles size={24} color={theme.dark ? palette.goldOnDark : palette.goldText} />
      <View style={styles.flex}>
        <Text variant="h3">Surprise me</Text>
        <Text variant="caption" tone="secondary">
          Spin the wheel. Only the most unusual places we know are on it.
        </Text>
      </View>
      <ArrowRight size={20} color={theme.colors.onBackground} />
    </Pressable>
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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.stat,
        {
          backgroundColor: theme.colors.raised,
          borderColor: highlight ? palette.signal : theme.colors.line,
        },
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
    </Pressable>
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
  page: { gap: space.xl, paddingTop: space.lg, paddingBottom: space.huge },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  door: {
    flexGrow: 1,
    flexBasis: 300,
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.card,
    backgroundColor: palette.ink2,
  },
  doorIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  surprise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1.5,
  },
  pressed: { opacity: 0.9 },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', gap: space.xs },
  stat: {
    flex: 1,
    minHeight: layout.minTouch * 2,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.sm,
    gap: 2,
  },
});
