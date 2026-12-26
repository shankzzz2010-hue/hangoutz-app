import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChipGroup,
  errorMessage,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { CONTACT_EMAIL } from '@/features/legal/operator';
import { backend, type ContactAbout } from '@/lib/backend';
import { space } from '@/theme';

const ABOUT: { value: ContactAbout; label: string; ask: string }[] = [
  {
    value: 'harm',
    label: 'Something harmful',
    ask: 'What is it, where is it, and how does it affect you? We look at these first and aim to act within 24 hours. In danger now? Call 999.',
  },
  {
    value: 'privacy',
    label: 'My personal data',
    ask: 'Ask what we hold, to correct it, to delete it, or to take back a yes. This goes to our Data Protection Officer, who answers within 30 days.',
  },
  {
    value: 'copyright',
    label: 'My work was used',
    ask: 'Say which photo or text is yours, where you saw it, and that you own it or act for the owner. We take it down while we check.',
  },
  { value: 'other', label: 'Something else', ask: 'Tell us what is on your mind.' },
];

/** Writing to us, with or without an account (ADR-079). */
export default function Contact() {
  const toast = useToast();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ about?: string }>();
  const [about, setAbout] = useState<ContactAbout>(
    ABOUT.find((a) => a.value === params.about)?.value ?? 'harm',
  );
  const [body, setBody] = useState('');
  const [email, setEmail] = useState(session?.email ?? '');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ok = body.trim().length >= 10 && /^\S+@\S+\.\S+$/.test(email.trim());

  async function send() {
    setBusy(true);
    try {
      await backend.contact.send({
        about,
        body: body.trim(),
        replyTo: email.trim(),
        link: link.trim() || null,
      });
      setSent(true);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.page}>
        <ScreenHeader title="Contact us" fallback="/" />
        {sent ? (
          <Card variant="paper" contentStyle={styles.gap}>
            <Text variant="h3" role="status">
              We have it. Thank you.
            </Text>
            <Text tone="secondary">{`We will answer at ${email.trim()}.`}</Text>
          </Card>
        ) : (
          <Card variant="paper" contentStyle={styles.gap}>
            <ChipGroup
              options={ABOUT.map((a) => ({ value: a.value, label: a.label }))}
              selected={[about]}
              multiple={false}
              wrap
              accessibilityLabel="What it is about"
              onChange={(v) => v[0] && setAbout(v[0] as ContactAbout)}
            />
            <Text tone="secondary">{ABOUT.find((a) => a.value === about)!.ask}</Text>
            <TextField
              label="Your message"
              value={body}
              onChangeText={setBody}
              multiline
              numberOfLines={5}
              maxLength={4000}
            />
            <TextField
              label="Link or name of the page (optional)"
              value={link}
              onChangeText={setLink}
              autoCapitalize="none"
              maxLength={500}
            />
            <TextField
              label="Your email, so we can answer"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              inputMode="email"
              maxLength={200}
            />
            <PillButton
              label={busy ? 'Sending…' : 'Send'}
              variant="signal"
              onPress={() => void send()}
              disabled={busy || !ok}
            />
            <Text variant="caption" tone="secondary">
              {`Only our team reads this. We use your email to answer you and for nothing else, and delete the message a year after it is dealt with.${CONTACT_EMAIL ? ` You can also write to ${CONTACT_EMAIL}.` : ''}`}
            </Text>
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  gap: { gap: space.sm },
});
