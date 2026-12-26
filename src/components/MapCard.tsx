import { StyleSheet, View } from 'react-native';

import { PlacePinMap } from '@/features/map/PlacePinMap';
import { openInMaps } from '@/lib/share';
import { space } from '@/theme';

import { Card } from './Card';
import { Navigation } from './icons';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';

type Props = {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  /** e.g. "Clementi MRT · 4 min walk" */
  detail?: string | null;
};

/** Where it is: a pin on the map, the address, and one button out to the phone's maps app. */
export function MapCard({ id, name, address, lat, lng, detail }: Props) {
  return (
    <Card variant="paper" padding={0} contentStyle={styles.card}>
      <PlacePinMap place={{ id, name, lat, lng }} height={180} />
      <View style={styles.body}>
        <Text variant="bodyStrong">{name}</Text>
        {address ? (
          <Text variant="caption" tone="secondary">
            {address}
          </Text>
        ) : null}
        {detail ? (
          <Text variant="caption" tone="secondary">
            {detail}
          </Text>
        ) : null}
        <PillButton
          label="Open in Maps"
          size="sm"
          variant="ink"
          iconLeft={Navigation}
          onPress={() => openInMaps(name, lat, lng)}
          style={styles.start}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  body: { gap: 4, padding: space.md },
  start: { alignSelf: 'flex-start', marginTop: space.xs },
});
