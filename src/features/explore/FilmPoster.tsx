import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Film, KindArt, Text } from '@/components';
import { palette, radius } from '@/theme';

/**
 * A film's own poster, shown from the listing it comes from and never copied (ADR-084). Its name is
 * always written underneath, so a poster that will not load costs nothing.
 */
export function FilmPoster({
  title,
  poster,
  width,
}: {
  title: string;
  poster: string | null;
  width: number;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <View style={[styles.frame, { width, height: Math.round(width * 1.5) }]}>
      <KindArt icon={Film} hue={palette.signal} size={28} style={StyleSheet.absoluteFill}>
        {!poster || broken ? (
          <Text variant="caption" tone="white" numberOfLines={3} style={styles.title}>
            {title}
          </Text>
        ) : null}
      </KindArt>
      {poster && !broken ? (
        <Image
          source={poster}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          accessible={false}
          accessibilityLabel=""
          onError={() => setBroken(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.sm, overflow: 'hidden' },
  title: { position: 'absolute', left: 8, right: 8, bottom: 8, textAlign: 'center' },
});
