// GENERATED from packages/shared/src/schemas.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Zod schemas shared by the app, the web vote page and the edge functions (spec section 3).
 * Every limit here is mirrored by a CHECK constraint or SQL function in supabase/migrations,
 * so a client that skips validation is still stopped by the database.
 */
import { z } from 'zod';

import { PLACE_KIND_BY_KEY } from './placeKinds.ts';

import { PLACE_CATEGORIES, PLACE_TAGS } from './constants.ts';
import { containsProfanity, findProfanity, PROFANITY_MESSAGE } from './profanity.ts';

/** Adds the profanity check to every text field of an object schema (founder rule). */
const clean = <T extends z.ZodType>(schema: T) =>
  schema.superRefine((value, ctx) => {
    const hit = findProfanity(value);
    if (hit) ctx.addIssue({ code: 'custom', path: hit.path, message: hit.message });
  });

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const SHARE_CODE_RE = /^[0-9A-Za-z]{8}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_RE, '3 to 20 characters: lowercase letters, numbers and _')
  .refine((v) => !containsProfanity(v), PROFANITY_MESSAGE);

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Add a name')
  .max(30, 'Keep it under 30 characters')
  .refine((v) => !containsProfanity(v), PROFANITY_MESSAGE);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('That email looks off'));
/** A sign-in code: 6 digits by default; Supabase projects can send 6 to 10 (ADR-041). */
export const otpSchemaFor = (length: number) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${length}}$`), `Enter the ${length}-digit code`);
export const otpSchema = otpSchemaFor(6);
export const shareCodeSchema = z.string().regex(SHARE_CODE_RE, 'Invalid plan link');
/** The random token a guest's browser keeps in localStorage. Only its sha256 is stored. */
export const guestTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);

export const placeTagSchema = z.enum(PLACE_TAGS);
export const placeCategorySchema = z.enum(PLACE_CATEGORIES);
export const priceBandSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export const voteValueSchema = z.union([z.literal(-1), z.literal(0), z.literal(1)]);

/** Legacy place-option plans (kept for older plans' history). */
export const MIN_PLAN_OPTIONS = 1;
export const MAX_PLAN_OPTIONS = 8;

/** A plan is a timeline of 1 to 8 stops. */
export const MAX_PLAN_STOPS = 8;
export const MAX_NOTE_LENGTH = 200;

/** Where a stop is: a catalogue place, or any Singapore location (OneMap result or typed). */
export const stopLocationSchema = z
  .object({
    place_id: z.uuid().nullable().default(null),
    name: z.string().trim().min(1, 'Add a place').max(80),
    address: z.string().trim().max(200).nullable().default(null),
    lat: z.number().min(1.15).max(1.48).nullable().default(null),
    lng: z.number().min(103.6).max(104.1).nullable().default(null),
  })
  .refine((l) => (l.lat === null) === (l.lng === null), {
    message: 'That location is missing coordinates',
  });
export type StopLocationInput = z.input<typeof stopLocationSchema>;

export const stopSchema = z.object({
  starts_at: z.iso.datetime({ offset: true }).nullable().default(null),
  location: stopLocationSchema,
  note: z.string().trim().max(MAX_NOTE_LENGTH).nullable().default(null),
});
export type StopInput = z.input<typeof stopSchema>;

/** 'yes' = Going and 'no' = Can't make it (stored values kept for older plans). */
export const RESPONSE_VALUES = ['yes', 'interested', 'maybe', 'no'] as const;
export const RESPONSE_LABELS: Record<(typeof RESPONSE_VALUES)[number], string> = {
  yes: 'Going',
  interested: 'Interested',
  maybe: 'Maybe',
  no: 'Can’t make it',
};
/** A spontaneous invite, a plan with a date, or a vote between options. */
export const PLAN_KINDS = ['spontaneous', 'scheduled', 'decide'] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const MAX_PLAN_CHOICES = 6;
export type ResponseValue = (typeof RESPONSE_VALUES)[number];

const createPlanSchemaFields = z.object({
  title: z.string().trim().min(1, 'Give it a title').max(60),
  /** When suggestions close. Optional: null keeps them open until the organiser confirms. */
  vote_deadline: z.iso.datetime({ offset: true }).nullable().default(null),
  budget_max: priceBandSchema.nullable(),
  group_id: z.uuid().nullable().default(null),
  /** Friends picked one by one when no group is used. */
  invitee_ids: z.array(z.uuid()).max(50).default([]),
  stops: z.array(stopSchema).min(1, 'Add a place').max(MAX_PLAN_STOPS),
  /** 'vote': anyone in the plan can suggest a friend and a majority decides. */
  guest_list_mode: z.enum(['creator', 'vote']).default('creator'),
  kind: z.enum(PLAN_KINDS).default('scheduled'),
  /** Group decisions only: 2 to 6 options people vote between. */
  choices: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        place_id: z.uuid().nullable().default(null),
      }),
    )
    .max(MAX_PLAN_CHOICES)
    .default([]),
});
export type CreatePlanInput = z.input<typeof createPlanSchema>;

/** Edit changes only the fields it carries; add carries a whole stop (and where it goes). */
const suggestionSchemaFields = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('edit'),
    stop_id: z.uuid(),
    proposed: z
      .object({
        starts_at: z.iso.datetime({ offset: true }).nullable().optional(),
        location: stopLocationSchema.optional(),
        note: z.string().trim().max(MAX_NOTE_LENGTH).nullable().optional(),
      })
      .refine((p) => Object.keys(p).length > 0, { message: 'Change the time, place or note' }),
    note: z.string().trim().max(MAX_NOTE_LENGTH).nullable().default(null),
  }),
  z.object({
    kind: z.literal('add'),
    proposed: stopSchema.extend({
      position: z.number().int().min(1).max(MAX_PLAN_STOPS).optional(),
    }),
    note: z.string().trim().max(MAX_NOTE_LENGTH).nullable().default(null),
  }),
  z.object({
    kind: z.literal('remove'),
    stop_id: z.uuid(),
    note: z.string().trim().max(MAX_NOTE_LENGTH).nullable().default(null),
  }),
]);
export const suggestionSchema = clean(suggestionSchemaFields);
export type SuggestionInput = z.input<typeof suggestionSchema>;

/** What the web page sends to the plan-action edge function. */
export const planActionSchema = z.object({
  share_code: shareCodeSchema,
  /** Required for guests; ignored when the request carries a signed-in user. */
  guest_token: guestTokenSchema.optional(),
  display_name: displayNameSchema.optional(),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('respond'), value: z.enum(RESPONSE_VALUES) }),
    z.object({ type: z.literal('suggest'), suggestion: suggestionSchema }),
    z.object({ type: z.literal('vote_suggestion'), suggestion_id: z.uuid(), agree: z.boolean() }),
  ]),
});
export type PlanActionInput = z.input<typeof planActionSchema>;

/** Location search (OneMap proxy). */
/** Words to look up, or a pin dropped on the map to put a name to. */
export const locationSearchSchema = z.union([
  z.object({ query: z.string().trim().min(2).max(80) }),
  z.object({ lat: z.number().min(1.15).max(1.48), lng: z.number().min(103.6).max(104.1) }),
]);

export const castVoteSchema = z.object({
  share_code: shareCodeSchema,
  /** Required for guests; ignored when the request carries a signed-in user. */
  guest_token: guestTokenSchema.optional(),
  display_name: displayNameSchema,
  votes: z
    .array(z.object({ place_id: z.uuid(), value: voteValueSchema }))
    .min(1)
    .max(MAX_PLAN_OPTIONS),
});
export type CastVoteInput = z.input<typeof castVoteSchema>;

export const claimGuestSchema = z.object({ guest_token: guestTokenSchema });

export const REPORT_REASONS = ['closed', 'wrong_info', 'inappropriate', 'other'] as const;
export const reportSchema = z.object({
  place_id: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  note: z.string().trim().max(500).optional(),
});

/** One row of places.csv / the admin form. Coordinates may be blank before geocoding. */
export const placeRowSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase-words-with-dashes'),
  category: placeCategorySchema,
  description: z.string().trim().min(10).max(400),
  address: z.string().trim().min(5).max(200),
  postal_code: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .nullable(),
  area: z.string().trim().min(2).max(40),
  region: z.string().default('west'),
  lat: z.number().min(1.15).max(1.48).nullable(),
  lng: z.number().min(103.59).max(104.1).nullable(),
  nearest_mrt: z.string().nullable(),
  walk_minutes: z.number().int().min(0).max(120).nullable(),
  price_band: priceBandSchema,
  tags: z.array(placeTagSchema).default([]),
  indoor: z.boolean().default(false),
  opening_hours: z
    .record(
      z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
      z.array(z.tuple([z.string().regex(/^\d\d:\d\d$/), z.string().regex(/^\d\d:\d\d$/)])),
    )
    .nullable(),
  photo_path: z.string().nullable(),
  photo_credit: z.string().max(120).nullable(),
  google_place_id: z.string().nullable(),
  status: z.enum(['active', 'closed', 'hidden']).default('hidden'),
  last_verified_at: z.iso.date().nullable(),
  // Migration 20261223000003 (ADR-052).
  kind: z
    .string()
    .refine((k) => PLACE_KIND_BY_KEY.has(k), 'Pick a kind from the list')
    .nullable()
    .default(null),
  website: z
    .string()
    .trim()
    .max(300)
    .regex(/^https:\/\/\S+$/, 'Use the full https:// address')
    .nullable()
    .default(null),
});
export type PlaceRow = z.output<typeof placeRowSchema>;

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * 8-char base62 share code (62^8 ≈ 2.2e14). Rejection sampling keeps every character
 * equally likely. Pass crypto.getRandomValues from the runtime (Deno, browser, Node).
 */
/** `crypto.getRandomValues` from any runtime: fills the array in place. */
export type FillRandom = (a: Uint8Array<ArrayBuffer>) => unknown;

export function generateShareCode(getRandomValues: FillRandom): string {
  let out = '';
  while (out.length < 8) {
    const bytes = new Uint8Array(16);
    getRandomValues(bytes);
    for (const b of bytes) {
      if (b < 248 && out.length < 8) out += BASE62[b % 62];
    }
  }
  return out;
}

/** URL-safe random guest token (stored in localStorage; only its hash reaches the database). */
export function generateGuestToken(getRandomValues: FillRandom): string {
  const bytes = new Uint8Array(32);
  getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += BASE62[b % 62];
  return s + Date.now().toString(36);
}

/** First zod issue as a single friendly sentence. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Something in that form is not quite right';
}

// Listing submissions (spec 8.1, 8.2) ---------------------------------------------------------

/** What community members may submit. Places go through the places directory; projects through Phase 6. */
export const SUBMITTABLE_TYPES = [
  'workshop',
  'event',
  'volunteering',
  'competition',
  'programme',
  'community',
  'opportunity',
] as const;
export type SubmittableType = (typeof SUBMITTABLE_TYPES)[number];

/** Only plain https links (the database checks the same pattern). */
export const HTTPS_URL_RE = /^https:\/\/[^\s/$.?#][^\s]*$/;
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .regex(HTTPS_URL_RE, 'Use a full link starting with https://');
const optional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), s.nullable());

/** Pending submissions a person may have waiting at once, and per day (mirrored in SQL). */
export const MAX_PENDING_SUBMISSIONS = 5;
export const MAX_SUBMISSIONS_PER_DAY = 10;

const listingSubmissionSchemaFields = z
  .object({
    type: z.enum(SUBMITTABLE_TYPES),
    title: z.string().trim().min(3, 'Give it a title').max(140),
    category: z.string().regex(/^[a-z_]{2,40}$/, 'Pick a category'),
    description: z
      .string()
      .trim()
      .min(10, 'A sentence or two, in your own words')
      .max(2000, 'Keep it under 2,000 characters'),
    organiserName: z.string().trim().min(2, 'Who runs it?').max(120),
    isOnline: z.boolean(),
    locationName: optional(z.string().trim().max(140)),
    address: optional(z.string().trim().max(300)),
    area: optional(z.string().trim().max(80)),
    lat: z.number().min(1.15).max(1.48).nullable(),
    lng: z.number().min(103.6).max(104.1).nullable(),
    startsAt: z.iso.datetime({ offset: true }).nullable(),
    endsAt: z.iso.datetime({ offset: true }).nullable(),
    registrationDeadline: z.iso.datetime({ offset: true }).nullable(),
    priceType: z.enum(['free', 'paid', 'donation', 'varies']),
    priceMin: z.number().min(0).max(100000).nullable(),
    registrationUrl: optional(httpsUrl),
    /** Where the submitter saw it (a post, a website). Kept for the moderators. */
    sourceUrl: optional(httpsUrl),
    minimumAge: z.number().int().min(0).max(120).nullable(),
    /** Post on behalf of an organisation you belong to. Still reviewed before it goes live. */
    organisationId: z.string().min(1).max(64).nullable().optional(),
    /** friends: live at once, only you and your friends see it. public: reviewed, then anyone. */
    audience: z.enum(['public', 'friends']).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.audience === 'friends' && v.organisationId)
      ctx.addIssue({
        code: 'custom',
        path: ['audience'],
        message: 'Organisation listings are always public',
      });
    if (!v.isOnline && (v.lat === null || v.lng === null) && !v.locationName)
      ctx.addIssue({ code: 'custom', path: ['locationName'], message: 'Where is it?' });
    if ((v.lat === null) !== (v.lng === null))
      ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Pick the location again' });
    if (v.startsAt && v.endsAt && v.endsAt < v.startsAt)
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Ends before it starts' });
    if (v.priceType === 'paid' && v.priceMin === null)
      ctx.addIssue({ code: 'custom', path: ['priceMin'], message: 'How much?' });
    if (v.priceType === 'free' && v.priceMin !== null && v.priceMin > 0)
      ctx.addIssue({ code: 'custom', path: ['priceMin'], message: 'Free means no price' });
    if (
      v.type !== 'opportunity' &&
      v.type !== 'community' &&
      !v.startsAt &&
      !v.registrationDeadline
    )
      ctx.addIssue({ code: 'custom', path: ['startsAt'], message: 'When is it?' });
    if (!v.registrationUrl && !v.sourceUrl)
      ctx.addIssue({
        code: 'custom',
        path: ['sourceUrl'],
        message: 'Add a link so people (and our reviewers) can check it',
      });
    if (/^\s*sample\b/i.test(v.title))
      ctx.addIssue({ code: 'custom', path: ['title'], message: 'That word is reserved' });
  });
export type ListingSubmission = z.infer<typeof listingSubmissionSchema>;

/** A URL-safe slug from a title plus a random suffix, e.g. "screen-printing-basics-k3f9qa". */
export function submissionSlug(title: string, suffix: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return `${base || 'listing'}-${suffix.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
}

// Community projects (Phase 6, ADR-036) ------------------------------------------------------------

export const PROJECT_STAGES = ['idea', 'starting', 'running', 'wrapping_up', 'finished'] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];
export const PROJECT_STAGE_LABELS: Record<ProjectStage, string> = {
  idea: 'Just an idea',
  starting: 'Getting started',
  running: 'Up and running',
  wrapping_up: 'Wrapping up',
  finished: 'Finished',
};

export const APPLICATION_STATUSES = ['submitted', 'accepted', 'declined', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Waiting for an answer',
  accepted: 'Accepted',
  declined: 'Not this time',
  withdrawn: 'Withdrawn',
};

/** Why someone cannot apply in the app (project_apply_block() in SQL), in plain words. */
export const APPLY_BLOCK_TEXT: Record<string, string> = {
  sign_in: 'Sign in to apply.',
  own_project: 'This is your project.',
  not_open: 'This project is not taking applications right now.',
  already_applied: 'You have applied. Track it under Community, Projects.',
  too_young: 'This project is for people aged 18 and over.',
  too_old: 'This project is for people under 18.',
  age_band:
    'For safety, applications in the app only go between people in the same age group. Contact the organiser through an official link instead.',
  external: 'This project does not take applications in the app.',
};

/** Limits mirrored in SQL. */
export const MAX_PROJECT_ROLES = 12;
export const MAX_SKILLS = 10;
export const MAX_WAITING_APPLICATIONS = 10;

const skill = z.string().trim().min(1).max(40);

export const projectRoleSchema = z.object({
  title: z.string().trim().min(2, 'Name the role').max(80),
  description: optional(z.string().trim().max(500)),
  skills: z.array(skill).max(MAX_SKILLS, `Up to ${MAX_SKILLS} skills`),
  commitment: optional(z.string().trim().max(120)),
  slots: z.number().int().min(1, 'At least 1').max(50, 'Up to 50'),
});
export type ProjectRoleInput = z.infer<typeof projectRoleSchema>;

const projectSubmissionSchemaFields = z
  .object({
    title: z.string().trim().min(3, 'Give it a title').max(140),
    category: z.string().regex(/^[a-z_]{2,40}$/, 'Pick a category'),
    description: z
      .string()
      .trim()
      .min(10, 'What is the project? A sentence or two')
      .max(2000, 'Keep it under 2,000 characters'),
    mission: optional(z.string().trim().min(10, 'A little longer, please').max(500)),
    organiserName: z.string().trim().min(2, 'Who is running it?').max(120),
    stage: z.enum(PROJECT_STAGES),
    isOnline: z.boolean(),
    locationName: optional(z.string().trim().max(140)),
    address: optional(z.string().trim().max(300)),
    area: optional(z.string().trim().max(80)),
    lat: z.number().min(1.15).max(1.48).nullable(),
    lng: z.number().min(103.6).max(104.1).nullable(),
    startsAt: z.iso.datetime({ offset: true }).nullable(),
    endsAt: z.iso.datetime({ offset: true }).nullable(),
    commitmentType: z.enum(['one_off', 'recurring', 'ongoing', 'flexible']).nullable(),
    commitmentDescription: optional(z.string().trim().max(300)),
    skills: z.array(skill).max(20),
    minimumAge: z.number().int().min(0).max(120).nullable(),
    infoUrl: optional(httpsUrl),
    howToApply: optional(z.string().trim().max(500)),
    /** Shown only to people you accept: how to reach the team next. */
    nextSteps: z
      .string()
      .trim()
      .min(10, 'Tell accepted people how to reach you next')
      .max(500, 'Keep it under 500 characters'),
    roles: z
      .array(projectRoleSchema)
      .min(1, 'Add at least one role')
      .max(MAX_PROJECT_ROLES, `Up to ${MAX_PROJECT_ROLES} roles`),
  })
  .superRefine((v, ctx) => {
    if ((v.lat === null) !== (v.lng === null))
      ctx.addIssue({ code: 'custom', path: ['lat'], message: 'Pick the location again' });
    if (v.startsAt && v.endsAt && v.endsAt < v.startsAt)
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Ends before it starts' });
    if (/^\s*sample\b/i.test(v.title))
      ctx.addIssue({ code: 'custom', path: ['title'], message: 'That word is reserved' });
  });
export type ProjectSubmission = z.infer<typeof projectSubmissionSchema>;

const applicationSchemaFields = z.object({
  /** The database checks the role belongs to the project and is open. */
  roleId: z.string().min(1).max(64).nullable(),
  message: z
    .string()
    .trim()
    .min(10, 'A sentence or two about why you’d like to join')
    .max(1000, 'Keep it under 1,000 characters'),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;

const projectUpdateSchemaFields = z.object({
  body: z.string().trim().min(2, 'Write something').max(1000, 'Keep it under 1,000 characters'),
});

// Every user-written form is checked for profanity as a whole (founder rule, 2026-12-08).
export const createPlanSchema = clean(createPlanSchemaFields);
export const listingSubmissionSchema = clean(listingSubmissionSchemaFields);
export const projectSubmissionSchema = clean(projectSubmissionSchemaFields);
export const applicationSchema = clean(applicationSchemaFields);
export const projectUpdateSchema = clean(projectUpdateSchemaFields);
