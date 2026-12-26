/**
 * Organisation discovery (spec v2 sections 2.5, 5.5 and 6; ADR-039).
 *
 * One opportunity is one listing. Organisations attach to it through links, each naming how the
 * organisation is involved, so a clean-up run by a charity, supported by Youth Corps and promoted
 * by a Community Club is a single listing with three links, never three listings.
 */
import type { OpportunityType } from './opportunities.ts';
import type { OrganisationKind } from './admin.ts';

export const ORGANISATION_RELATIONS = [
  'organiser',
  'partner',
  'supported_by',
  'promoted_by',
  'published_by',
] as const;
export type OrganisationRelation = (typeof ORGANISATION_RELATIONS)[number];

/** How the listing describes the organisation: "Supported by Youth Corps Singapore". */
export const RELATION_PHRASE: Record<OrganisationRelation, string> = {
  organiser: 'Organised by',
  partner: 'In partnership with',
  supported_by: 'Supported by',
  promoted_by: 'Promoted by',
  published_by: 'Listed by',
};

/** How the organisation's page describes its part: "Supports this". */
export const RELATION_ROLE: Record<OrganisationRelation, string> = {
  organiser: 'Organises this',
  partner: 'Partner',
  supported_by: 'Supports this',
  promoted_by: 'Promotes this',
  published_by: 'Listed this',
};

/** Sections on an organisation's page, strongest involvement first. */
export const RELATION_GROUPS: { key: string; relations: OrganisationRelation[] }[] = [
  { key: 'organised', relations: ['organiser'] },
  { key: 'partners', relations: ['partner', 'supported_by'] },
  { key: 'shared', relations: ['promoted_by', 'published_by'] },
];

/** The type filters on an organisation's page. Other types show under All. */
export const ORGANISATION_TYPE_FILTERS: {
  key: string;
  label: string;
  types: OpportunityType[] | null;
}[] = [
  { key: 'all', label: 'All', types: null },
  { key: 'event', label: 'Events', types: ['event'] },
  { key: 'workshop', label: 'Workshops', types: ['workshop'] },
  { key: 'volunteering', label: 'Volunteering', types: ['volunteering'] },
  { key: 'project', label: 'Projects', types: ['project'] },
  { key: 'programme', label: 'Programmes', types: ['programme'] },
  { key: 'competition', label: 'Competitions', types: ['competition'] },
];

/** A link as the app reads it. `confirmed` false only ever reaches people who manage it, or samples. */
export type OrganisationLinkInput = {
  listingId: string;
  relation: OrganisationRelation;
  confirmed: boolean;
};

const rank = (r: OrganisationRelation) => ORGANISATION_RELATIONS.indexOf(r);

/**
 * One entry per listing with every relation the organisation has to it, strongest first, so a
 * listing appears once on the page however many ways the organisation is involved.
 */
export function groupLinksByListing<T extends OrganisationLinkInput>(
  links: readonly T[],
): { listingId: string; relations: T[] }[] {
  const by = new Map<string, T[]>();
  for (const l of links) {
    const list = by.get(l.listingId) ?? [];
    if (!list.some((x) => x.relation === l.relation)) list.push(l);
    by.set(l.listingId, list);
  }
  return [...by.entries()].map(([listingId, relations]) => ({
    listingId,
    relations: relations.sort((a, b) => rank(a.relation) - rank(b.relation)),
  }));
}

/** Initials for an organisation without a logo: "SAMPLE · Youth Corps Singapore" -> "YC". */
export function organisationInitials(name: string): string {
  const words = name
    .replace(/^SAMPLE · /, '')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w) && !/^(of|the|and|for|&)$/i.test(w));
  return (
    words
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}

// Samples ---------------------------------------------------------------------------------------

export type SampleOrganisation = {
  id: string;
  slug: string;
  name: string;
  kind: OrganisationKind;
  description: string;
  planningArea: string | null;
  featuredRank: number | null;
};

const disclaimer = (real: string) =>
  `Sample profile for trying out Hangoutz. It is not run by, affiliated with or endorsed by ${real}, and every listing linked to it is fictional.`;

const org = (
  n: number,
  slug: string,
  real: string,
  kind: OrganisationKind,
  planningArea: string | null = null,
  featuredRank: number | null = null,
): SampleOrganisation => ({
  id: `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  slug: `sample-${slug}`,
  name: `SAMPLE · ${real}`,
  kind,
  description: disclaimer(real),
  planningArea,
  featuredRank,
});

/**
 * SAMPLE organisations for demo mode and the dev-only seed. Named after organisations people
 * know so the directory makes sense, but always titled "SAMPLE · ...", never verified, with no
 * logo, no website and a description that says they are not the real organisation.
 */
export const SAMPLE_ORGANISATIONS: SampleOrganisation[] = [
  org(1, 'national-youth-council', 'National Youth Council', 'government', null, 1),
  org(2, 'youth-corps-singapore', 'Youth Corps Singapore', 'government', null, 2),
  org(3, 'eduhopesg', 'EduHopeSG', 'nonprofit', null, 3),
  org(4, 'bukit-batok-cc', 'Bukit Batok CC', 'community_club', 'Bukit Batok'),
  org(5, 'bukit-batok-east-cc', 'Bukit Batok East CC', 'community_club', 'Bukit Batok'),
  org(6, 'clementi-cc', 'Clementi CC', 'community_club', 'Clementi'),
  org(7, 'toa-payoh-central-cc', 'Toa Payoh Central CC', 'community_club', 'Toa Payoh'),
  org(8, 'punggol-21-cc', 'Punggol 21 CC', 'community_club', 'Punggol'),
];

const S = (slug: string) => SAMPLE_ORGANISATIONS.find((o) => o.slug === `sample-${slug}`)!.id;

/** SAMPLE links between sample organisations and sample listings (by listing slug). Unconfirmed. */
export const SAMPLE_ORGANISATION_LINKS: {
  listingSlug: string;
  organisationId: string;
  relation: OrganisationRelation;
}[] = [
  {
    listingSlug: 'sample-youth-leadership',
    organisationId: S('national-youth-council'),
    relation: 'organiser',
  },
  {
    listingSlug: 'sample-hackathon',
    organisationId: S('national-youth-council'),
    relation: 'supported_by',
  },
  {
    listingSlug: 'sample-coding-for-seniors',
    organisationId: S('youth-corps-singapore'),
    relation: 'organiser',
  },
  {
    listingSlug: 'sample-beach-clean-up',
    organisationId: S('youth-corps-singapore'),
    relation: 'supported_by',
  },
  {
    listingSlug: 'sample-beach-clean-up',
    organisationId: S('bukit-batok-cc'),
    relation: 'promoted_by',
  },
  {
    listingSlug: 'sample-food-rescue',
    organisationId: S('youth-corps-singapore'),
    relation: 'partner',
  },
  { listingSlug: 'sample-weekend-tuition', organisationId: S('eduhopesg'), relation: 'partner' },
  { listingSlug: 'sample-heritage-zine', organisationId: S('eduhopesg'), relation: 'supported_by' },
  {
    listingSlug: 'sample-screen-printing',
    organisationId: S('bukit-batok-cc'),
    relation: 'promoted_by',
  },
  { listingSlug: 'sample-open-mic', organisationId: S('bukit-batok-cc'), relation: 'published_by' },
  {
    listingSlug: 'sample-heritage-walk',
    organisationId: S('bukit-batok-east-cc'),
    relation: 'promoted_by',
  },
  {
    listingSlug: 'sample-board-games-night',
    organisationId: S('clementi-cc'),
    relation: 'promoted_by',
  },
  {
    listingSlug: 'sample-run-club',
    organisationId: S('toa-payoh-central-cc'),
    relation: 'promoted_by',
  },
  {
    listingSlug: 'sample-cancelled-picnic',
    organisationId: S('punggol-21-cc'),
    relation: 'promoted_by',
  },
];
