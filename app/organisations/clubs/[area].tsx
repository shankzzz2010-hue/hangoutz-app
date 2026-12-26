import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  EmptyState,
  LoadingCards,
  OrganisationCard,
  Overline,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
} from '@/components';
import { isClub, toCardData } from '@/features/organisations/directory';
import { useOrganisationDirectory } from '@/lib/queries';
import { space } from '@/theme';

/** The Community Clubs in one planning area. */
export default function ClubArea() {
  const { area = '' } = useLocalSearchParams<{ area: string }>();
  const dir = useOrganisationDirectory();
  return (
    <Screen>
      <ScreenHeader fallback="/organisations/clubs" />
      <View style={styles.stack}>
        <View>
          <Overline parts={['Community Clubs', area]} />
          <Text variant="h1" accessibilityRole="header">
            {area}
          </Text>
        </View>
        <QueryView query={dir} loading={<LoadingCards count={2} height={96} />}>
          {(all) => {
            const clubs = all.filter((o) => isClub(o) && o.planningArea === area);
            const region = clubs[0]?.region;
            return clubs.length ? (
              <View style={styles.stack}>
                <Text variant="caption" tone="secondary">
                  {clubs.length} Community {clubs.length === 1 ? 'Club' : 'Clubs'}
                  {region ? ` · ${region} region` : ''}
                </Text>
                {clubs.map((o) => (
                  <OrganisationCard
                    key={o.id}
                    org={toCardData(o)}
                    onPress={() =>
                      router.push({ pathname: '/organisation/[id]', params: { id: o.id } })
                    }
                  />
                ))}
              </View>
            ) : (
              <EmptyState
                headline="No clubs {arrow} here yet"
                body="We have not added a Community Club in this area."
              />
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.sm } });
