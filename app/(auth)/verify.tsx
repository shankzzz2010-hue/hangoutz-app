import { firstIssue, otpSchemaFor } from '@kaki/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import { Card, PillButton, Screen, ScreenHeader, Text, TextField, useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { backend, DEMO_CODE, isDemo } from '@/lib/backend';
import { AUTH_CODE_LENGTH } from '@/lib/config';

import { space } from '@/theme';

/** Demo mode's code is always 6 digits. */
const CODE = isDemo ? 6 : AUTH_CODE_LENGTH;

const RESEND_SECONDS = 30;

export default function Verify() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(value = code) {
    const parsed = otpSchemaFor(CODE).safeParse(value);
    if (!parsed.success) return setError(firstIssue(parsed.error));
    setError(null);
    setBusy(true);
    try {
      // On success the auth state changes and the router moves on by itself (root guards).
      await backend.auth.verifyCode(email, parsed.data);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  async function resend() {
    try {
      await backend.auth.sendCode(email);
      setWait(RESEND_SECONDS);
      toast('New code sent');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <ScreenHeader
          title="Check your inbox"
          overline={['Sign in', 'Step 2 of 3']}
          fallback="/sign-in"
        />
        <Card variant="paper" contentStyle={styles.card}>
          <Text tone="secondary">
            We sent a {CODE}-digit code to <Text variant="bodyStrong">{email || 'your email'}</Text>
            . It expires in 10 minutes.
          </Text>
          {Platform.OS === 'web' && !isDemo ? (
            <Text variant="caption" tone="secondary">
              If the email has a sign-in link instead, open it in this browser and you are in.
            </Text>
          ) : null}
          {isDemo ? (
            <Text variant="caption" tone="accent">
              Demo mode: use {DEMO_CODE}.
            </Text>
          ) : null}
          <TextField
            label={`${CODE}-digit code`}
            size="lg"
            value={code}
            onChangeText={(t) => {
              const digits = t.replace(/\D/g, '').slice(0, CODE);
              setCode(digits);
              if (digits.length === CODE) void submit(digits);
            }}
            error={error}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={CODE}
            autoFocus
          />
          <PillButton label="Verify" loading={busy} onPress={() => submit()} fullWidth size="lg" />
          <PillButton
            label={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
            variant="ghost"
            disabled={wait > 0}
            onPress={resend}
            fullWidth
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
