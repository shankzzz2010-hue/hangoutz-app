import { EXPLORE_TOPICS, interestByKey, type CategoryKey } from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { EasedGradient, PressableScale, Text } from '@/components';
import { interestImage } from '@/features/interests/interestLook';
import { layout, space, useTheme } from '@/theme';

import { Doodle } from './Doodle';
import { topicLook } from './topicStyle';

/** The interest whose photo shows people doing it. */
const PHOTO: Partial<Record<CategoryKey, string>> = {
  music_performance: 'live_music',
  food: 'trying_restaurants',
  sports_fitness: 'basketball',
  games_hobbies: 'board_games',
  arts_culture: 'painting',
  community: 'hobby_meetups',
  outdoors: 'picnics',
  environment: 'gardening',
  education: 'stem_workshops',
  social_impact: 'volunteering',
};

const W = 172;
const H = 216;

/**
 * "What are you into?" (founder request 2026-12-26): one tall ticket per topic. A photo of people
 * doing it, a bright colour rising from the bottom, FOR and the topic in poster type. Tapping one
 * shows only that topic. The photos are our credited interest photos.
 */
export function TopicPosters({ onPick }: { onPick: (key: CategoryKey) => void }) {
  return (
    <View style={styles.section}>
      <Text variant="h2" accessibilityRole="header">
        What are you into?
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
        snapToInterval={W + space.sm}
        decelerationRate="fast"
      >
        {EXPLORE_TOPICS.map((t) => (
          <Poster key={t.key} topic={t.key} label={t.label} onPress={() => onPick(t.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

function Poster(props: { topic: CategoryKey; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const wash = topicLook(props.topic).tint[0];
  const interest = interestByKey(PHOTO[props.topic] ?? '');
  const photo = interest && !failed ? interestImage(interest) : null;
  return (
    <PressableScale
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityHint="Shows only this"
      style={[styles.tile, { backgroundColor: wash }]}
    >
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={160}
          accessible={false}
          accessibilityLabel=""
          onError={() => setFailed(true)}
        />
      ) : null}
      {/* Enough shade at the top for the drawing to show on a pale photo. */}
      {photo ? (
        <EasedGradient
          from="rgba(0,0,0,0.45)"
          to="transparent"
          endAt={0.5}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <EasedGradient
        from="transparent"
        to={wash}
        startAt={0.28}
        endAt={0.72}
        style={StyleSheet.absoluteFill}
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Doodle topic={props.topic} />
      </View>
      {/* Bites out of the edges, in the colour behind the row, like a torn ticket. */}
      {(['tl', 'tr', 'ml', 'mr'] as const).map((k) => (
        <View key={k} style={[styles.notch, styles[k], { backgroundColor: colors.background }]} />
      ))}
      <View style={styles.text}>
        <Text variant="bodyStrong" tone="white" maxFontSizeMultiplier={1.2} style={styles.for}>
          FOR
        </Text>
        <Text tone="white" numberOfLines={2} maxFontSizeMultiplier={1.2} style={styles.label}>
          {props.label.toUpperCase()}
        </Text>
      </View>
    </PressableScale>
  );
}

const N = 20;
const styles = StyleSheet.create({
  section: { gap: space.sm },
  bleed: { marginHorizontal: -layout.screenPadding },
  row: { gap: space.sm, paddingHorizontal: layout.screenPadding },
  tile: { width: W, height: H, borderRadius: 14, overflow: 'hidden' },
  notch: { position: 'absolute', width: N, height: N, borderRadius: N / 2 },
  tl: { left: -N / 2, top: -N / 2 },
  tr: { right: -N / 2, top: -N / 2 },
  ml: { left: -N / 2, top: H * 0.62 },
  mr: { right: -N / 2, top: H * 0.62 },
  text: { position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm },
  for: { letterSpacing: 1.5, lineHeight: 20 },
  label: {
    fontFamily: 'InterTight_700Bold',
    fontSize: 24,
    lineHeight: 26,
    letterSpacing: -0.9,
  },
});
