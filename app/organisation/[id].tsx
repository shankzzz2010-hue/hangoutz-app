import { COMMUNITY_CLUBS_ATTRIBUTION, ORGANISATION_KIND_LABELS } from '@kaki/shared';
import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  BadgeCheck,
  Card,
  EmptyState,
  ExternalLink,
  LoadingCards,
  MapCard,
  OrganisationMark,
  PillButton,
  Plus,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
} from '@/components';
import { OrganisationListings } from '@/features/organisations/OrganisationListings';
import { useMyOrganisations, useOrganisation } from '@/lib/queries';
import { palette, space } from '@/theme';

/**
 * An organisation's page (spec 2.5, ADR-039): who they are, and every listing they are linked
 * to, labelled with how they are involved. Community Clubs use the same page.
 */
export default function OrganisationPage() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const org = useOrganisation(id);
  return (
    <Screen>
      <ScreenHeader fallback="/ideas" />
      <QueryView query={org} loading={<LoadingCards count={2} height={160} />}>
        {(o) =>
          !o ? (
            <EmptyState
              headline="Organisation {arrow} not found"
              body="It may still be waiting for review."
            />
          ) : (
            <Body
              id={o.id}
              name={o.name}
              kind={ORGANISATION_KIND_LABELS[o.kind]}
              description={o.description}
              websiteUrl={o.websiteUrl}
              area={o.planningArea ?? o.area}
              region={o.region}
              logoUrl={o.logoUrl}
              verified={o.verified}
              isSample={o.isSample}
              isClub={o.kind === 'community_club'}
              address={o.address}
              location={o.location}
              openData={o.dataSource === 'pa_open_data'}
            />
          )
        }
      </QueryView>
    </Screen>
  );
}

function Body(o: {
  id: string;
  name: string;
  kind: string;
  description: string | null;
  websiteUrl: string | null;
  area: string | null;
  region: string | null;
  logoUrl: string | null;
  verified: boolean;
  isSample: boolean;
  isClub: boolean;
  address: string | null;
  location: { lat: number; lng: number } | null;
  openData: boolean;
}) {
  const mine = useMyOrganisations();
  const membership = mine.data?.find((m) => m.id === o.id);
  const shortName = o.name.replace(/^SAMPLE · /, '');
  return (
    <View style={styles.stack}>
      <Card variant="ink" contentStyle={styles.gap}>
        <OrganisationMark name={o.name} logoUrl={o.logoUrl} size={56} />
        <Text variant="h1" tone="white" accessibilityRole="header">
          {o.name}
        </Text>
        <Text tone="white">
          {[o.kind, o.area, o.isClub && o.region ? `${o.region} region` : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {o.verified ? (
          <View style={styles.row}>
            <BadgeCheck size={16} color={palette.white} />
            <Text variant="caption" tone="white">
              Verified: our team confirmed who runs it
            </Text>
          </View>
        ) : (
          <Text variant="caption" tone="white">
            Not verified by the Hangoutz team
          </Text>
        )}
      </Card>

      {o.isSample ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">SAMPLE profile</Text>
          <Text variant="caption" tone="secondary">
            This is not the real {shortName}. It shows how organisation pages work, and every
            listing linked to it is fictional.
          </Text>
        </Card>
      ) : null}

      {membership?.status === 'pending' ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Waiting for review</Text>
          <Text variant="caption" tone="secondary">
            Only its members can see this page until our team publishes it. You can already post
            listings for it; they are reviewed too.
          </Text>
        </Card>
      ) : null}
      {membership?.status === 'rejected' ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Not approved</Text>
          <Text variant="caption" tone="secondary">
            Our team could not approve this organisation. Write to us from the Privacy centre if you
            think that is a mistake.
          </Text>
        </Card>
      ) : null}

      {(!o.isSample && o.description) || o.websiteUrl ? (
        <Card variant="paper" contentStyle={styles.gap}>
          {o.description && !o.isSample ? <Text>{o.description}</Text> : null}
          {o.websiteUrl ? (
            <PillButton
              label={o.openData ? 'Official page on onePA' : 'Website'}
              iconLeft={ExternalLink}
              size="sm"
              variant="ghost"
              onPress={() => void WebBrowser.openBrowserAsync(o.websiteUrl!)}
              style={styles.start}
            />
          ) : null}
        </Card>
      ) : null}

      {o.location ? (
        <MapCard
          id={o.id}
          name={shortName}
          address={o.address}
          lat={o.location.lat}
          lng={o.location.lng}
        />
      ) : null}
      {o.openData ? (
        <Text variant="caption" tone="secondary">
          {COMMUNITY_CLUBS_ATTRIBUTION}. The club has not joined Hangoutz yet, so its details may be
          out of date: check its onePA page for opening hours and programmes.
        </Text>
      ) : null}

      {membership && membership.status !== 'rejected' ? (
        <PillButton
          label="Post a listing for it"
          iconLeft={Plus}
          variant="ink"
          onPress={() => router.push({ pathname: '/listing/new', params: { org: o.id } })}
          style={styles.start}
        />
      ) : null}

      {o.isClub ? (
        <PillButton
          label={`More Community Clubs in ${o.area}`}
          size="sm"
          variant="ghost"
          onPress={() =>
            router.push({ pathname: '/organisations/clubs/[area]', params: { area: o.area! } })
          }
          style={styles.start}
        />
      ) : null}

      <Text variant="h2" accessibilityRole="header">
        Listings
      </Text>
      <OrganisationListings organisationId={o.id} shortName={shortName} isSample={o.isSample} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  start: { alignSelf: 'flex-start' },
});
