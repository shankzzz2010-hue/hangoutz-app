import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card, OrganisationMark, Text } from '@/components';
import { space } from '@/theme';

/**
 * The single directory entry standing for every Community Club, styled like the organisation
 * cards beside it (ADR-040).
 */
export function ClubsEntry({ clubs, areas }: { clubs: number; areas: number }) {
  const summary = `${clubs} ${clubs === 1 ? 'club' : 'clubs'} in ${areas} ${areas === 1 ? 'neighbourhood' : 'neighbourhoods'}`;
  return (
    <Card
      variant="paper"
      onPress={() => router.push('/organisations/clubs')}
      contentStyle={styles.row}
      accessibilityLabel={`Community Clubs, People's Association, ${summary}. Browse by neighbourhood`}
    >
      <OrganisationMark name="Community Clubs" logoUrl={null} />
      <View style={styles.flex}>
        <Text variant="h3">Community Clubs</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          People&apos;s Association · Every neighbourhood
        </Text>
        <Text variant="caption" tone="accent">
          {summary}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
});
