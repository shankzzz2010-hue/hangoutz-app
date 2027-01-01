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

const W = 116;
const H = 104;

/**
 * "What are you into?" (founder request 2026-12-26): one card per topic, and since 2027-01-01 Explore's main tabs: a photo of
 * people doing it that fades to deep red (black in dark mode) under its name. Tapping one shows only that topic. The photos are our credited interest photos.
 */
export function TopicPosters(props: {
  selected: CategoryKey | null;
  /** The one that is on, tapped again, is null. */
  onPick: (key: CategoryKey | null) => void;
}) {
  const { selected, onPick } = props;
  return (
    <View style={styles.section}>
      <Text variant="h2" accessibilityRole="header">
        What are you into?
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        accessibilityRole="tablist"
        contentContainerStyle={styles.row}
      >
        {EXPLORE_TOPICS.map((t) => (
          <Poster
            key={t.key}
            topic={t.key}
            label={t.label}
            on={selected === t.key}
            small={!!selected}
            onPress={() => onPick(selected === t.key ? null : t.key)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Poster(props: {
  topic: CategoryKey;
  label: string;
  on: boolean;
  small: boolean;
  onPress: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const { dark } = useTheme();
  const look = topicLook(props.topic);
  const interest = interestByKey(PHOTO[props.topic] ?? '');
  const photo = interest && !failed ? interestImage(interest) : null;
  return (
    <PressableScale
      onPress={props.onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: props.on }}
      aria-selected={props.on}
      style={[
        styles.tile,
        !dark && styles.light,
        props.small && styles.small,
        props.on && styles.on,
      ]}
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
        <Text
          variant="h3"
          tone="white"
          numberOfLines={2}
          maxFontSizeMultiplier={1.2}
          style={/\w{9,}/.test(props.label) ? styles.long : undefined}
        >
          {props.label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs },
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
  /** With one open, they step back so its places can be seen. */
  small: { height: 64, width: 116 },
  on: { borderColor: palette.signal, borderWidth: 3 },
  /** "Community" on one line, never "Communit-y". */
  long: { fontSize: 15, lineHeight: 20 },
  text: { position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: 4 },
});
