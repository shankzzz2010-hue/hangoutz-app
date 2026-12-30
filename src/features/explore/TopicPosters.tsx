import { EXPLORE_TOPICS, interestByKey, type CategoryKey } from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { EasedGradient, PressableScale, Sweep, Text } from '@/components';
import { interestImage } from '@/features/interests/interestLook';
import { layout, palette, radius, space, useTheme } from '@/theme';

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
  education: 'stem_workshops',
  social_impact: 'volunteering',
};

const W = 152;
const H = 176;

/**
 * "What are you into?" (founder request 2026-12-26): one card per topic, a photo of
 * people doing it that fades to deep red (black in dark mode) under its name. Tapping one shows only that topic. The photos are our credited interest photos.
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
  const [failed, setFailed] = useState(false);
  const { dark } = useTheme();
  const look = topicLook(props.topic);
  const interest = interestByKey(PHOTO[props.topic] ?? '');
  const photo = interest && !failed ? interestImage(interest) : null;
  return (
    <PressableScale
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityHint="Shows only this"
      style={[styles.tile, !dark && styles.light]}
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
      {photo ? null : <Sweep color={dark ? look.tint[0] : palette.signal} />}
      <EasedGradient
        from="transparent"
        to={dark ? '#000000' : '#5E0616'}
        startAt={0.3}
        endAt={1}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.text}>
        <look.icon size={20} color={palette.white} />
        <Text variant="h3" tone="white" numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {props.label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  bleed: { marginHorizontal: -layout.screenPadding },
  row: { gap: space.sm, paddingHorizontal: layout.screenPadding },
  tile: {
    width: W,
    height: H,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: '#121111',
    borderWidth: 1,
    borderColor: 'rgba(255,240,232,0.14)',
  },
  light: { backgroundColor: palette.signalDeep, borderColor: 'rgba(255,255,255,0.9)' },
  text: { position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: 4 },
});
