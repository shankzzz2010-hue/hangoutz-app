import { displayNameSchema, firstIssue, usernameSchema } from '@kaki/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import {
  ArrowRight,
  Card,
  CircleCheck,
  LogOut,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  X,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useSetProfile } from '@/features/auth/AuthProvider';
import {
  BasicsForm,
  BASICS_PROMISE,
  EMPTY_BASICS,
  readBasics,
} from '@/features/profile/BasicsForm';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { backend } from '@/lib/backend';
import { palette, space } from '@/theme';

type Availability = 'idle' | 'checking' | 'free' | 'taken' | 'invalid';

export default function Username() {
  const setProfile = useSetProfile();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [basics, setBasics] = useState(EMPTY_BASICS);
  const [yearError, setYearError] = useState<string | null>(null);
  // Result of the last server check, for the name it was made for.
  const [checked, setChecked] = useState<{ name: string; free: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const parsedName = usernameSchema.safeParse(username);
  const candidate = parsedName.success ? parsedName.data : null;
  const availability: Availability = !username
    ? 'idle'
    : !candidate
      ? 'invalid'
      : checked?.name === candidate
        ? checked.free
          ? 'free'
          : 'taken'
        : 'checking';

  // Live availability, debounced so we ask once the user pauses typing.
  useEffect(() => {
    if (!candidate) return;
    let alive = true;
    const t = setTimeout(() => {
      backend.profiles
        .usernameAvailable(candidate)
        .then((free) => alive && setChecked({ name: candidate, free }))
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [candidate]);

  async function submit() {
    const u = usernameSchema.safeParse(username);
    if (!u.success) return setError(firstIssue(u.error));
    const d = displayNameSchema.safeParse(displayName);
    if (!d.success) return setError(firstIssue(d.error));
    if (availability === 'taken') return setError('That username is taken');
    const mine = readBasics(basics, true);
    if (typeof mine === 'string') {
      setYearError(mine);
      return setError(mine);
    }
    setError(null);
    setBusy(true);
    try {
      const profile = await backend.profiles.create({
        username: u.data,
        displayName: d.data,
        ...mine,
      });
      await onboardingFlag.set();
      setProfile(profile); // the root guard now opens the app
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  const usernameHint =
    availability === 'taken'
      ? 'Taken. Try another.'
      : availability === 'invalid'
        ? '3 to 20 characters: lowercase letters, numbers and _'
        : availability === 'free'
          ? 'Available'
          : 'Friends find you by this exact name. You can share it later.';

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <ScreenHeader
          title="First, about you"
          overline={['Welcome', 'Step 1 of 2']}
          back={false}
          right={
            <PillButton
              label="Sign out"
              size="sm"
              variant="ghost"
              iconLeft={LogOut}
              onPress={() => void backend.auth.signOut()}
            />
          }
        />
        <Card variant="paper" contentStyle={styles.card}>
          <TextField
            label="Username"
            value={username}
            onChangeText={(t) => setUsername(t.toLowerCase().replace(/\s/g, ''))}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            hint={availability === 'taken' || availability === 'invalid' ? undefined : usernameHint}
            error={availability === 'taken' || availability === 'invalid' ? usernameHint : null}
            trailing={
              availability === 'checking' ? (
                <ActivityIndicator color={palette.mutedInk} accessibilityLabel="Checking" />
              ) : availability === 'free' ? (
                <CircleCheck color={palette.success} size={22} accessibilityLabel="Available" />
              ) : availability === 'taken' ? (
                <X color={palette.signal} size={22} accessibilityLabel="Taken" />
              ) : null
            }
          />
          <TextField
            label="Name"
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="What friends call you"
            maxLength={30}
            hint="Shown to friends and on plans you answer."
          />
          <BasicsForm
            value={basics}
            onChange={(b) => {
              setBasics(b);
              setYearError(null);
              setError(null);
            }}
            yearRequired
            error={yearError}
          />
          <Text variant="caption" tone="secondary">
            {BASICS_PROMISE}
          </Text>
          {error && error !== yearError ? (
            <Text tone="accent" variant="caption" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <PillButton
            label="Continue"
            iconRight={ArrowRight}
            onPress={submit}
            loading={busy}
            disabled={availability === 'taken' || availability === 'invalid'}
            fullWidth
            size="lg"
          />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: space.md },
});
