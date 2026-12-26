import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Card, PillButton, Text } from '@/components';
import { usePhotoQueue } from '@/lib/queries';
import { radius, space } from '@/theme';

import { PHOTO_REASONS } from './PlacePhotoActions';

/** Photos people reported, or that the check on their own device was unsure of (weekly review). */
export function PhotoChecks({
  busy,
  act,
}: {
  busy: boolean;
  act: (what: Promise<unknown>, done: string) => Promise<void>;
}) {
  const queue = usePhotoQueue();
  const x = queue.data?.[0];
  if (!x) return null;
  const why = x.reasons.map((r) => PHOTO_REASONS.find((p) => p.value === r)?.label ?? r);
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Photos to look at: ${queue.data!.length}`}
      </Text>
      <Text variant="caption" tone="secondary">
        {[
          `${x.placeName}.`,
          x.hidden ? 'Nobody sees it now.' : 'It is showing now.',
          why.length ? `Reported: ${why.join(', ')}.` : 'The automatic check was not sure.',
        ].join(' ')}
      </Text>
      <Image
        source={x.url}
        style={styles.photo}
        contentFit="contain"
        accessibilityLabel={`Photo added for ${x.placeName}`}
      />
      <View style={styles.row}>
        <PillButton
          label="It is fine"
          disabled={busy}
          onPress={() => void act(queue.decide(x, true), 'It is showing')}
        />
        <PillButton
          label="Delete it"
          variant="ghost"
          disabled={busy}
          onPress={() => void act(queue.decide(x, false), 'Deleted')}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  photo: { width: '100%', height: 280, borderRadius: radius.sm },
});
