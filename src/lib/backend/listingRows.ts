/**
 * Listing rows as PostgREST returns them, and their mapping to `Listing`. Shared by the Supabase
 * backend; kept apart from supabase.ts so that file stays readable.
 */
import {
  CATEGORY_LABELS,
  type CategoryKey,
  type CommitmentType,
  type ListingStatus,
  type OpportunityType,
  type OrganisationKind,
  type ParticipationState,
  type PriceType,
  type SourceType,
} from '@kaki/shared';

import { photoShown } from './placeRows';
import type { Listing, ListingActivity, Organisation } from './types';

export type ListingRow = {
  id: string;
  slug: string;
  title: string;
  type: OpportunityType;
  category: CategoryKey;
  description: string;
  organisation_id: string | null;
  organiser_name: string;
  place_id: string | null;
  location_name: string | null;
  address: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  nearest_mrt: string | null;
  is_online: boolean;
  starts_at: string | null;
  ends_at: string | null;
  /** Absent in older demo snapshots. */
  when_text?: string | null;
  registration_opens_at: string | null;
  registration_deadline: string | null;
  price_type: PriceType | null;
  // numeric columns arrive as numbers or strings depending on size
  price_min: number | string | null;
  price_max: number | string | null;
  external_registration_url: string | null;
  external_information_url: string | null;
  eligibility_description: string | null;
  minimum_age: number | null;
  maximum_age: number | null;
  commitment_type: CommitmentType | null;
  commitment_description: string | null;
  required_skills: string[];
  tags: string[];
  image_path: string | null;
  image_credit: string | null;
  image_source_url: string | null;
  image_representative: boolean | null;
  status: ListingStatus;
  audience: 'public' | 'friends';
  source_type: SourceType;
  source_url: string | null;
  is_sample: boolean;
  verified_at: string | null;
  updated_at: string;
  /** Absent in older demo snapshots. */
  created_at?: string;
  organisation: { name: string; verified_at: string | null } | null;
  occurrences:
    { starts_at: string; ends_at: string | null; note: string | null; cancelled: boolean }[] | null;
};

/**
 * Named, not `*`: who submitted a listing (created_by) and moderators' notes are not readable
 * through the API (migration 20261213000001). Keep in step with ListingRow.
 */
const FIELDS = [
  'id',
  'slug',
  'title',
  'type',
  'category',
  'description',
  'organisation_id',
  'organiser_name',
  'place_id',
  'location_name',
  'address',
  'area',
  'lat',
  'lng',
  'nearest_mrt',
  'is_online',
  'starts_at',
  'ends_at',
  'when_text',
  'registration_opens_at',
  'registration_deadline',
  'price_type',
  'price_min',
  'price_max',
  'external_registration_url',
  'external_information_url',
  'eligibility_description',
  'minimum_age',
  'maximum_age',
  'commitment_type',
  'commitment_description',
  'required_skills',
  'tags',
  'image_path',
  'image_credit',
  'image_source_url',
  'image_representative',
  'status',
  'audience',
  'source_type',
  'source_url',
  'is_sample',
  'verified_at',
  'updated_at',
  'created_at',
] as const satisfies readonly (keyof ListingRow)[];

export const LISTING_COLUMNS = `${FIELDS.join(', ')}, organisation:organisations!opportunities_organisation_id_fkey(name, verified_at), occurrences:opportunity_occurrences(starts_at, ends_at, note, cancelled)`;

const num = (v: number | string | null) => (v === null ? null : Number(v));

export function toListing(r: ListingRow, imageUrl: (path: string) => string | null): Listing {
  const shown = photoShown(r.image_path, r.image_representative) ? r.image_path : null;
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    type: r.type,
    categoryKey: r.category,
    category: CATEGORY_LABELS[r.category] ?? r.category,
    description: r.description,
    status: r.status,
    friendsOnly: r.audience === 'friends',
    // A listing only counts as from a verified organiser when its organisation really is.
    organiserName: r.organisation?.name ?? r.organiser_name,
    organiserVerified: r.source_type === 'organiser' && !!r.organisation?.verified_at,
    sourceType: r.source_type,
    organisationId: r.organisation_id,
    placeId: r.place_id,
    locationName: r.location_name,
    address: r.address,
    area: r.area,
    nearestMrt: r.nearest_mrt,
    lat: r.lat,
    lng: r.lng,
    isOnline: r.is_online,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    whenText: r.when_text ?? null,
    registrationOpensAt: r.registration_opens_at,
    registrationDeadline: r.registration_deadline,
    priceType: r.price_type,
    priceMin: num(r.price_min),
    priceMax: num(r.price_max),
    registrationUrl: r.external_registration_url,
    informationUrl: r.external_information_url,
    eligibilityDescription: r.eligibility_description,
    minimumAge: r.minimum_age,
    maximumAge: r.maximum_age,
    commitmentType: r.commitment_type,
    commitmentDescription: r.commitment_description,
    requiredSkills: r.required_skills,
    tags: r.tags,
    // Representative photos are shown again, always labelled (ADR-057).
    imageUrl: shown ? imageUrl(shown) : null,
    imageThumbUrl:
      shown && /^(commons|community)\//.test(shown) ? imageUrl(`thumbs/${shown}`) : null,
    imageCredit: shown ? r.image_credit : null,
    photoAdded: !!shown?.startsWith('community/'),
    imageSourceUrl: shown ? r.image_source_url : null,
    imageRepresentative: !!shown && r.image_representative === true,
    sourceUrl: r.source_url,
    isSample: r.is_sample,
    verifiedAt: r.verified_at,
    createdAt: r.created_at ?? null,
    updatedAt: r.updated_at,
    occurrences: (r.occurrences ?? [])
      .map((o) => ({
        startsAt: o.starts_at,
        endsAt: o.ends_at,
        note: o.note,
        cancelled: o.cancelled,
      }))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  };
}

export type ParticipationRow = {
  opportunity_id: string;
  state: ParticipationState;
  reminders: boolean;
  calendar_added: boolean;
  note: string | null;
  updated_at: string;
};

export const toActivity = (r: ParticipationRow): ListingActivity => ({
  listingId: r.opportunity_id,
  state: r.state,
  reminders: r.reminders,
  calendarAdded: r.calendar_added,
  note: r.note,
  updatedAt: r.updated_at,
});

// Organisations ------------------------------------------------------------------------------

/** Named columns: who registered or verified an organisation is not granted (ADR-039). */
export const ORG_COLUMNS =
  'id, slug, name, kind, description, website_url, area, planning_area, logo_path, is_sample, verified_at, address, lat, lng, data_source, planning:planning_areas(region)';

export type OrgRow = {
  id: string;
  slug: string;
  name: string;
  kind: OrganisationKind;
  description: string | null;
  website_url: string | null;
  area: string | null;
  planning_area: string | null;
  logo_path: string | null;
  is_sample: boolean;
  verified_at: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  data_source: 'pa_open_data' | null;
  planning?: { region: string } | null;
};

export function toOrganisation(r: OrgRow, imageUrl: (path: string) => string): Organisation {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    kind: r.kind,
    description: r.description,
    websiteUrl: r.website_url,
    area: r.area,
    planningArea: r.planning_area,
    region: r.planning?.region ?? null,
    logoUrl: r.logo_path ? imageUrl(r.logo_path) : null,
    verified: !!r.verified_at,
    isSample: r.is_sample,
    address: r.address,
    location: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null,
    dataSource: r.data_source,
  };
}
