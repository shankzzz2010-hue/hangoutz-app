import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking, StyleSheet } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { backend } from '@/lib/backend';
import { space } from '@/theme';

const ABOUT = {
  harm: 'Something harmful: act within 24 hours',
  privacy: 'Personal data: answer within 30 days',
  copyright: 'Someone’s work was used',
  other: 'Something else',
} as const;

/** Messages from the Contact us page, the most urgent first (weekly review; harm is daily). */
export function ContactInbox({
  busy,
  act,
}: {
  busy: boolean;
  act: (what: Promise<unknown>, done: string) => Promise<void>;
}) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['contact-inbox'], queryFn: () => backend.contact.waiting() });
  const m = q.data?.[0];
  if (!m) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Messages to answer: ${q.data!.length}`}
      </Text>
      <Text tone="accent" variant="bodyStrong">
        {ABOUT[m.about]}
      </Text>
      <Text selectable>{m.body}</Text>
      <Text variant="caption" tone="secondary" selectable>
        {[
          m.link,
          `Sent ${new Date(m.createdAt).toLocaleString('en-SG', { timeZone: 'Asia/Singapore' })}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <PillButton
        label={`Answer ${m.replyTo}`}
        size="sm"
        variant="ink"
        onPress={() => void Linking.openURL(`mailto:${encodeURIComponent(m.replyTo)}`)}
      />
      <PillButton
        label="Dealt with"
        size="sm"
        variant="ghost"
        disabled={busy}
        onPress={() =>
          void act(
            backend.contact
              .done(m.id)
              .then(() => qc.invalidateQueries({ queryKey: ['contact-inbox'] })),
            'Closed',
          )
        }
      />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.sm } });
