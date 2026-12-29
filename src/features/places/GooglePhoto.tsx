import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Card, Text } from '@/components';
import type { GooglePhoto as Photo } from '@/lib/backend';
import { openExternalUrl } from '@/lib/share';
import { space } from '@/theme';

/**
 * Google's photo of a place with none of our own (ADR-092): shown, credited, never kept. A page
 * showing it has no OneMap map, because Google's content may not sit beside another map.
 */
export function GooglePhoto({ photo, name }: { photo: Photo; name: string }) {
  const link = (url: string | null) => (url ? () => openExternalUrl(url) : undefined);
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Image
        source={photo.url}
        style={styles.photo}
        contentFit="cover"
        cachePolicy="none"
        accessibilityLabel={`Photo of ${name} from Google Maps`}
      />
      <View style={styles.row}>
        {photo.avatarUrl ? (
          <Image source={photo.avatarUrl} style={styles.avatar} cachePolicy="none" alt="" />
        ) : null}
        {photo.author ? (
          <Text
            variant="caption"
            tone="secondary"
            accessibilityRole="link"
            onPress={link(photo.authorUrl)}
          >
            Photo: {photo.author}
          </Text>
        ) : null}
        <Text
          variant="caption"
          tone="secondary"
          accessibilityRole="link"
          numberOfLines={1}
          onPress={link(photo.mapsUrl)}
          style={styles.google}
        >
          Google Maps
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  photo: { width: '100%', height: 260, borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  avatar: { width: 20, height: 20, borderRadius: 10 },
  google: { marginLeft: 'auto', textDecorationLine: 'underline' },
});
