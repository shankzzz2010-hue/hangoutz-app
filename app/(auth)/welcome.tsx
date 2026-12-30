import { Link, router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  LabelChipHeadline,
  Logo,
  PillButton,
  Screen,
  Text,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useGuest } from '@/features/auth/guestMode';
import { DemoBanner } from '@/features/auth/DemoBanner';
import { backend, DEMO_CODE, DEMO_TOUR_EMAIL, isDemo } from '@/lib/backend';
import { keys } from '@/lib/queries';
import { Skyline } from '@/features/home/Skyline';
import { layout, space, useTheme } from '@/theme';

const POINTS = [
  ['Decide', 'Places and events across Singapore, picked for your time, area and budget.'],
  ['Plan', 'A step-by-step plan in seconds. Swap or move any stop.'],
  ['Go together', 'Share it, let friends answer and agree, then make it happen.'],
] as const;

const hero = require('../../assets/images/placeholders/street.jpg') as number;

export default function Welcome() {
  const [entering, setEntering] = useState(false);
  const busy = useRef(false);
  const { dark } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  // Demo only: sign straight in as the sample user. The demo backend creates the profile in the
  // same step for this email, so the app goes straight home. Nothing leaves the device.
  async function exploreDemo() {
    if (busy.current) return;
    busy.current = true;
    setEntering(true);
    try {
      const session = await backend.auth.verifyCode(DEMO_TOUR_EMAIL, DEMO_CODE);
      const profile =
        (await backend.profiles.me()) ??
        (await backend.profiles.create({
          username: 'demo_you',
          displayName: 'You',
          birthYear: new Date().getFullYear() - 20,
          gender: null,
          homeArea: null,
        }));
      qc.setQueryData([...keys.profile, session.userId], profile);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      busy.current = false;
      setEntering(false);
    }
  }
  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.logo}>
        <Logo size={28} />
      </View>
      {dark ? (
        <LabelChipHeadline
          words={['Stop', 'wondering.', 'Start', 'planning.']}
          variant="h1"
          source={hero}
          height={420}
          rimLight="left"
        >
          <Text tone="white" variant="bodyStrong">
            Say what you feel like doing, how far you will travel and what you want to spend. Get a
            plan you can edit, share and decide on with friends.
          </Text>
        </LabelChipHeadline>
      ) : (
        <>
          <Text variant="display" accessibilityRole="header">
            Stop wondering. Start planning.
          </Text>
          <Text tone="secondary">
            Say what you feel like doing, how far you will travel and what you want to spend. Get a
            plan you can edit, share and decide on with friends.
          </Text>
          <View style={styles.sky}>
            <Skyline />
          </View>
        </>
      )}
      <View style={styles.points}>
        {POINTS.map(([title, body]) => (
          <View key={title} style={styles.point}>
            <Text variant="bodyStrong">{title}</Text>
            <Text tone="secondary">{body}</Text>
          </View>
        ))}
      </View>
      <DemoBanner />
      {isDemo ? (
        <PillButton
          label="Explore the demo"
          variant="signal"
          size="lg"
          fullWidth
          iconRight={ArrowRight}
          loading={entering}
          onPress={exploreDemo}
        />
      ) : null}
      <PillButton
        label="Get started"
        variant={isDemo ? 'ghost' : 'signal'}
        size="lg"
        fullWidth
        iconRight={ArrowRight}
        onPress={() => router.push('/sign-in')}
      />
      <PillButton
        label="Look round as a guest"
        variant="ghost"
        size="lg"
        fullWidth
        onPress={() => {
          useGuest.getState().enter();
          router.replace('/home');
        }}
      />
      <Text variant="caption" tone="secondary" align="center" style={styles.legal}>
        By continuing you agree to our{' '}
        <Link href="/legal/terms" style={styles.link}>
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/legal/privacy" style={styles.link}>
          Privacy Policy
        </Link>
        .
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  logo: { paddingVertical: space.xs },
  sky: { marginHorizontal: -layout.screenPadding, marginVertical: -space.sm },
  points: { gap: space.sm },
  point: { gap: 2 },
  legal: { marginTop: space.xs },
  link: { textDecorationLine: 'underline' },
});
