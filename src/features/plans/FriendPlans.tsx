import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Avatar, Card, Copy, PillButton, Text } from '@/components';
import { useFriendPlans } from '@/lib/queries';
import { palette, space } from '@/theme';

import { templateParams } from './template';
import { planWhen } from './time';

/**
 * Plans friends chose to show friends. Only the title, time, stops and how many are going:
 * never who. "Use as template" starts your own plan with the same stops.
 */
export function FriendPlans() {
  const plans = useFriendPlans();
  const list = plans.data ?? [];
  if (!list.length) return null;
  return (
    <View style={styles.stack}>
      <Text variant="h3" accessibilityRole="header">
        Friends&apos; plans
      </Text>
      {list.map((p) => {
        const template = templateParams(p);
        return (
          <Card key={p.id} variant="paper" contentStyle={styles.gap}>
            <View style={styles.row}>
              <Avatar
                name={p.creator.displayName}
                url={p.creator.avatarUrl}
                seed={p.creator.id}
                size={32}
                ringColor={palette.paper}
              />
              <Text variant="caption" tone="secondary" style={styles.flex}>
                {`${p.creator.displayName} · ${planWhen(p.startsAt).join(' · ')}`}
              </Text>
            </View>
            <Text variant="h3">{p.title}</Text>
            <Text tone="secondary" numberOfLines={2}>
              {p.stops.map((s) => s.name).join(' → ') || 'No stops yet'}
            </Text>
            <Text variant="caption" tone="secondary">
              {`${p.participants} ${p.participants === 1 ? 'person' : 'people'} in it`}
            </Text>
            <PillButton
              label="Use as template"
              size="sm"
              variant="ghost"
              iconLeft={Copy}
              disabled={!template}
              onPress={() => template && router.push({ pathname: '/plan/new', params: template })}
            />
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
});
