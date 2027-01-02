import { GooglePictures } from '@/features/site/GooglePictures';
import { StyleSheet, View } from 'react-native';

import { openMap } from '@/features/map/openMap';
import { space } from '@/theme';

import { Card } from './Card';
import { Navigation } from './icons';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';

type Props = {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  /** e.g. "Clementi MRT · 4 min walk" */
  detail?: string | null;
};

/** Where it is, in words, and Google Maps as a pop-up: no second map on the page (ADR-116). */
export function MapCard({ name, address, lat, lng, detail }: Props) {
  return (
    <Card variant="paper" contentStyle={styles.body}>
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
      <View style={styles.google}>
        <PillButton
          label="Google Maps"
          size="sm"
          variant="ink"
          iconLeft={Navigation}
          onPress={() => openMap({ name, address, lat, lng })}
        />
        <GooglePictures name={name} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: 4 },
  google: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs },
});
