import {
  groupLinksByListing,
  ORGANISATION_TYPE_FILTERS,
  RELATION_GROUPS,
  RELATION_PHRASE,
  RELATION_ROLE,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipGroup, LoadingCards, OpportunityCard, QueryView, Text } from '@/components';
import {
  applyListingFilters,
  EMPTY_FILTERS,
  isClosed,
  sortForFeed,
  WHEN_LABELS,
  type WhenFilter,
} from '@/features/listings/filters';
import { useListingHeart } from '@/features/listings/useListingHeart';
import type { Listing, OrganisationLink } from '@/lib/backend';
import { useListings, useMyActivity, useOrganisationLinks } from '@/lib/queries';
import { space } from '@/theme';

const WHENS: WhenFilter[] = ['any', 'week', 'month'];

type Entry = { listing: Listing; relations: OrganisationLink[] };

/**
 * An organisation's listings (ADR-039), each shown once, grouped by how the organisation is
 * involved, and labelled so the page never implies it organises what it only supports or
 * promotes. Counts and sections come from real links joined to real listings.
 */
export function OrganisationListings({
  organisationId,
  shortName,
  isSample,
}: {
  organisationId: string;
  /** The name without "SAMPLE · ", for headings. */
  shortName: string;
  isSample: boolean;
}) {
  const links = useOrganisationLinks(organisationId);
  const listings = useListings();
  const activity = useMyActivity();
  const heartFor = useListingHeart();
  const [now] = useState(() => Date.now());
  const [type, setType] = useState('all');
  const [when, setWhen] = useState<WhenFilter>('any');
  const [showClosed, setShowClosed] = useState(false);

  return (
    <QueryView query={links} loading={<LoadingCards count={2} height={120} />}>
      {(ls) => {
        const byId = new Map((listings.data ?? []).map((l) => [l.id, l]));
        const all: Entry[] = groupLinksByListing(ls)
          .map((g) => ({ listing: byId.get(g.listingId)!, relations: g.relations }))
          .filter((e) => !!e.listing);
        const open = all.filter(
          (e) => !isClosed(e.listing, now) && e.listing.status !== 'cancelled',
        );
        const types = ORGANISATION_TYPE_FILTERS.find((f) => f.key === type)?.types ?? [];
        const kept = new Set(
          applyListingFilters(
            all.map((e) => e.listing),
            { ...EMPTY_FILTERS, types, when, includeClosed: showClosed },
            now,
          ).map((l) => l.id),
        );
        const shown = all.filter((e) => kept.has(e.listing.id));
        const order = new Map(
          sortForFeed(
            shown.map((e) => e.listing),
            now,
          ).map((l, i) => [l.id, i]),
        );
        shown.sort((a, b) => order.get(a.listing.id)! - order.get(b.listing.id)!);
        const sections = RELATION_GROUPS.map((g) => ({
          key: g.key,
          entries: shown.filter((e) => g.relations.includes(e.relations[0]!.relation)),
        })).filter((s) => s.entries.length);

        return (
          <View style={styles.stack}>
            <Text variant="caption" tone="secondary">
              {listings.isPending
                ? 'Loading listings…'
                : `${open.length} open now · ${all.length} linked in total`}
            </Text>
            <ChipGroup
              accessibilityLabel="Type"
              bleed
              multiple={false}
              options={ORGANISATION_TYPE_FILTERS.map((f) => ({ value: f.key, label: f.label }))}
              selected={[type]}
              onChange={(v) => setType(v[0] ?? 'all')}
            />
            <ChipGroup
              accessibilityLabel="When"
              bleed
              multiple={false}
              options={[
                ...WHENS.map((w) => ({ value: w, label: WHEN_LABELS[w] })),
                { value: 'closed' as const, label: showClosed ? 'Hide closed' : 'Show closed' },
              ]}
              selected={[when]}
              onChange={(v) => {
                if (v[0] === 'closed') setShowClosed((x) => !x);
                else setWhen((v[0] as WhenFilter | undefined) ?? 'any');
              }}
            />
            {sections.length ? (
              sections.map((s) => (
                <View key={s.key} style={styles.stack}>
                  <Text variant="h3" accessibilityRole="header">
                    {s.key === 'organised'
                      ? `Organised by ${shortName}`
                      : s.key === 'partners'
                        ? `Partnered or supported by ${shortName}`
                        : `Promoted or listed by ${shortName}`}
                  </Text>
                  {s.entries.map((e) => (
                    <View key={e.listing.id} style={styles.entry}>
                      <RelationLine entry={e} isSample={isSample} />
                      <OpportunityCard
                        item={e.listing}
                        now={now}
                        participation={activity.data?.get(e.listing.id)?.state ?? null}
                        heart={heartFor(e.listing)}
                        onPress={() =>
                          router.push({ pathname: '/listing/[id]', params: { id: e.listing.id } })
                        }
                      />
                    </View>
                  ))}
                </View>
              ))
            ) : (
              <Text variant="caption" tone="secondary">
                {all.length
                  ? 'Nothing matches these filters. Try All, Any time, or Show closed.'
                  : 'Nothing linked to this organisation yet.'}
              </Text>
            )}
            <Text variant="caption" tone="secondary">
              Each listing appears once. The label above it says how {shortName} is involved: an
              organisation is only shown as the organiser when it runs the listing.
            </Text>
          </View>
        );
      }}
    </QueryView>
  );
}

/** "Supports this · Organised by Sample Shoreline Volunteers · SAMPLE link" */
function RelationLine({ entry, isSample }: { entry: Entry; isSample: boolean }) {
  const roles = entry.relations.map((r) => RELATION_ROLE[r.relation]);
  const organises = entry.relations.some((r) => r.relation === 'organiser');
  const parts = [
    roles.join(' and '),
    organises ? null : `${RELATION_PHRASE.organiser} ${entry.listing.organiserName}`,
    isSample
      ? 'SAMPLE link'
      : entry.relations.some((r) => !r.confirmed)
        ? 'Not confirmed yet: only you can see this'
        : null,
  ].filter(Boolean);
  return (
    <Text variant="caption" tone={organises ? 'accent' : 'secondary'}>
      {parts.join(' · ')}
    </Text>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  entry: { gap: space.xxs },
});
