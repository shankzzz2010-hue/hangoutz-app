import { type ProjectSummary } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { Card } from './Card';
import { IconBadge } from './IconBadge';
import { Lightbulb } from './icons';
import { Organiser } from './OpportunityCard';
import { Text } from './primitives/Text';

/**
 * A community project (spec 2.3): mission, roles and skills first, because people join a
 * project for what they would do, not for a date. Dark card so it reads differently from events.
 */
export function ProjectCard({
  item,
  onPress,
  width,
}: {
  item: ProjectSummary;
  onPress?: () => void;
  width?: number;
}) {
  const roles = item.roles
    .map((r) => (r.openings ? `${r.title} (${r.openings})` : r.title))
    .join(', ');
  return (
    <Card
      variant="ink"
      onPress={onPress}
      style={width ? { width } : undefined}
      contentStyle={styles.body}
      accessibilityLabel={`Project, ${item.title}, ${item.recruiting ? 'recruiting' : 'not recruiting'}${roles ? `, roles: ${roles}` : ''}`}
    >
      <View style={styles.row}>
        <IconBadge icon={Lightbulb} size={28} />
        <Text variant="overline" tone="secondary" style={styles.flex} numberOfLines={1}>
          {`Project · ${item.category}`}
        </Text>
        <View
          style={[
            styles.pill,
            { backgroundColor: item.recruiting ? palette.signal : palette.ink3 },
          ]}
        >
          <Text variant="caption" tone="white">
            {item.recruiting ? 'Recruiting' : 'Not recruiting'}
          </Text>
        </View>
      </View>
      <Text variant="h3" numberOfLines={2}>
        {item.title}
      </Text>
      <Organiser item={item} />
      {item.mission ? (
        <Text numberOfLines={3} tone="secondary">
          {item.mission}
        </Text>
      ) : null}
      {roles ? (
        <Text variant="bodyStrong" numberOfLines={2}>
          {`Looking for: ${roles}`}
        </Text>
      ) : null}
      {item.skills.length ? (
        <View style={styles.wrap}>
          {item.skills.slice(0, 5).map((s) => (
            <View key={s} style={styles.skill}>
              <Text variant="caption">{s}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {item.commitmentDescription ? (
        <Text variant="caption" tone="secondary">
          {item.commitmentDescription}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  skill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: palette.blushDeep,
  },
});
