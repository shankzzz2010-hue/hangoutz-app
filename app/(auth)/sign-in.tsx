import { emailSchema, firstIssue } from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import {
  ArrowRight,
  Card,
  Mail,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { backend, isDemo } from '@/lib/backend';
import { AUTH_CODE_LENGTH } from '@/lib/config';
import { palette, space } from '@/theme';

/** Google sign-in runs on the real website only (not demo mode, not the phone apps yet). */
const GOOGLE = Platform.OS === 'web' && !isDemo;

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  async function submit() {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setError(firstIssue(parsed.error));
    setError(null);
    setBusy(true);
    try {
      await backend.auth.sendCode(parsed.data);
      router.push({ pathname: '/verify', params: { email: parsed.data } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <ScreenHeader
          title={GOOGLE ? 'Sign in' : "What's your email?"}
          overline={['Sign in', 'Step 1 of 3']}
          fallback="/welcome"
        />
        {GOOGLE ? (
          <Card variant="paper" contentStyle={styles.card}>
            <GoogleButton onError={setGoogleError} />
            {googleError ? (
              <Text variant="caption" tone="accent" accessibilityRole="alert">
                {googleError}
              </Text>
            ) : (
              <Text variant="caption" tone="secondary">
                Hangoutz only gets your name and email from Google.
              </Text>
            )}
          </Card>
        ) : null}
        {/* Email codes need a sending domain we do not have yet, so the website offers Google
            only. The phone apps keep email until Google sign-in is added there. */}
        {GOOGLE ? null : (
          <Card variant="paper" contentStyle={styles.card}>
            <Mail size={28} color={palette.signal} strokeWidth={1.75} />
            <Text tone="secondary">
              We will send you a {isDemo ? 6 : AUTH_CODE_LENGTH}-digit code. No passwords to
              remember.
              {isDemo ? ' In demo mode nothing is sent: the code is 123456.' : ''}
            </Text>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              error={error}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              inputMode="email"
              textContentType="emailAddress"
              returnKeyType="go"
              onSubmitEditing={submit}
              autoFocus={!GOOGLE}
            />
            <PillButton
              label="Send code"
              iconRight={ArrowRight}
              loading={busy}
              onPress={submit}
              fullWidth
              size="lg"
            />
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: space.md },
});
