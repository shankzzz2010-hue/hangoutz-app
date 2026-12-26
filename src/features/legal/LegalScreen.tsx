import { Linking, StyleSheet, View } from 'react-native';

import { Card, Screen, ScreenHeader, Text } from '@/components';
import { space } from '@/theme';

export type LegalSection = {
  heading: string;
  body: string[];
  links?: { label: string; url: string }[];
};

/** Plain, readable legal text on paper. Drafts carry a visible "TO BE REVIEWED" banner. */
export function LegalScreen({
  title,
  updated,
  sections,
  draft = true,
}: {
  title: string;
  updated: string;
  sections: LegalSection[];
  draft?: boolean;
}) {
  return (
    <Screen>
      <ScreenHeader
        title={title}
        overline={[...(draft ? ['Draft'] : []), `Updated ${updated}`]}
        fallback="/"
      />
      {draft ? (
        <Card variant="signal" padding={space.md} style={styles.gap}>
          <Text variant="bodyStrong" tone="white">
            TO BE REVIEWED. This is a placeholder draft, not legal advice. It must be checked by the
            founder (and ideally a lawyer) before launch.
          </Text>
        </Card>
      ) : null}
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
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: space.sm },
  body: { gap: space.lg },
  section: { gap: space.xs },
  link: { paddingVertical: 6 },
});
