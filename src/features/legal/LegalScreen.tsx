import { Linking, StyleSheet, View } from 'react-native';

import { router } from 'expo-router';
import { Card, PillButton, Screen, ScreenHeader, Text } from '@/components';
import { space } from '@/theme';

import { CONTACT_PATH } from './operator';

export type LegalSection = {
  heading: string;
  body: string[];
  links?: { label: string; url: string }[];
};

/** Plain, readable legal text on paper, with a way to write to us at the end. */
export function LegalScreen({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <Screen>
      <ScreenHeader title={title} overline={[`Updated ${updated}`]} fallback="/" />
      <Card variant="paper" contentStyle={styles.body}>
        {sections.map((s) => (
          <View key={s.heading} style={styles.section}>
            <Text variant="h3" accessibilityRole="header">
              {s.heading}
            </Text>
            {s.body.map((p, i) => (
              <Text key={i} tone="secondary">
                {p}
              </Text>
            ))}
            {s.links?.map((l) => (
              <Text
                key={l.url + l.label}
                variant="caption"
                tone="accent"
                accessibilityRole="link"
                onPress={() => void Linking.openURL(l.url)}
                style={styles.link}
              >
                {l.label}
              </Text>
            ))}
          </View>
        ))}
        <PillButton
          label="Contact us"
          variant="ink"
          onPress={() => router.push(CONTACT_PATH)}
          style={styles.start}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  body: { gap: space.lg },
  section: { gap: space.xs },
  link: { paddingVertical: 6 },
});
