import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Copy, PillButton, QrCode as QrIcon, Share2, Text, useToast } from '@/components';
import { inviteLink, shareInvite } from '@/lib/share';
import * as Clipboard from 'expo-clipboard';
import { space } from '@/theme';

import { QrCode } from './QrCode';

/**
 * Your invite link, by WhatsApp or Telegram (share sheet), copy, or a QR code to scan in person.
 * Opening it lets someone send you a friend request; you still accept it (ADR-051).
 */
export function InviteCard({ username, compact = false }: { username: string; compact?: boolean }) {
  const toast = useToast();
  const [qr, setQr] = useState(false);
  const link = inviteLink(username);
  return (
    <Card variant="ink" contentStyle={styles.gap}>
      <Text variant="h3">Bring your friends</Text>
      {!compact ? (
        <Text tone="secondary">
          Hangoutz shows what you and your friends both want to do. Send your link: they ask to be
          friends, you accept. Nothing is shared before that.
        </Text>
      ) : null}
      <View style={styles.row}>
        <PillButton
          label="Share invite"
          size="sm"
          variant="signal"
          iconLeft={Share2}
          onPress={() =>
            void shareInvite(username).then((r) => r === 'copied' && toast('Invite link copied'))
          }
        />
        <PillButton
          label="Copy link"
          size="sm"
          variant="ghost"
          iconLeft={Copy}
          onPress={() =>
            void Clipboard.setStringAsync(link).then(() => toast('Invite link copied'))
          }
        />
        <PillButton
          label={qr ? 'Hide QR' : 'QR code'}
          size="sm"
          variant="ghost"
          iconLeft={QrIcon}
          onPress={() => setQr((x) => !x)}
        />
      </View>
      {qr ? (
        <View style={styles.qr}>
          <QrCode value={link} size={196} label={`QR code for your invite link, @${username}`} />
          <Text variant="caption" tone="secondary">
            {`Scan to add @${username}`}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  qr: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm },
});
