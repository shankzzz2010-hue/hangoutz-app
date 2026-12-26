import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  EmptyState,
  LoadingCards,
  OrganisationCard,
  Overline,
  QueryView,
  Screen,
  ScreenHeader,
  SearchBar,
  Text,
} from '@/components';
import { ClubsEntry } from '@/features/organisations/ClubsEntry';
import {
  clubCounts,
  isClub,
  matchesOrganisation,
  toCardData,
} from '@/features/organisations/directory';
import { useOrganisationDirectory } from '@/lib/queries';
import { space } from '@/theme';

/**
 * The Organisations tab: every published organisation (ADR-039). Community Clubs are one
 * entry: there are many.
 */
export default function OrganisationsDirectory() {
  const dir = useOrganisationDirectory();
  const [query, setQuery] = useState('');
  return (
    <Screen>
      <ScreenHeader fallback="/ideas" />
      <View style={styles.stack}>
        <View>
          <Overline parts={['Who runs things']} />
          <Text variant="h1" accessibilityRole="header">
            Organisations
          </Text>
        </View>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search organisations" />
        <QueryView query={dir} loading={<LoadingCards count={3} height={96} />}>
          {(all) => {
            const others = all.filter((o) => !isClub(o) && matchesOrganisation(o, query));
            const clubs = all.filter(isClub);
            const clubHits = query.trim() ? clubs.filter((o) => matchesOrganisation(o, query)) : [];
            return (
              <View style={styles.stack}>
                {clubs.length ? <ClubsEntry {...clubCounts(all)} /> : null}
                {[...others, ...clubHits].map((o) => (
                  <OrganisationCard
                    key={o.id}
                    org={toCardData(o)}
                    onPress={() =>
                      router.push({ pathname: '/organisation/[id]', params: { id: o.id } })
                    }
                  />
                ))}
                {!others.length && !clubHits.length ? (
                  <EmptyState
                    headline="No organisations {arrow} match"
                    body="Try another name, or browse Community Clubs by area."
                  />
                ) : null}
                <Text variant="caption" tone="secondary">
                  Not verified means our team has not confirmed who runs the organisation, and
                  Hangoutz is not affiliated with it. Counts show listings open now.
                </Text>
              </View>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.sm } });
