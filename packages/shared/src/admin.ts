/**
 * Listing moderation helpers (spec v2 Phase 7, sections 7.4, 8.3, 8.4): the listings CSV format,
 * duplicate detection, the expiry rule and freshness checks. Pure, so the admin dashboard, the
 * app and the tests all agree. The expiry rule is mirrored in SQL (listing_is_over() in
 * migration 20261215000001); keep the two in step.
 */
import { z } from 'zod';

import { parseCsv } from './csv.ts';
import {
  CATEGORIES,
  COMMITMENT_TYPES,
  OPPORTUNITY_TYPES,
  PRICE_TYPES,
  STALE_AFTER_DAYS,
  type OpportunityType,
} from './opportunities.ts';
import { INTEREST_KEYS, MAX_INTERESTS } from './interests.ts';
import { HTTPS_URL_RE, submissionSlug } from './schemas.ts';

// Reports -------------------------------------------------------------------------------------

export const LISTING_REPORT_REASONS = [
  'wrong_info',
  'expired',
  'cancelled',
  'inappropriate',
  'scam',
  'duplicate',
  'other',
] as const;
export type ListingReportReason = (typeof LISTING_REPORT_REASONS)[number];
export const LISTING_REPORT_LABELS: Record<ListingReportReason, string> = {
  wrong_info: 'Details are wrong',
  expired: 'It already happened or closed',
  cancelled: 'It was cancelled',
  inappropriate: 'Inappropriate',
  scam: 'Looks like a scam',
  duplicate: 'Listed twice',
  other: 'Something else',
};

// Organisations -------------------------------------------------------------------------------

export const ORGANISATION_KINDS = [
  'community_group',
  'nonprofit',
  'school',
  'government',
  'company',
  'interest_group',
  'community_club',
  'other',
] as const;
export type OrganisationKind = (typeof ORGANISATION_KINDS)[number];
export const ORGANISATION_KIND_LABELS: Record<OrganisationKind, string> = {
  community_group: 'Community group',
  nonprofit: 'Non-profit or charity',
  school: 'School or school club',
  government: 'Government or statutory board',
  company: 'Company',
  interest_group: 'Interest group',
  community_club: 'Community Club',
  other: 'Other',
};
/** Kinds people can register themselves. Community clubs are added by admins and claimed (ADR-039). */
export const REQUESTABLE_ORGANISATION_KINDS = ORGANISATION_KINDS.filter(
  (k) => k !== 'community_club',
);

export const organisationRequestSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  kind: z
    .enum(ORGANISATION_KINDS)
    .refine((k) => k !== 'community_club', 'Community clubs are added by the Hangoutz team'),
  description: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(2000).nullable(),
  ),
  websiteUrl: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .trim()
      .max(500)
      .regex(HTTPS_URL_RE, 'Use a full link starting with https://')
      .nullable(),
  ),
  area: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(80).nullable(),
  ),
});
export type OrganisationRequest = z.infer<typeof organisationRequestSchema>;

// Expiry and freshness ------------------------------------------------------------------------

const DAY = 86_400_000;
/** Types whose history is worth keeping, never archived automatically. */
export const NEVER_EXPIRES: readonly OpportunityType[] = ['project', 'community', 'place'];

export type ExpiryInput = {
  status: string;
  type: string;
  startsAt: string | null;
  endsAt: string | null;
  registrationDeadline: string | null;
  /** Start (or end) times of sessions that are not cancelled. */
  occurrences?: readonly string[];
  /** 'annual' listings are never archived; their dates are cleared instead (migration 20261220000003). */
  tags?: readonly string[];
};

/** True when a published listing is clearly over and should be archived (not deleted). */
export function shouldArchive(l: ExpiryInput, now: number): boolean {
  if (l.status !== 'published' || NEVER_EXPIRES.includes(l.type as OpportunityType)) return false;
  if (l.tags?.includes('annual')) return false;
  if ((l.occurrences ?? []).some((t) => Date.parse(t) >= now - DAY)) return false;
  const last = l.endsAt ?? l.startsAt;
  if (last) return Date.parse(last) < now - DAY;
  if (l.registrationDeadline) return Date.parse(l.registrationDeadline) < now - 30 * DAY;
  return false;
}

/** Published, real listings nobody has re-checked for a while (spec 8.4 "requires verification"). */
export function needsCheck(
  l: { status: string; isSample: boolean; verifiedAt: string | null },
  now: number,
  days = STALE_AFTER_DAYS,
): boolean {
  if (l.status !== 'published' || l.isSample) return false;
  return !l.verifiedAt || Date.parse(l.verifiedAt) < now - days * DAY;
}

// Duplicates ----------------------------------------------------------------------------------

/** Lower case, no accents, no "SAMPLE ·", punctuation and filler words removed. */
export function normaliseTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^sample\s*·\s*/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .join(' ');
}
const STOP = new Set([
  'the',
  'a',
  'an',
  'and',
  'of',
  'for',
  'at',
  'in',
  'on',
  'to',
  'with',
  '2026',
  '2027',
]);

function words(t: string): Set<string> {
  return new Set(normaliseTitle(t).split(' ').filter(Boolean));
}
/** Share of words in common (Jaccard), 0 to 1. */
export function titleSimilarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

/** Normalised link for comparison: no protocol, www, trailing slash, query or fragment. */
export function normaliseUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  const s = u
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  return s || null;
}

export type DuplicateCandidate = {
  id?: string;
  title: string;
  startsAt: string | null;
  registrationUrl: string | null;
  infoUrl?: string | null;
  sourceUrl?: string | null;
};
export type DuplicateMatch = { id: string; title: string; why: string };

const sgDay = (iso: string) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * Listings that look like the same opportunity: the same registration link, or a near-identical
 * title on the same Singapore day (or with no date on either). Suggestions for a person to judge;
 * nothing is merged automatically.
 */
export function findDuplicates(
  c: DuplicateCandidate,
  existing: readonly (DuplicateCandidate & { id: string })[],
): DuplicateMatch[] {
  const links = new Set(
    [c.registrationUrl, c.infoUrl, c.sourceUrl].map(normaliseUrl).filter((x): x is string => !!x),
  );
  const out: DuplicateMatch[] = [];
  for (const e of existing) {
    if (c.id && e.id === c.id) continue;
    const reg = normaliseUrl(e.registrationUrl);
    const sameLink = reg !== null && links.has(reg) && normaliseUrl(c.registrationUrl) === reg;
    const sim = titleSimilarity(c.title, e.title);
    const sameDay =
      c.startsAt && e.startsAt
        ? sgDay(c.startsAt) === sgDay(e.startsAt)
        : !c.startsAt && !e.startsAt;
    if (sameLink && (sim >= 0.3 || sameDay))
      out.push({ id: e.id, title: e.title, why: 'Same registration link' });
    else if (sim >= 0.75 && sameDay)
      out.push({ id: e.id, title: e.title, why: c.startsAt ? 'Same name, same day' : 'Same name' });
    else if (sim === 1 && !sameDay)
      out.push({ id: e.id, title: e.title, why: 'Same name, different date' });
  }
  return out;
}

// CSV import ----------------------------------------------------------------------------------

export const LISTING_CSV_COLUMNS = [
  'title',
  'type',
  'category',
  'description',
  'organiser_name',
  'organisation_slug',
  'location_name',
  'address',
  'area',
  'postal_code',
  'lat',
  'lng',
  'nearest_mrt',
  'is_online',
  'starts_at',
  'ends_at',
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
  'tags',
  'source_type',
  'source_url',
  'image_credit',
] as const;
export const LISTING_CSV_REQUIRED = [
  'title',
  'type',
  'category',
  'description',
  'organiser_name',
] as const;

const blank = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v;
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).nullable());
const num = (min: number, max: number) =>
  z.preprocess(
    (v) => (blank(v) === null ? null : Number(v)),
    z.number().min(min).max(max).nullable(),
  );
const int = (min: number, max: number) =>
  z.preprocess(
    (v) => (blank(v) === null ? null : Number(v)),
    z.number().int().min(min).max(max).nullable(),
  );
const url = z.preprocess(
  blank,
  z.string().trim().max(500).regex(HTTPS_URL_RE, 'must start with https://').nullable(),
);
/** Dates as ISO 8601 with an offset, or "YYYY-MM-DD HH:mm" read as Singapore time. */
const when = z.preprocess(
  (v) => {
    const s = blank(v);
    if (s === null || typeof s !== 'string') return s;
    const t = s.trim();
    const local = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?$/.exec(t);
    return local ? `${local[1]}T${local[2] ?? '00:00'}:00+08:00` : t;
  },
  z.iso.datetime({ offset: true }).nullable(),
);
const bool = z.preprocess((v) => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : v;
  if (s === '' || s === null || s === undefined) return false;
  if (['true', 'yes', 'y', '1'].includes(s as string)) return true;
  if (['false', 'no', 'n', '0'].includes(s as string)) return false;
  return s;
}, z.boolean());
const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [string, ...string[]];

export const listingCsvRowSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    type: z.enum(OPPORTUNITY_TYPES),
    category: z.enum(CATEGORY_KEYS),
    description: z.string().trim().min(10).max(5000),
    organiser_name: z.string().trim().min(2).max(120),
    organisation_slug: text(80),
    location_name: text(140),
    address: text(300),
    area: text(80),
    postal_code: z.preprocess(
      blank,
      z
        .string()
        .regex(/^[0-9]{6}$/, '6 digits')
        .nullable(),
    ),
    lat: num(1.15, 1.48),
    lng: num(103.6, 104.1),
    nearest_mrt: text(80),
    is_online: bool,
    starts_at: when,
    ends_at: when,
    registration_deadline: when,
    price_type: z.preprocess(blank, z.enum(PRICE_TYPES).nullable()),
    price_min: num(0, 100000),
    price_max: num(0, 100000),
    external_registration_url: url,
    external_information_url: url,
    eligibility_description: text(500),
    minimum_age: int(0, 120),
    maximum_age: int(0, 120),
    commitment_type: z.preprocess(blank, z.enum(COMMITMENT_TYPES).nullable()),
    commitment_description: text(300),
    tags: z.preprocess(
      (v) =>
        typeof v === 'string'
          ? v
              .replace(/^\{|\}$/g, '')
              .split(/[,;|]/)
              .map((t) => t.trim())
              .filter(Boolean)
          : (v ?? []),
      z
        .array(
          z.string().refine((t) => INTEREST_KEYS.includes(t), {
            message: 'tags must be interest keys (see docs/content-management.md)',
          }),
        )
        .max(MAX_INTERESTS)
        .transform((t) => [...new Set(t)]),
    ),
    source_type: z.preprocess(
      (v) => blank(v) ?? 'admin',
      z.enum(['admin', 'external', 'organiser']),
    ),
    source_url: url,
    image_credit: text(200),
  })
  .superRefine((v, ctx) => {
    if ((v.lat === null) !== (v.lng === null))
      ctx.addIssue({ code: 'custom', path: ['lat'], message: 'give both lat and lng, or neither' });
    if (v.starts_at && v.ends_at && v.ends_at < v.starts_at)
      ctx.addIssue({ code: 'custom', path: ['ends_at'], message: 'ends before it starts' });
    if (v.price_min !== null && v.price_max !== null && v.price_max < v.price_min)
      ctx.addIssue({ code: 'custom', path: ['price_max'], message: 'below price_min' });
    if ((v.price_min !== null || v.price_max !== null) && !v.price_type)
      ctx.addIssue({ code: 'custom', path: ['price_type'], message: 'needed with a price' });
    if (v.minimum_age !== null && v.maximum_age !== null && v.maximum_age < v.minimum_age)
      ctx.addIssue({ code: 'custom', path: ['maximum_age'], message: 'below minimum_age' });
    if (v.source_type === 'external' && !v.source_url)
      ctx.addIssue({ code: 'custom', path: ['source_url'], message: 'external listings need it' });
    if (v.source_type === 'organiser' && !v.organisation_slug)
      ctx.addIssue({
        code: 'custom',
        path: ['organisation_slug'],
        message: 'organiser listings need it',
      });
    if (/^\s*sample\b/i.test(v.title))
      ctx.addIssue({ code: 'custom', path: ['title'], message: 'imports cannot be samples' });
  });
export type ListingCsvRow = z.infer<typeof listingCsvRowSchema>;
export type ParsedListingRow = { line: number; row: ListingCsvRow };
export type ListingCsvError = { line: number; message: string };

/**
 * Parses a listings spreadsheet exported as CSV. The header row names the columns (any order;
 * unknown columns are reported, missing optional ones are blank). Every row is checked against
 * the same rules as the database, with errors per line.
 */
export function parseListingsCsv(textIn: string): {
  rows: ParsedListingRow[];
  errors: ListingCsvError[];
} {
  const grid = parseCsv(textIn);
  const errors: ListingCsvError[] = [];
  const rows: ParsedListingRow[] = [];
  if (!grid.length) return { rows, errors: [{ line: 1, message: 'The file is empty' }] };
  const header = grid[0]!.map((h) => h.trim().toLowerCase());
  const known = new Set<string>(LISTING_CSV_COLUMNS);
  const unknown = header.filter((h) => h && !known.has(h));
  if (unknown.length) errors.push({ line: 1, message: `Unknown columns: ${unknown.join(', ')}` });
  const missing = LISTING_CSV_REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) {
    errors.push({ line: 1, message: `Missing columns: ${missing.join(', ')}` });
    return { rows, errors };
  }
  grid.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const obj: Record<string, string> = {};
    header.forEach((h, j) => {
      if (known.has(h)) obj[h] = cells[j] ?? '';
    });
    const r = listingCsvRowSchema.safeParse(obj);
    if (r.success) rows.push({ line, row: r.data });
    else
      errors.push({
        line,
        message: r.error.issues.map((x) => `${x.path.join('.') || 'row'}: ${x.message}`).join('; '),
      });
  });
  return { rows, errors };
}

/** The opportunities row to insert for an imported line. Imports always start pending. */
export function csvRowToInsert(
  r: ListingCsvRow,
  opts: { organisationId: string | null; slugSuffix: string },
) {
  return {
    slug: submissionSlug(r.title, opts.slugSuffix),
    title: r.title,
    type: r.type,
    category: r.category,
    description: r.description,
    organiser_name: r.organiser_name,
    organisation_id: opts.organisationId,
    location_name: r.location_name,
    address: r.address,
    area: r.area,
    postal_code: r.postal_code,
    lat: r.lat,
    lng: r.lng,
    nearest_mrt: r.nearest_mrt,
    is_online: r.is_online,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    registration_deadline: r.registration_deadline,
    price_type: r.price_type,
    price_min: r.price_min,
    price_max: r.price_max,
    external_registration_url: r.external_registration_url,
    external_information_url: r.external_information_url,
    eligibility_description: r.eligibility_description,
    minimum_age: r.minimum_age,
    maximum_age: r.maximum_age,
    commitment_type: r.commitment_type,
    commitment_description: r.commitment_description,
    tags: r.tags,
    source_type: r.source_type,
    source_url: r.source_url,
    image_credit: r.image_credit,
    status: 'pending' as const,
  };
}
