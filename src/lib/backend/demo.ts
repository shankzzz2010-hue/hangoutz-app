/**
 * Demo backend: the whole app on in-memory sample data, so it runs with no Supabase project,
 * no keys and no cost. It follows the same rules as the database (friends-only hearts,
 * private toggle, blocked users hidden, voting closes when locked) so screens behave the same.
 *
 * Sign in with any email; the code is always 123456. Data persists in localStorage on web.
 */
import {
  APPLY_BLOCK_TEXT,
  applicationSchema,
  CATEGORY_LABELS,
  listingSubmissionSchema,
  LISTING_REPORT_REASONS,
  organisationRequestSchema,
  type ListingReportReason,
  MAX_WAITING_APPLICATIONS,
  projectSubmissionSchema,
  projectUpdateSchema,
  type ApplicationStatus,
  type ProjectStage,
  MAX_PENDING_SUBMISSIONS,
  MAX_SUBMISSIONS_PER_DAY,
  SAMPLE_LISTINGS,
  SAMPLE_ORGANISATION_LINKS,
  ORGANISATION_RELATIONS,
  type OrganisationRelation,
  SAMPLE_ORGANISATIONS,
  COMMUNITY_CLUBS,
  shouldArchive,
  submissionSlug,
  SAMPLE_PLACES,
  sampleTimes,
  ageBand,
  type AgeBand,
  interestByKey,
  kindLabel,
  type FriendSummary,
  birthYearRange,
  generateShareCode,
  MAX_INTERESTS,
  MAX_PLAN_STOPS,
  type ParticipationState,
  customInterestsSchema,
  type PriceBand,
  type ResponseValue,
  type PlanKind,
  type NoteKind,
  type SampleListing,
  type SamplePlace,
  noteBodySchema,
  noteHours,
  suggestKind,
  containsProfanity,
  PROFANITY_MESSAGE,
  pinName,
  sgDate,
  RADAR_WEEKLY_GOAL,
  type RadarDraft,
  MAX_PUBLIC_STOPS,
  MIN_PUBLIC_STOPS,
  publicCopy,
  publicWords,
  publicWordsProblem,
  type SharedPlan,
  type PublicPreview,
  nicheOf,
} from '@kaki/shared';

import { Asset } from 'expo-asset';

import { PLANNING_AREAS } from '../../features/map/planningAreas';
import { kv } from '../storage';
import { DEMO_CODE, DEMO_TOUR_EMAIL } from './demoAccount';
import demoContent from './demoContent.json';
import { openHoursReady, openToPlace, searchOpenRows, SURE, withOpenHours, withOpenPlaces } from './openPlaces'; // prettier-ignore
import { searchLandmarks } from './landmarks';
import { toListing, type ListingRow } from './listingRows';
import { fallbackPhotos, placeFromRow, type PlaceRow } from './placeRows';
import { clientExploreFeed } from './exploreEntries';
import { canEditPlan } from './planCollab';
import {
  deviceDeps,
  loadOpenPlaces,
  editOnDevice,
  generateOnDevice,
  optionsOnDevice,
} from '@/features/aiplanner/device';
import { localPlan } from './plannerCandidates';
import { FEATURES } from '../features';
import {
  effectiveListingVisibility,
  MAX_GROUP_LISTING_NOTE,
  MAX_TRACKER_NOTE_LENGTH,
  UserFacingError,
  type Applicant,
  type ApplyBlock,
  type Backend,
  type Collection,
  type PlacePhoto,
  type CollectionInput,
  type CollectionPermission,
  type CollectionRole,
  type CollectionVisibility,
  type Listing,
  type MyOrganisation,
  type Organisation,
  type ProjectCardInfo,
  type ProjectInfo,
  type ProjectRole,
  type ListingActivity,
  type FriendsOverview,
  type Conversation,
  type Group,
  type GroupListing,
  type Message,
  type Nomination,
  type NominationStatus,
  type Person,
  type Place,
  type PlanDetail,
  type PlanListItem,
  type PlanStop,
  type PlanTimeline,
  type StopChange,
  type StopLocation,
  type SuggestionDraft,
  type SuggestionKind,
  type SuggestionStatus,
  type Gender,
  type HiddenThing,
  MAX_DRAFT_ITEMS,
  type PlaceReview,
  type MyFind,
  type PlanDraft,
  type RatingInput,
  type MyBasics,
  type Profile,
  type PublicPlan,
  type Relation,
  type Session,
  type StatusNote,
  type PlanRole,
  type PlanCollab,
  type StopExtra,
  MAX_ASK_LENGTH,
  UNDECIDED_PLACE,
  type PlanCard,
  type PlanAudience,
  MyPublicPlan,
  PublicWords,
} from './types';
import {
  cleanCollectionDescription,
  cleanCollectionName,
  countsFromHearts,
  sharedFromHearts,
} from '../../features/saved/logic';

export { DEMO_CODE, DEMO_TOUR_EMAIL };
const STORE_KEY = 'hangoutz.demo.v12'; // v12: two close friends; v11: friends ask you out in messages; v10: you are invited to Cheryl's plan; v9: friends renamed
const ME = 'demo-me';
const LATENCY_MS = 120;

type Friendship = { a: string; b: string; status: 'pending' | 'accepted' | 'blocked' };
/** Shared by SAMPLE people, and labelled so. The places are real. */
const SAMPLE_SHARED: SharedPlan[] = [
  {
    id: 'sample-shared-1',
    title: 'SAMPLE · Tiles, then a hawker lunch',
    note: 'Go when it opens and you get the galleries to yourselves.',
    vibe: 'arty',
    time_of_day: 'morning',
    half_hours: 7,
    budget: 'under_20',
    stops: [
      { place_id: 'd6bf3ad6-58ec-4595-afae-fc493fbd047d', kind: 'activity', minutes: 120 },
      { place_id: '100380be-32e7-40f3-b63e-5f61370d5152', kind: 'lunch', minutes: 60 },
    ],
    hearted: false,
    mine: false,
  },
  {
    id: 'sample-shared-2',
    title: 'SAMPLE · Sea breeze and satay',
    note: null,
    vibe: 'water',
    time_of_day: 'afternoon',
    half_hours: 8,
    budget: 'under_20',
    stops: [
      { place_id: 'f29878ca-d1f5-42fe-bddd-1095e16651aa', kind: 'activity', minutes: 150 },
      { place_id: '724df8f6-f267-4e70-a21b-dd7d20fc3bbf', kind: 'dinner', minutes: 75 },
    ],
    hearted: false,
    mine: false,
  },
];

type DemoPlan = {
  id: string;
  creatorId: string;
  title: string;
  startsAt: string | null;
  voteDeadline: string | null;
  groupId: string | null;
  inviteeIds: string[];
  shareCode: string;
  status: 'voting' | 'locked' | 'cancelled';
  createdAt: string;
  budgetMax: PriceBand | null;
  guestListMode?: 'creator' | 'vote';
  kind?: PlanKind;
  archivedAt?: string | null;
  /** Editing together (overhaul P2): bumped on every itinerary save. */
  version?: number;
  visibility?: 'private' | 'friends';
  participantsCanEdit?: boolean;
  /** Roles other than the default 'participant', by user id. */
  roles?: Record<string, PlanRole>;
  /** The planner's first suggestion, kept once. */
  snapshot?: unknown;
  /** Sent as a message (plan_messages). */
  ask?: { body: string; audience: PlanAudience; people: string[]; at: string };
  /** Group decisions: options and the voter ids who picked each. */
  choices?: {
    id: string;
    position: number;
    label: string;
    placeId: string | null;
    voterIds: string[];
  }[];
};
type DemoStop = {
  id: string;
  planId: string;
  position: number;
  startsAt: string | null;
  location: StopLocation;
  note: string | null;
  extra?: StopExtra;
  /** The top of our own price range, for a copy that is shared. */
  topPrice?: number;
};
type DemoResponse = { voterId: string; planId: string; value: ResponseValue; at: string };
type DemoSuggestion = {
  id: string;
  planId: string;
  authorId: string;
  kind: SuggestionKind;
  stopId: string | null;
  proposed: (StopChange & { position?: number }) | null;
  note: string | null;
  status: SuggestionStatus;
  createdAt: string;
  /** voter id -> agree */
  votes: Record<string, boolean>;
};
type DemoConversation = {
  id: string;
  kind: 'dm' | 'group' | 'plan';
  groupId: string | null;
  planId?: string | null;
  memberIds: string[];
};
type DemoMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  planId?: string | null;
};
type DemoNomination = {
  planId: string;
  nomineeId: string;
  byId: string;
  status: NominationStatus;
  votes: Record<string, boolean>;
};
type Voter = {
  id: string;
  planId: string;
  userId: string | null;
  guestToken: string | null;
  displayName: string;
  createdAt: string;
};

type DemoProject = {
  /** Who runs it: the demo person, another demo person, or nobody (applications off). */
  creatorId: string | null;
  mission: string | null;
  stage: ProjectStage;
  accepting: boolean;
  howToApply: string | null;
  nextSteps: string | null;
  roles: ProjectRole[];
  updates: { id: string; body: string; createdAt: string }[];
};
type DemoApplication = {
  id: string;
  projectId: string;
  roleId: string | null;
  applicantId: string;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
  decidedAt: string | null;
};

/**
 * Demo only: a SAMPLE project "you" run, so the applicant tracker has something in it. Never in
 * the database seed (it needs a creator account).
 */
const DEMO_OWN_PROJECT: SampleListing = {
  id: '5a000000-0000-4000-8000-000000000099',
  slug: 'sample-your-book-swap',
  title: 'SAMPLE · Your project: void deck book swap',
  type: 'project',
  category: 'community',
  description:
    'A shelf at the void deck where neighbours leave a book and take a book. This sample shows what running a project looks like: the applications below are made up.',
  organiserName: 'Sample (you)',
  sourceType: 'community',
  locationName: 'Sample void deck',
  area: 'Toa Payoh',
  nearestMrt: 'Braddell',
  lat: 1.3405,
  lng: 103.8466,
  isOnline: false,
  timing: { startDay: -20, days: 120 },
  priceType: 'free',
  priceMin: null,
  priceMax: null,
  registrationUrl: null,
  minimumAge: 13,
  maximumAge: null,
  eligibilityDescription: null,
  commitmentType: 'flexible',
  commitmentDescription: 'An hour a week, when it suits you',
  requiredSkills: ['Carpentry', 'Posters'],
  tags: ['reading'],
  verifiedDaysAgo: null,
  status: 'published',
};

type DemoCollection = {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  visibility: CollectionVisibility;
  coverPlaceId: string | null;
  places: { placeId: string; addedBy: string; at: string }[];
  members: { userId: string; permission: CollectionPermission }[];
  updatedAt: string;
};

function sampleRadarDrafts(): RadarDraft[] {
  // prettier-ignore
  const base: RadarDraft = {
    id: 'radar-1', origin: 'research', target: 'place', name: 'SAMPLE · Print Room', why: 'Print your own poster on an old press.',
    description: 'A sample draft: not a real place.', category: 'workshop', kind: null, place_id: null, place_name: null,
    place_photo: null, location_name: null, address: '1 Sample Street', postal_code: null, area: 'Queenstown', region: 'central',
    lat: 1.294, lng: 103.806, starts_on: null, ends_on: null, opened_on: null, when_text: null, price_type: 'paid', price_min: 20,
    price_max: 30, price_text: '$20 to $30', minimum_age: null, hidden_gem: true, source_url: 'https://example.com/print-room',
    source_name: 'SAMPLE · Print Room', checked_on: '2026-12-25', photo_path: null, photo_credit: null, photo_source_url: null,
    scout: false, credit_name: null,
  };
  // prettier-ignore
  return [
    base,
    { ...base, id: 'radar-2', origin: 'person', name: 'SAMPLE · Rooftop garden', why: 'Quiet, and hardly anyone goes up there.', source_url: null, source_name: null, price_type: null, price_min: null, price_max: null, price_text: null, hidden_gem: false, category: null, scout: true, credit_name: 'Mei' },
    { ...base, id: 'radar-3', target: 'event', name: 'SAMPLE · Saturday sketch walk', why: 'Draw a different street every week.', category: 'arts_culture', when_text: 'Saturdays, 9am', price_type: 'free', price_min: null, price_max: null, price_text: null },
  ];
}

type DemoRating = RatingInput & { id: string; userId: string; place: string; at: string };

type State = {
  session: Session | null;
  users: Profile[];
  friendships: Friendship[];
  hearts: { userId: string; placeId: string }[];
  visits: { userId: string; placeId: string; on: string }[];
  groups: { id: string; name: string; ownerId: string; memberIds: string[] }[];
  plans: DemoPlan[];
  voters: Voter[];
  stops: DemoStop[];
  responses: DemoResponse[];
  suggestions: DemoSuggestion[];
  guestHearts: { token: string; placeId: string }[];
  reports: { placeId: string; reason: string; note?: string }[];
  conversations: DemoConversation[];
  messages: DemoMessage[];
  reads: Record<string, string>;
  messageReports: { messageId: string; reason: string; bodyCopy: string }[];
  nominations: DemoNomination[];
  /** Private, like profile_private: only the band ever leaves this map. */
  birthYears: Record<string, number>;
  /** Yours alone, like profile_private and not_for_me. */
  basics?: { gender: Gender | null; homeArea: string | null; under18Until: number | null };
  hidden?: HiddenThing[];
  ratings?: DemoRating[];
  /** Ids of people whose comments you no longer want to see. */
  muted?: string[];
  drafts?: PlanDraft[];
  /** What you told us about. Nobody reviews it in the demo. */
  finds?: MyFind[];
  /** Plans you shared, as the copy everyone would see. */
  shared?: MyPublicPlan[];
  sharedHearts?: string[];
  /** Yours alone, like close_friends. */
  closeFriends?: string[];
  /** The signed-in person's own listing tracker (opportunity_participation). */
  activity: ListingActivity[];
  /** Other demo people's saved/interested listings (theirs; only friends' shared ones are shown). */
  othersActivity: { userId: string; listingId: string; state: ParticipationState }[];
  /** Listings shared to a group's list. */
  groupListings: {
    groupId: string;
    listingId: string;
    addedBy: string;
    note: string | null;
    createdAt: string;
  }[];
  /** Listings people submitted for review (pending until a moderator acts; there is none in demo). */
  submissions: {
    ownerId: string;
    listing: Listing;
    createdAt: string;
    rejectionReason: string | null;
  }[];
  /** Project details by listing id (sample projects, yours, and ones you submitted). */
  projects: Record<string, DemoProject>;
  /** Organisations registered in demo (none are verified: nobody reviews them here). */
  organisations: (Organisation & {
    status: MyOrganisation['status'];
    members: { userId: string; role: MyOrganisation['role'] }[];
  })[];
  /** Reports sent about listings. Admins would read them; the app never shows them. */
  listingReports: {
    listingId: string;
    reporterId: string;
    reason: ListingReportReason;
    note: string | null;
    createdAt: string;
  }[];
  applications: DemoApplication[];
  /** Status notes (one per person); friends see them for 24 hours. */
  notes: StatusNote[];
  /** Friends you picked to see your saved places ('selected' visibility). */
  heartsAudience: string[];
  collections: DemoCollection[];
};

/** A real place from the snapshot as a plan stop's location, looked up by name. */
const realLocation = (name: string) => {
  const p = (demoContent.places as unknown as PlaceRow[]).find((x) => x.name === name);
  if (!p) throw new Error(`Demo place missing from the snapshot: ${name}`);
  return { placeId: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng };
};
/** A demo person's status note, posted `h` hours ago, about a real place from the snapshot. */
const note = (
  userId: string,
  kind: NoteKind,
  body: string,
  placeName: string | null,
  h: number,
): StatusNote => {
  const created = Date.now() - h * 3_600_000;
  return {
    userId,
    kind,
    body,
    placeId: placeName ? realLocation(placeName).placeId : null,
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + 24 * 3_600_000).toISOString(),
  };
};
/** A demo collection of real places from the snapshot (missing names are skipped). */
const collection = (
  id: string,
  ownerId: string,
  name: string,
  description: string,
  visibility: CollectionVisibility,
  placeNames: string[],
  members: DemoCollection['members'] = [],
): DemoCollection => {
  const ids = placeNames.flatMap((n) => {
    const p = (demoContent.places as { id: string; name: string }[]).find((x) => x.name === n);
    return p ? [p.id] : [];
  });
  const at = new Date(Date.now() - 2 * 86_400_000).toISOString();
  return {
    id,
    ownerId,
    name,
    description,
    visibility,
    coverPlaceId: ids[0] ?? null,
    places: ids.map((placeId) => ({ placeId, addedBy: ownerId, at })),
    members,
    updatedAt: at,
  };
};
/** Ids of real listings in the snapshot, by title (missing titles are skipped). */
const realListings = (...titles: string[]) =>
  titles.flatMap((t) => {
    const l = (demoContent.listings as { id: string; title: string }[]).find((x) => x.title === t);
    return l ? [l.id] : [];
  });
const sampleId = (slug: string) => SAMPLE_LISTINGS.find((l) => l.slug === slug)!.id;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
/** The next given weekday (0 = Sunday), at least one day ahead, at an hour in Singapore time. */
const nextSgWeekday = (weekday: number, hour: number, minute = 0) => {
  const SG = 8 * 3_600_000;
  const sgNow = new Date(Date.now() + SG); // UTC fields of this = Singapore wall clock
  const ahead = (weekday - sgNow.getUTCDay() + 7) % 7 || 7;
  const day = Date.UTC(
    sgNow.getUTCFullYear(),
    sgNow.getUTCMonth(),
    sgNow.getUTCDate() + ahead,
    hour,
    minute,
  );
  return new Date(day - SG).toISOString();
};
/** The next time it is this hour in Singapore: later today, or tomorrow. */
const nextSgTime = (hour: number, minute = 0) => {
  const SG = 8 * 3_600_000;
  const today = Math.floor((Date.now() + SG) / 86_400_000) * 86_400_000 - SG;
  const at = today + (hour * 60 + minute) * 60_000;
  return new Date(at > Date.now() + 1_800_000 ? at : at + 86_400_000).toISOString();
};
let counter = 0;
const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
const rng = (a: Uint8Array<ArrayBuffer>) => {
  for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return a;
};

const person = (
  id: string,
  username: string,
  displayName: string,
  vis: Profile['heartsVisibility'] = 'friends',
  interests: string[] = [],
): Profile => ({
  id,
  username,
  displayName,
  avatarUrl: null,
  heartsVisibility: vis,
  // Megan keeps her hearts private and her listings too; the others use the default (adults: friends).
  listingVisibility: vis === 'private' ? 'private' : null,
  interests,
  customInterests: [],
  ageBand: null,
});

function initialState(): State {
  const users = [
    person('u-aisha', 'cheryl', 'Cheryl', 'friends', ['hawker_hunting', 'climbing', 'board_games']),
    person('u-ben', 'jeriel', 'Jeriel', 'friends', ['basketball', 'video_games', 'supper']),
    person('u-chloe', 'yingqi', 'Ying Qi', 'friends', ['cafe_hopping', 'art', 'museums']),
    // Megan shares her hearts with friends but keeps her listings private.
    {
      ...person('u-dan', 'megan', 'Megan', 'friends', ['running', 'live_music']),
      listingVisibility: 'private' as const,
    },
    person('u-priya', 'priya', 'Priya', 'friends', ['crafts', 'reading', 'languages']),
    person('u-weiling', 'hweetsin', 'Hwee Tsin', 'friends', ['photography', 'hiking', 'desserts']),
    // Not a friend: runs the sample zine project, and is 15, so only teens can apply to it.
    person('u-mei', 'mei_writes', 'Mei', 'friends', ['writing', 'art']),
  ];
  // Hearts on real places from the snapshot, looked up by name so a snapshot refresh keeps them.
  // You and every friend share some, so each friend shows mutual hearts.
  const realPlaceIds = new Map(
    (demoContent.places as { id: string; name: string }[]).map((p) => [p.name, p.id]),
  );
  const real = (userId: string, ...names: string[]) =>
    names.flatMap((n) => {
      const placeId = realPlaceIds.get(n);
      return placeId ? [{ userId, placeId }] : [];
    });
  const satCreated = hoursAgo(14);
  const saturday: DemoPlan = {
    id: 'plan-saturday',
    creatorId: ME,
    title: 'Saturday hangout',
    startsAt: nextSgWeekday(6, 14),
    voteDeadline: new Date(Date.parse(satCreated) + 24 * 3_600_000).toISOString(),
    groupId: 'group-supper',
    inviteeIds: [],
    shareCode: 'Sat0Hang',
    status: 'voting',
    createdAt: satCreated,
    budgetMax: 2,
    guestListMode: 'vote',
  };
  const supper: DemoPlan = {
    id: 'plan-supper',
    creatorId: ME,
    title: 'Friday supper',
    startsAt: nextSgWeekday(5, 21, 30),
    voteDeadline: hoursAgo(48),
    groupId: null,
    inviteeIds: ['u-aisha', 'u-ben'],
    shareCode: 'FriSup88',
    status: 'locked',
    createdAt: hoursAgo(72),
    budgetMax: 1,
  };
  // A demo friend's plan you are invited to: it shows on Plans as "Hosted by Cheryl" (plans you
  // are not in stay hidden, founder request 2026-12-18).
  const aishaPlan: DemoPlan = {
    id: 'plan-aisha-gardens',
    creatorId: 'u-aisha',
    title: 'Gardens, then supper',
    startsAt: nextSgWeekday(0, 17),
    voteDeadline: null,
    groupId: null,
    inviteeIds: ['u-ben', ME],
    shareCode: 'AisGdn42',
    status: 'voting',
    createdAt: hoursAgo(20),
    budgetMax: 2,
    visibility: 'friends',
  };
  // SAMPLE friends asking you out, the way real friends' messages arrive.
  const askSupper: DemoPlan = {
    id: 'plan-ask-supper',
    creatorId: 'u-ben',
    title: 'Anyone free for supper at Lau Pa Sat?',
    startsAt: nextSgTime(21, 30),
    voteDeadline: null,
    groupId: null,
    inviteeIds: [],
    shareCode: 'BenSup21',
    status: 'voting',
    createdAt: hoursAgo(1),
    budgetMax: null,
    kind: 'spontaneous',
    ask: {
      body: 'Anyone free for supper at Lau Pa Sat?',
      audience: 'friends',
      people: [],
      at: hoursAgo(1),
    },
  };
  const askStudy: DemoPlan = {
    ...askSupper,
    id: 'plan-ask-study',
    creatorId: 'u-weiling',
    title: 'Study together this week? Anywhere quiet works',
    startsAt: null,
    shareCode: 'HwtStdy7',
    createdAt: hoursAgo(3),
    ask: {
      body: 'Study together this week? Anywhere quiet works',
      audience: 'friends',
      people: [],
      at: hoursAgo(3),
    },
  };
  const at = (base: string | null, hours: number) =>
    base ? new Date(Date.parse(base) + hours * 3_600_000).toISOString() : null;
  const placeStop = (
    id: string,
    planId: string,
    position: number,
    name: string,
    startsAt: string | null,
    note: string | null = null,
  ): DemoStop => ({ id, planId, position, startsAt, location: realLocation(name), note });
  const voter = (
    id: string,
    planId: string,
    userId: string | null,
    name: string,
    h: number,
  ): Voter => ({
    id,
    planId,
    userId,
    guestToken: userId ? null : `demo-guest-${id}`,
    displayName: name,
    createdAt: hoursAgo(h),
  });
  const voters: Voter[] = [
    voter('v0', saturday.id, ME, 'Organiser', 14),
    voter('v1', saturday.id, 'u-aisha', 'Cheryl', 11),
    voter('v2', saturday.id, 'u-ben', 'Jeriel', 6),
    voter('v3', saturday.id, 'u-weiling', 'Hwee Tsin', 2),
    voter('v6', supper.id, ME, 'Organiser', 72),
    voter('v4', supper.id, 'u-aisha', 'Cheryl', 60),
    voter('v5', supper.id, 'u-ben', 'Jeriel', 58),
    voter('v7', aishaPlan.id, 'u-aisha', 'Cheryl', 20),
    voter('v8', aishaPlan.id, 'u-ben', 'Jeriel', 18),
    voter('v9', askSupper.id, 'u-ben', 'Jeriel', 1),
    voter('v10', askStudy.id, 'u-weiling', 'Hwee Tsin', 3),
  ];
  const answer = (
    voterId: string,
    planId: string,
    value: ResponseValue,
    h: number,
  ): DemoResponse => ({
    voterId,
    planId,
    value,
    at: hoursAgo(h),
  });
  return {
    session: null,
    users,
    friendships: [
      { a: ME, b: 'u-aisha', status: 'accepted' },
      { a: 'u-ben', b: ME, status: 'accepted' },
      { a: ME, b: 'u-dan', status: 'accepted' },
      { a: 'u-chloe', b: ME, status: 'accepted' },
      { a: ME, b: 'u-weiling', status: 'accepted' },
      { a: 'u-priya', b: ME, status: 'pending' },
      { a: 'u-aisha', b: 'u-ben', status: 'accepted' },
    ],
    hearts: [
      ...real(
        ME,
        'Lau Pa Sat',
        'Gardens by the Bay',
        'National Gallery Singapore',
        'Singapore Botanic Gardens',
        'Little India',
        'Night Safari',
      ),
      ...real('u-aisha', 'Lau Pa Sat', 'Gardens by the Bay', 'Little India'),
      ...real('u-ben', 'Lau Pa Sat', 'Night Safari', 'Singapore Botanic Gardens'),
      ...real('u-dan', 'National Gallery Singapore', 'Gardens by the Bay'),
      ...real('u-aisha', 'Chinatown Food Street', 'Keong Saik Bakery', 'Peranakan Museum'),
      ...real('u-ben', 'Singapore Zoo', 'Marina Barrage', 'Pulau Ubin'),
      ...real('u-dan', 'Esplanade Theatres on the Bay', 'East Coast Park'),
      ...real('u-chloe', 'Gardens by the Bay', 'Singapore Botanic Gardens', 'Peranakan Museum'),
      ...real('u-weiling', 'Lau Pa Sat', 'MacRitchie Reservoir Park', 'Little India'),
      ...real('u-priya', 'Bras Basah.Bugis', 'Well Collective'),
    ],
    visits: [],
    groups: [
      { id: 'group-supper', name: 'Supper crew', ownerId: ME, memberIds: ['u-aisha', 'u-ben'] },
    ],
    plans: [saturday, supper, aishaPlan, askSupper, askStudy],
    closeFriends: ['u-aisha', 'u-weiling'],
    voters,
    stops: [
      placeStop(
        'stop-sat-1',
        saturday.id,
        1,
        'Keong Saik Bakery',
        saturday.startsAt,
        'Grab a table inside',
      ),
      {
        id: 'stop-sat-2',
        planId: saturday.id,
        position: 2,
        startsAt: at(saturday.startsAt, 2),
        location: {
          placeId: null,
          name: 'Jurong Lake Gardens',
          address: 'Yuan Ching Road',
          lat: 1.3405,
          lng: 103.729,
        },
        note: 'Walk the boardwalk before sunset',
      },
      placeStop('stop-sup-1', supper.id, 1, 'Lau Pa Sat', supper.startsAt),
      placeStop('stop-ais-1', aishaPlan.id, 1, 'Gardens by the Bay', aishaPlan.startsAt),
      placeStop('stop-ask-1', askSupper.id, 1, 'Lau Pa Sat', askSupper.startsAt),
      {
        id: 'stop-ask-2',
        planId: askStudy.id,
        position: 1,
        startsAt: null,
        location: { placeId: null, name: UNDECIDED_PLACE, address: null, lat: null, lng: null },
        note: null,
      },
      placeStop('stop-ais-2', aishaPlan.id, 2, 'Lau Pa Sat', at(aishaPlan.startsAt, 2.5)),
    ],
    responses: [
      answer('v0', saturday.id, 'yes', 14),
      answer('v1', saturday.id, 'yes', 11),
      answer('v2', saturday.id, 'yes', 6),
      answer('v3', saturday.id, 'no', 2),
      answer('v6', supper.id, 'yes', 72),
      answer('v4', supper.id, 'yes', 60),
      answer('v5', supper.id, 'yes', 58),
      answer('v9', askSupper.id, 'yes', 1),
      answer('v10', askStudy.id, 'yes', 3),
    ],
    suggestions: [
      {
        id: 'sg-1',
        planId: saturday.id,
        authorId: 'v3',
        kind: 'edit',
        stopId: 'stop-sat-1',
        proposed: { startsAt: at(saturday.startsAt, 1) },
        note: 'I have class till 2. Could we start at 3?',
        status: 'open',
        createdAt: hoursAgo(2),
        votes: { v3: true },
      },
      {
        id: 'sg-2',
        planId: saturday.id,
        authorId: 'v1',
        kind: 'add',
        stopId: null,
        proposed: {
          startsAt: at(saturday.startsAt, 5),
          location: realLocation('Chinatown Food Street'),
          note: 'Supper to end the day',
        },
        note: null,
        status: 'open',
        createdAt: hoursAgo(5),
        votes: { v1: true, v2: true },
      },
    ],
    guestHearts: [],
    reports: [],
    conversations: [
      { id: 'chat-aisha', kind: 'dm', groupId: null, memberIds: [ME, 'u-aisha'] },
      { id: 'chat-supper', kind: 'group', groupId: 'group-supper', memberIds: [] },
    ],
    messages: [
      msg('m1', 'chat-supper', 'u-ben', 'Who is free Saturday?', hoursAgo(27)),
      msg('m2', 'chat-supper', ME, 'Me! Making a plan now', hoursAgo(26)),
      msg('m3', 'chat-supper', 'u-aisha', 'Voted. Team prata', hoursAgo(20)),
      msg('m4', 'chat-aisha', 'u-aisha', 'Did you try the cafe near Clementi yet?', hoursAgo(5)),
      msg('m5', 'chat-aisha', 'u-aisha', 'Should we add Megan to Saturday?', hoursAgo(2)),
    ],
    reads: { 'chat-supper': hoursAgo(19), 'chat-aisha': hoursAgo(6) },
    messageReports: [],
    nominations: [
      {
        planId: saturday.id,
        nomineeId: 'u-dan',
        byId: 'u-aisha',
        status: 'open',
        votes: { 'u-aisha': true },
      },
    ],
    birthYears: {
      'u-aisha': 2004,
      'u-ben': 2003,
      'u-chloe': 2005,
      'u-dan': 2002,
      'u-priya': 2004,
      'u-weiling': 2001,
      'u-mei': new Date().getFullYear() - 15,
    },
    activity: [],
    othersActivity: [
      ...realListings(
        'ONE Countdown',
        'Christmas Wonderland at Gardens by the Bay',
        'Singapore Art Week',
      ).map((listingId) => ({ userId: 'u-aisha', listingId, state: 'interested' as const })),
      ...realListings('ONE Countdown', 'Chingay Parade').map((listingId) => ({
        userId: 'u-ben',
        listingId,
        state: 'saved' as const,
      })),
      // Megan shares nothing; Priya isn't a friend. Neither should ever appear.
      ...realListings('ONE Countdown').map((listingId) => ({
        userId: 'u-dan',
        listingId,
        state: 'interested' as const,
      })),
      ...realListings('Christmas on A Great Street (Orchard Road)').map((listingId) => ({
        userId: 'u-priya',
        listingId,
        state: 'interested' as const,
      })),
    ],
    submissions: [],
    organisations: [],
    listingReports: [],
    projects: initialProjects(),
    applications: [
      {
        id: 'app-sample-1',
        projectId: DEMO_OWN_PROJECT.id,
        roleId: 'role-own-0',
        applicantId: 'u-priya',
        message: 'I did woodwork in school and still have the tools. Happy to build the shelf.',
        status: 'submitted',
        createdAt: hoursAgo(20),
        decidedAt: null,
      },
      {
        id: 'app-sample-2',
        projectId: DEMO_OWN_PROJECT.id,
        roleId: 'role-own-1',
        applicantId: 'u-weiling',
        message: 'I can design and print a few posters for the lift lobbies.',
        status: 'submitted',
        createdAt: hoursAgo(6),
        decidedAt: null,
      },
    ],
    heartsAudience: [],
    collections: [
      collection(
        'col-rainy',
        'u-aisha',
        'Rainy day ideas',
        'Indoors, cheap and good for a group',
        'friends',
        [
          'National Museum of Singapore',
          'Lau Pa Sat',
          'Jewel Changi Airport',
          'Ang Mo Kio Library',
        ],
      ),
      collection(
        'col-weekend',
        ME,
        'Weekend adventures',
        'Outdoors with friends',
        'selected',
        ['Chek Jawa', 'East Coast Park', 'MacRitchie Reservoir Park', 'Coney Island Park'],
        [
          { userId: 'u-aisha', permission: 'edit' },
          { userId: 'u-ben', permission: 'view' },
        ],
      ),
    ],
    notes: [
      note('u-aisha', 'hidden_gem', 'Chek Jawa boardwalk at low tide. Go early', 'Chek Jawa', 3),
      note('u-ben', 'going', 'Lau Pa Sat for supper tonight, who is in?', 'Lau Pa Sat', 1),
      note('u-dan', 'free', 'Picnic at East Coast Park on Sat, bring snacks', 'East Coast Park', 6),
    ],
    groupListings: realListings('ONE Countdown').map((listingId) => ({
      groupId: 'group-supper',
      listingId,
      addedBy: 'u-aisha',
      note: 'Supper after?',
      createdAt: hoursAgo(5),
    })),
  };
}

function initialProjects(): Record<string, DemoProject> {
  const out: Record<string, DemoProject> = {};
  // Sample projects: the food rescue is run by an adult demo person, the zine by a 15-year-old.
  const creators: Record<string, string> = {
    'sample-food-rescue': 'u-aisha',
    'sample-heritage-zine': 'u-mei',
  };
  for (const l of SAMPLE_LISTINGS) {
    if (!l.project) continue;
    out[l.id] = {
      creatorId: creators[l.slug] ?? null,
      mission: l.project.mission,
      stage: l.project.stage,
      accepting: true,
      howToApply: l.project.howToApply,
      nextSteps: 'SAMPLE: the team would tell you here how to reach them, e.g. a group link.',
      roles: l.project.roles.map((r, i) => ({
        id: `role-${l.slug}-${i}`,
        title: r.title,
        description: r.description,
        skills: r.skills,
        commitment: r.commitment,
        slots: r.slots,
        isOpen: true,
      })),
      updates: l.project.updates.map((u, i) => ({
        id: `upd-${l.slug}-${i}`,
        body: u.body,
        createdAt: hoursAgo(u.daysAgo * 24),
      })),
    };
  }
  out[DEMO_OWN_PROJECT.id] = {
    creatorId: ME,
    mission: 'Every block with a free shelf of books, looked after by the people who use it.',
    stage: 'running',
    accepting: true,
    howToApply: 'Say which role you would like and when you are usually around.',
    nextSteps: 'SAMPLE: Meet us at the void deck on Saturday at 10 AM, next to the notice board.',
    roles: [
      {
        id: 'role-own-0',
        title: 'Shelf builder',
        description: 'Build a weatherproof shelf from donated wood.',
        skills: ['Carpentry'],
        commitment: 'One weekend',
        slots: 1,
        isOpen: true,
      },
      {
        id: 'role-own-1',
        title: 'Poster maker',
        description: null,
        skills: ['Posters', 'Design'],
        commitment: 'A few hours',
        slots: 2,
        isOpen: true,
      },
    ],
    updates: [
      {
        id: 'upd-own-0',
        body: 'The management office said yes to the shelf.',
        createdAt: hoursAgo(72),
      },
    ],
  };
  return out;
}

// SAMPLE places and listings get an abstract, procedurally generated placeholder photo (no real
// venue or event, see assets/images/placeholders/README.md), so the demo is not full of empty
// cards; the credit says it is a sample image.
const SAMPLE_IMAGES = [
  require('../../../assets/images/placeholders/park.jpg') as number,
  require('../../../assets/images/placeholders/street.jpg') as number,
  require('../../../assets/images/placeholders/cafe.jpg') as number,
  require('../../../assets/images/placeholders/hawker.jpg') as number,
];
export const SAMPLE_IMAGE_CREDIT = 'Sample image: abstract, not a real place or event.';
function sampleImage(seed: string): string | null {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  try {
    return Asset.fromModule(SAMPLE_IMAGES[h % SAMPLE_IMAGES.length]!).uri || null;
  } catch {
    return null;
  }
}

/** A SAMPLE listing as the app sees it, with times anchored to `now`. */
/** For this visit only, like everything in the demo. */
let demoMeetingArea: string | null = null;

export function sampleToListing(s: SampleListing, now: number): Listing {
  const t = sampleTimes(s.timing, now);
  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    type: s.type,
    categoryKey: s.category,
    category: CATEGORY_LABELS[s.category],
    description: s.description,
    status: s.status,
    organiserName: s.organiserName,
    organiserVerified: false,
    sourceType: s.sourceType,
    organisationId: null,
    placeId: null,
    locationName: s.locationName,
    address: null,
    area: s.area,
    nearestMrt: s.nearestMrt,
    lat: s.lat,
    lng: s.lng,
    isOnline: s.isOnline,
    ...t,
    priceType: s.priceType,
    priceMin: s.priceMin,
    priceMax: s.priceMax,
    registrationUrl: s.registrationUrl,
    informationUrl: null,
    eligibilityDescription: s.eligibilityDescription,
    minimumAge: s.minimumAge,
    maximumAge: s.maximumAge,
    commitmentType: s.commitmentType,
    commitmentDescription: s.commitmentDescription,
    requiredSkills: s.requiredSkills,
    tags: s.tags,
    imageUrl: sampleImage(s.id),
    imageCredit: SAMPLE_IMAGE_CREDIT,
    imageSourceUrl: null,
    sourceUrl: null,
    isSample: true,
    verifiedAt:
      s.verifiedDaysAgo === null
        ? null
        : new Date(now - s.verifiedDaysAgo * 24 * 3_600_000).toISOString(),
    updatedAt: new Date(now).toISOString(),
    occurrences: [],
  };
}

function msg(
  id: string,
  conversationId: string,
  senderId: string,
  body: string,
  createdAt: string,
): DemoMessage {
  return { id, conversationId, senderId, body, createdAt };
}

const DEMO_REPLIES = [
  'Sounds good!',
  'Haha ok',
  'Can, see you there',
  'Wait let me check',
  'Shiok',
];

const toPlace = (p: SamplePlace, stationName: (code: string) => string | null): Place => ({
  id: p.id,
  name: p.name,
  slug: p.slug,
  category: p.category,
  description: p.description,
  address: p.address,
  area: p.area,
  lat: p.lat,
  lng: p.lng,
  nearestMrtCode: p.nearest_mrt,
  nearestMrtName: stationName(p.nearest_mrt),
  walkMinutes: p.walk_minutes,
  priceBand: p.price_band,
  tags: p.tags,
  indoor: p.indoor,
  openingHours: p.opening_hours,
  photoUrl: sampleImage(p.id),
  photoCredit: SAMPLE_IMAGE_CREDIT,
  photoSourceUrl: null,
  photoThumbUrl: null,
  photoRepresentative: false,
  kind: suggestKind({
    name: p.name,
    description: p.description,
    category: p.category,
    tags: p.tags,
  }),
  website: null,
  createdAt: p.created_at,
});

export function createDemoBackend(stationName: (code: string) => string | null): Backend {
  let state: State = initialState();
  /** Photos added in the demo: this visit only, they are too big to keep. */
  let addedPhotos: (PlacePhoto & { placeId: string })[] = [];
  let loaded = false;
  const listeners = new Set<() => void>();
  const authListeners = new Set<(s: Session | null) => void>();
  // Real, public places and listings (a snapshot from the live app, scripts/build-demo-content.mts)
  // come first, with their photos from public storage; the SAMPLE ones that the sample people,
  // plans and groups use follow, still marked SAMPLE.
  const storage = demoContent.storageUrl;
  const realPlaces = (demoContent.places as unknown as PlaceRow[])
    .map((r) => placeFromRow(r, storage, stationName))
    .sort((a, b) => Number(!a.photoUrl) - Number(!b.photoUrl));
  const places = [...realPlaces, ...SAMPLE_PLACES.map((p) => toPlace(p, stationName))];
  const placeById = new Map(places.map((p) => [p.id, p]));
  const samplePlaceIds = new Set(SAMPLE_PLACES.map((p) => p.id));
  // Anchored once per app session so times do not shift while someone is looking.
  const listings = [
    ...(demoContent.listings as unknown as ListingRow[]).map((r) =>
      toListing(r, (path) => `${storage}/listing-images/${path}`),
    ),
    ...[...SAMPLE_LISTINGS, DEMO_OWN_PROJECT].map((l) => sampleToListing(l, Date.now())),
  ];
  const listingById = new Map(listings.map((l) => [l.id, l]));

  // Organisations (ADR-039). Sample organisations and links are constants, not state, so they are
  // always current; links for listings you post for your organisation follow organisationId,
  // like the database trigger. One listing, many links: nothing is copied.
  type DemoOrg = State['organisations'][number] & { featuredRank: number | null };
  const regionOf = (area: string | null) =>
    PLANNING_AREAS.find((a) => a.name === area)?.region ?? null;
  const SAMPLE_ORGS: DemoOrg[] = SAMPLE_ORGANISATIONS.map((o) => ({
    id: o.id,
    slug: o.slug,
    name: o.name,
    kind: o.kind,
    description: o.description,
    websiteUrl: null,
    area: o.planningArea,
    planningArea: o.planningArea,
    region: regionOf(o.planningArea),
    logoUrl: null,
    verified: false,
    isSample: true,
    address: null,
    location: null,
    dataSource: null,
    featuredRank: o.featuredRank,
    status: 'published',
    members: [],
  }));
  // Every real Community Club, from People's Association open data (ADR-040): public facts only.
  const CLUB_ORGS: DemoOrg[] = COMMUNITY_CLUBS.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    kind: 'community_club',
    description: null,
    websiteUrl: c.websiteUrl,
    area: c.planningArea,
    planningArea: c.planningArea,
    region: regionOf(c.planningArea),
    logoUrl: null,
    verified: false,
    isSample: false,
    address: c.address,
    location: { lat: c.lat, lng: c.lng },
    dataSource: 'pa_open_data',
    featuredRank: null,
    status: 'published',
    members: [],
  }));
  const allOrgs = (): DemoOrg[] => [
    ...SAMPLE_ORGS,
    ...CLUB_ORGS,
    // Organisations saved by older demo versions lack the newer fields.
    ...state.organisations.map((o) => ({
      ...o,
      planningArea: o.planningArea ?? null,
      region: regionOf(o.planningArea ?? null),
      logoUrl: null,
      isSample: false,
      address: null,
      location: null,
      dataSource: null,
      featuredRank: null,
    })),
  ];
  const isMember = (o: { members: { userId: string }[] }) =>
    !!state.session && o.members.some((m) => m.userId === ME);
  type DemoLink = {
    listingId: string;
    organisationId: string;
    relation: OrganisationRelation;
    confirmed: boolean;
    sample: boolean;
  };
  const SAMPLE_LINKS: DemoLink[] = SAMPLE_ORGANISATION_LINKS.map((l) => ({
    listingId: sampleId(l.listingSlug),
    organisationId: l.organisationId,
    relation: l.relation,
    confirmed: false,
    sample: true,
  }));
  const orgLinks = (): DemoLink[] => [
    ...SAMPLE_LINKS,
    ...state.submissions
      .filter((x) => x.listing.organisationId)
      .map((x) => ({
        listingId: x.listing.id,
        organisationId: x.listing.organisationId!,
        relation: 'organiser' as const,
        confirmed: true,
        sample: false,
      })),
  ];
  /** Shown to everyone: confirmed (or sample) and the listing is public. */
  const publicLink = (l: DemoLink) => (l.confirmed || l.sample) && listingById.has(l.listingId);
  const visibleLink = (l: DemoLink) => {
    if (publicLink(l)) return true;
    const o = allOrgs().find((x) => x.id === l.organisationId);
    return !!o && isMember(o);
  };
  const expiryOf = (l: Listing) => ({
    status: l.status,
    type: l.type,
    startsAt: l.startsAt,
    endsAt: l.endsAt,
    registrationDeadline: l.registrationDeadline,
    occurrences: l.occurrences.filter((o) => !o.cancelled).map((o) => o.endsAt ?? o.startsAt),
    tags: l.tags,
  });
  const ORDER: ParticipationState[] = [
    'saved',
    'interested',
    'link_opened',
    'registered',
    'applied',
    'accepted',
    'completed',
  ];

  async function ready() {
    if (loaded) return;
    loaded = true;
    const raw = await kv.get(STORE_KEY);
    if (raw) {
      try {
        state = { ...initialState(), ...(JSON.parse(raw) as Partial<State>) };
        // Demo friends' notes would expire a day after someone first opened the demo; repost
        // them so the notes strip is never empty. Your own note keeps its real 24 hours.
        const seeded = initialState().notes;
        state.notes = [...state.notes.filter((n) => n.userId === ME), ...seeded];
      } catch {
        state = initialState();
      }
    }
  }
  /** The same allow-list as the database (packages/shared/src/publicPlan.ts). */
  function previewOf(planId: string, w: PublicWords): PublicPreview {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan || plan.creatorId !== me())
      throw new UserFacingError('Only the person who made a plan can share it');
    const real = stopsOf(planId);
    const last = Math.max(...real.map((s) => (s.startsAt ? Date.parse(s.startsAt) : 0)));
    if (plan.status === 'cancelled' || (plan.status !== 'locked' && !(last && last < Date.now())))
      throw new UserFacingError('Confirm the plan first, or share it after you have been');
    const names = [plan.creatorId, ...plan.inviteeIds].flatMap((id) => {
      const u = state.users.find((x) => x.id === id);
      return u ? [u.displayName, u.username] : [];
    });
    for (const text of [w.title, w.note]) {
      const problem = publicWordsProblem(text, names);
      if (problem) throw new UserFacingError(problem);
    }
    const { copy, left_out } = publicCopy(
      real.map((s) => {
        const place = s.location.placeId
          ? realPlaces.find((p) => p.id === s.location.placeId)
          : undefined;
        return {
          name: s.location.name,
          placeId: s.location.placeId,
          placePublic: !!place,
          placeFood:
            !!place && ['hawker', 'restaurant', 'cafe', 'dessert'].includes(place.category),
          listingId: s.extra?.listingId ?? null,
          listingLong: false,
          googlePlaceId: s.extra?.googlePlaceId ?? null,
          stopKind: null,
          startsAt: s.startsAt,
          minutes: s.extra?.durationMinutes ?? null,
          cost: s.extra?.costPerPerson ?? s.topPrice ?? null,
        };
      }),
    );
    const title = publicWords(w.title);
    const note = publicWords(w.note);
    return {
      plan: { ...copy, title, note, vibe: w.vibe },
      left_out,
      read_first: !!(title || note || copy.stops.some((s) => s.google_place_id)),
    };
  }
  function sharedNow(): SharedPlan[] {
    const yours = (state.shared ?? [])
      .filter((x) => x.status === 'live' && Date.parse(x.liveFrom) <= Date.now())
      .map((x) => x.plan);
    return [...yours, ...SAMPLE_SHARED].map((p) => ({
      ...p,
      hearted: (state.sharedHearts ?? []).includes(p.id),
    }));
  }

  function commit() {
    void kv.set(STORE_KEY, JSON.stringify(state));
    for (const l of listeners) l();
  }
  const wait = () => new Promise((r) => setTimeout(r, LATENCY_MS));
  let radarApproved = 0;
  let radarDrafts = sampleRadarDrafts();
  async function run<T>(fn: () => T): Promise<T> {
    await ready();
    await wait();
    return fn();
  }
  function me(): string {
    if (!state.session) throw new UserFacingError('Please sign in again');
    return ME;
  }
  /** age_band_of() in the database: under-18 protection cannot be typed away. */
  const bandOf = (id: string): AgeBand | null => {
    if (id === ME && (state.basics?.under18Until ?? 0) > new Date().getFullYear()) return 'teen';
    const year = state.birthYears[id];
    return year ? ageBand(year) : null;
  };
  const checkYear = (year: number) => {
    const { min, max } = birthYearRange();
    if (!Number.isInteger(year) || year < min || year > max)
      throw new UserFacingError('Enter a real birth year. You need to be 13 or older.');
  };
  const saveBasics = (b: MyBasics) => {
    const now = new Date().getFullYear();
    const ends = [state.basics?.under18Until ?? 0, (state.birthYears[ME] ?? 0) + 19];
    if (b.birthYear != null) ends.push(b.birthYear + 19);
    const last = Math.max(...ends);
    state.basics = {
      gender: b.gender,
      homeArea: b.homeArea,
      under18Until: last > now ? last : null,
    };
    const { [ME]: _old, ...others } = state.birthYears;
    state.birthYears = b.birthYear != null ? { ...others, [ME]: b.birthYear } : others;
  };
  const profileOf = (id: string): Profile | undefined => {
    const u = state.users.find((x) => x.id === id);
    if (!u) return undefined;
    return {
      ...u,
      interests: u.interests ?? [],
      customInterests: u.customInterests ?? [],
      ageBand: bandOf(id),
    };
  };
  const asPerson = (u: Profile): Person => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
  });
  const rel = (x: string, y: string) =>
    state.friendships.find((f) => (f.a === x && f.b === y) || (f.a === y && f.b === x));
  const areFriends = (x: string, y: string) => rel(x, y)?.status === 'accepted';
  /** A group the signed-in person belongs to, or a "not found" error (as RLS would hide it). */
  const memberGroup = (groupId: string) => {
    me();
    const g = state.groups.find(
      (x) => x.id === groupId && (x.ownerId === ME || x.memberIds.includes(ME)),
    );
    if (!g) throw new UserFacingError('Group not found');
    return g;
  };
  const blocked = (x: string, y: string) => rel(x, y)?.status === 'blocked';

  /** Mirrors project_apply_block() in SQL, including the age-band rule (ADR-036). */
  function applyBlock(projectId: string): ApplyBlock | null {
    if (!state.session) return 'sign_in';
    const listing =
      listingById.get(projectId) ??
      state.submissions.find((x) => x.listing.id === projectId)?.listing;
    const p = state.projects[projectId];
    if (!listing || !p || listing.status !== 'published') return 'not_open';
    if (p.creatorId === ME) return 'own_project';
    if (!p.accepting || p.stage === 'finished') return 'not_open';
    if (
      state.applications.some(
        (a) =>
          a.projectId === projectId &&
          a.applicantId === ME &&
          (a.status === 'submitted' || a.status === 'accepted'),
      )
    )
      return 'already_applied';
    const band = (id: string) => {
      const y = state.birthYears[id];
      return y ? ageBand(y) : 'teen';
    };
    const mine = band(ME);
    if (listing.minimumAge !== null && listing.minimumAge >= 18 && mine !== 'adult')
      return 'too_young';
    if (listing.maximumAge !== null && listing.maximumAge < 19 && mine === 'adult')
      return 'too_old';
    if (!p.creatorId) return 'external';
    if (blocked(ME, p.creatorId)) return 'not_open';
    if (band(p.creatorId) !== mine) return 'age_band';
    return null;
  }

  /** The team's applicant list. Sample applicants from another age band are left out, as the
   * database would never have accepted their applications. */
  function visibleApplicants(projectId: string): Applicant[] {
    const p = state.projects[projectId];
    if (!state.session || !p || p.creatorId !== ME) return [];
    const band = (id: string) => {
      const y = state.birthYears[id];
      return y ? ageBand(y) : 'teen';
    };
    return state.applications
      .filter(
        (a) =>
          a.projectId === projectId && a.status !== 'withdrawn' && band(a.applicantId) === band(ME),
      )
      .sort(
        (a, b) =>
          Number(b.status === 'submitted') - Number(a.status === 'submitted') ||
          a.createdAt.localeCompare(b.createdAt),
      )
      .map((a) => {
        const u = profileOf(a.applicantId);
        return {
          id: a.id,
          roleId: a.roleId,
          roleTitle: p.roles.find((r) => r.id === a.roleId)?.title ?? null,
          message: a.message,
          status: a.status as Applicant['status'],
          createdAt: a.createdAt,
          displayName: u?.displayName ?? 'Former member',
          username: u?.username ?? '',
          isUnder18: band(a.applicantId) !== 'adult',
        };
      });
  }

  function isParticipant(plan: DemoPlan, uid: string) {
    const g = state.groups.find((x) => x.id === plan.groupId);
    return (
      plan.creatorId === uid ||
      plan.inviteeIds.includes(uid) ||
      !!(g && (g.ownerId === uid || g.memberIds.includes(uid))) ||
      state.voters.some((v) => v.planId === plan.id && v.userId === uid)
    );
  }
  type Who = { userId: string | null; token: string | null };
  const sameWho = (v: Voter, who: Who) =>
    who.userId ? v.userId === who.userId : !!who.token && v.guestToken === who.token;

  function openPlan(shareCode: string): DemoPlan {
    const p = state.plans.find((x) => x.shareCode === shareCode);
    if (!p || p.status === 'cancelled') throw new UserFacingError('Plan not found');
    return p;
  }
  function voterFor(plan: DemoPlan, who: Who, name?: string): Voter {
    let v = state.voters.find((x) => x.planId === plan.id && sameWho(x, who));
    const clean = (name ?? '').trim();
    if (!v) {
      const display = who.userId ? (profileOf(who.userId)?.displayName ?? 'Me') : clean;
      if (display.length < 1 || display.length > 30)
        throw new UserFacingError('Name must be 1 to 30 characters');
      v = {
        id: newId('voter'),
        planId: plan.id,
        userId: who.userId,
        guestToken: who.userId ? null : who.token,
        displayName: display,
        createdAt: new Date().toISOString(),
      };
      state.voters.push(v);
    } else if (!who.userId && clean.length >= 1 && clean.length <= 30) {
      v.displayName = clean;
    }
    return v;
  }
  function respondAs(plan: DemoPlan, who: Who, value: ResponseValue, name?: string) {
    const v = voterFor(plan, who, name);
    const r = state.responses.find((x) => x.voterId === v.id);
    if (r) r.value = value;
    else
      state.responses.push({ voterId: v.id, planId: plan.id, value, at: new Date().toISOString() });
  }
  function responder(plan: DemoPlan, who: Who): Voter {
    const v = state.voters.find((x) => x.planId === plan.id && sameWho(x, who));
    if (!v || !state.responses.some((r) => r.voterId === v.id))
      throw new UserFacingError('Say if you’re in or out first');
    return v;
  }
  function changesOpen(plan: DemoPlan) {
    if (plan.status !== 'voting')
      throw new UserFacingError('This plan is confirmed, so it can’t be changed');
    if (plan.voteDeadline && Date.parse(plan.voteDeadline) < Date.now())
      throw new UserFacingError('Suggestions have closed for this plan');
  }
  const stopsOf = (planId: string) =>
    state.stops.filter((x) => x.planId === planId).sort((a, b) => a.position - b.position);

  function cleanLocation(l: StopLocation): StopLocation {
    if (l.placeId) {
      const pl = placeById.get(l.placeId);
      if (!pl) throw new UserFacingError('That place is not available');
      return { placeId: pl.id, name: pl.name, address: pl.address, lat: pl.lat, lng: pl.lng };
    }
    const name = l.name.trim();
    if (name.length < 1 || name.length > 80) throw new UserFacingError('Add a place name');
    if ((l.lat === null) !== (l.lng === null))
      throw new UserFacingError('That location is incomplete');
    if (l.lat !== null && (l.lat < 1.15 || l.lat > 1.48 || l.lng! < 103.6 || l.lng! > 104.1))
      throw new UserFacingError('That location is not in Singapore');
    return { placeId: null, name, address: l.address?.trim() || null, lat: l.lat, lng: l.lng };
  }
  function cleanNote(n: string | null | undefined): string | null {
    const t = (n ?? '').trim();
    if (t.length > 200) throw new UserFacingError('Notes are up to 200 characters');
    return t || null;
  }
  function syncStart(plan: DemoPlan) {
    const times = stopsOf(plan.id)
      .map((x) => x.startsAt)
      .filter((t): t is string => !!t)
      .sort();
    plan.startsAt = times[0] ?? null;
  }

  function collabOf(p: DemoPlan): PlanCollab {
    const roles: Record<string, PlanRole> = {};
    // Like the database: a role belongs to someone who has joined the plan by answering it.
    for (const v of state.voters)
      if (v.planId === p.id && v.userId) roles[v.userId] = p.roles?.[v.userId] ?? 'participant';
    roles[p.creatorId] = 'creator';
    const myRole = roles[ME] ?? 'viewer';
    const participantsCanEdit = p.participantsCanEdit ?? false;
    const stopExtras: Record<string, StopExtra> = {};
    for (const st of stopsOf(p.id)) if (st.extra) stopExtras[st.id] = st.extra;
    return {
      version: p.version ?? 1,
      myRole,
      canEdit: canEditPlan(myRole, participantsCanEdit, p.status),
      visibility: p.visibility ?? 'private',
      participantsCanEdit,
      roles,
      stopExtras,
    };
  }

  /** Majority of everyone who answered applies it; rejected once that can't happen. */
  function settleSuggestion(sg: DemoSuggestion): SuggestionStatus {
    if (sg.status !== 'open') return sg.status;
    const plan = state.plans.find((x) => x.id === sg.planId)!;
    const electorate = state.responses.filter((r) => r.planId === plan.id).length;
    const need = Math.floor(electorate / 2) + 1;
    const votes = Object.values(sg.votes);
    const yes = votes.filter(Boolean).length;
    const no = votes.length - yes;
    if (yes >= need) {
      const stops = stopsOf(plan.id);
      if (sg.kind === 'add') {
        const d = sg.proposed!;
        const pos = d.position ?? stops.length + 1;
        for (const x of stops) if (x.position >= pos) x.position++;
        state.stops.push({
          id: newId('stop'),
          planId: plan.id,
          position: pos,
          startsAt: d.startsAt ?? null,
          location: cleanLocation(d.location!),
          note: cleanNote(d.note),
        });
      } else {
        const st = stops.find((x) => x.id === sg.stopId);
        if (!st || (sg.kind === 'remove' && stops.length <= 1)) {
          sg.status = 'closed';
          return sg.status;
        }
        if (sg.kind === 'remove') {
          state.stops = state.stops.filter((x) => x.id !== st.id);
          stopsOf(plan.id).forEach((x, i) => (x.position = i + 1));
          for (const o of state.suggestions)
            if (o.stopId === st.id && o.status === 'open' && o.id !== sg.id) o.status = 'closed';
        } else {
          const d = sg.proposed!;
          if ('startsAt' in d) st.startsAt = d.startsAt ?? null;
          if (d.location) st.location = cleanLocation(d.location);
          if ('note' in d) st.note = cleanNote(d.note);
        }
      }
      syncStart(plan);
      sg.status = 'applied';
    } else if (no > electorate - need) {
      sg.status = 'rejected';
    }
    return sg.status;
  }

  function suggestAs(plan: DemoPlan, who: Who, draft: SuggestionDraft): DemoSuggestion {
    changesOpen(plan);
    const author = responder(plan, who);
    const stops = stopsOf(plan.id);
    let proposed: DemoSuggestion['proposed'] = null;
    if (draft.kind === 'add') {
      if (stops.length >= MAX_PLAN_STOPS) throw new UserFacingError('A plan has at most 8 stops');
      proposed = {
        ...draft.proposed,
        location: cleanLocation(draft.proposed.location),
        note: cleanNote(draft.proposed.note),
      };
    } else {
      if (!stops.some((x) => x.id === draft.stopId))
        throw new UserFacingError('That stop is not in this plan');
      if (draft.kind === 'remove' && stops.length <= 1)
        throw new UserFacingError('A plan needs at least one stop');
      if (draft.kind === 'edit') {
        if (!Object.keys(draft.proposed).length)
          throw new UserFacingError('Change the time, place or note');
        proposed = { ...draft.proposed };
        if (proposed.location) proposed.location = cleanLocation(proposed.location);
        if ('note' in proposed) proposed.note = cleanNote(proposed.note);
      }
    }
    const sg: DemoSuggestion = {
      id: newId('sg'),
      planId: plan.id,
      authorId: author.id,
      kind: draft.kind,
      stopId: draft.kind === 'add' ? null : draft.stopId,
      proposed,
      note: cleanNote(draft.note),
      status: 'open',
      createdAt: new Date().toISOString(),
      votes: { [author.id]: true },
    };
    state.suggestions.push(sg);
    settleSuggestion(sg);
    return sg;
  }
  function voteSuggestionAs(sg: DemoSuggestion, who: Who, agree: boolean): SuggestionStatus {
    const plan = state.plans.find((x) => x.id === sg.planId)!;
    changesOpen(plan);
    if (sg.status !== 'open') return sg.status;
    const v = responder(plan, who);
    sg.votes = { ...sg.votes, [v.id]: agree };
    return settleSuggestion(sg);
  }

  function timelineOf(plan: DemoPlan, mine: Voter | undefined): PlanTimeline {
    const names = new Map(state.voters.map((v) => [v.id, v]));
    // Signed-up voters show their current display name (the seed only has a placeholder).
    const nameOf = (id: string) => {
      const v = names.get(id);
      return (v?.userId ? profileOf(v.userId)?.displayName : null) ?? v?.displayName ?? 'Someone';
    };
    return {
      shareCode: plan.shareCode,
      title: plan.title,
      kind: plan.kind ?? 'scheduled',
      archivedAt: plan.archivedAt ?? null,
      choices: (plan.choices ?? []).map((c) => ({
        id: c.id,
        position: c.position,
        label: c.label,
        placeId: c.placeId,
        votes: c.voterIds.length,
        voterNames: c.voterIds.map(nameOf),
        mine: !!mine && c.voterIds.includes(mine.id),
      })),
      startsAt: plan.startsAt,
      voteDeadline: plan.voteDeadline,
      createdAt: plan.createdAt,
      status: plan.status,
      budgetMax: plan.budgetMax,
      creatorName: profileOf(plan.creatorId)?.displayName ?? 'A friend',
      stops: stopsOf(plan.id).map((x): PlanStop => {
        const pl = x.location.placeId ? placeById.get(x.location.placeId) : undefined;
        return {
          id: x.id,
          position: x.position,
          startsAt: x.startsAt,
          location: { ...x.location },
          note: x.note,
          meta: pl
            ? {
                category: pl.category,
                nearestMrtCode: pl.nearestMrtCode ?? null,
                nearestMrtName: pl.nearestMrtName ?? null,
                walkMinutes: pl.walkMinutes ?? null,
                photoUrl: pl.photoUrl ?? null,
              }
            : null,
        };
      }),
      responses: state.responses
        .filter((r) => r.planId === plan.id)
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((r) => {
          const v = names.get(r.voterId);
          return {
            name: nameOf(r.voterId),
            value: r.value,
            at: r.at,
            isMe: !!mine && r.voterId === mine.id,
            isGuest: !v?.userId,
          };
        }),
      myResponse: mine ? (state.responses.find((r) => r.voterId === mine.id)?.value ?? null) : null,
      suggestions: state.suggestions
        .filter((sg) => sg.planId === plan.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((sg) => {
          const votes = Object.values(sg.votes);
          return {
            id: sg.id,
            kind: sg.kind,
            stopId: sg.stopId,
            proposed: sg.proposed,
            note: sg.note,
            status: sg.status,
            authorName: nameOf(sg.authorId),
            isMine: !!mine && sg.authorId === mine.id,
            agree: votes.filter(Boolean).length,
            disagree: votes.filter((x) => !x).length,
            myVote: mine && mine.id in sg.votes ? sg.votes[mine.id]! : null,
            createdAt: sg.createdAt,
          };
        }),
    };
  }

  /** The people in a plan: creator, group owner and members, invitees (not link voters). */
  function memberIds(plan: DemoPlan): string[] {
    const g = state.groups.find((x) => x.id === plan.groupId);
    return [
      ...new Set([plan.creatorId, ...(g ? [g.ownerId, ...g.memberIds] : []), ...plan.inviteeIds]),
    ];
  }
  function settle(plan: DemoPlan, n: DemoNomination): NominationStatus {
    const members = memberIds(plan).filter((m) => m !== n.nomineeId).length;
    const votes = Object.values(n.votes);
    const yes = votes.filter(Boolean).length;
    const no = votes.length - yes;
    if (yes * 2 > members) {
      if (!plan.inviteeIds.includes(n.nomineeId)) plan.inviteeIds.push(n.nomineeId);
      n.status = 'added';
    } else if (no * 2 >= members) n.status = 'rejected';
    else n.status = 'open';
    return n.status;
  }
  function nominationsOf(plan: DemoPlan): Nomination[] {
    const members = memberIds(plan);
    return state.nominations
      .filter((n) => n.planId === plan.id)
      .flatMap((n) => {
        const u = profileOf(n.nomineeId);
        if (!u) return [];
        const votes = Object.values(n.votes);
        const others = members.filter((m) => m !== n.nomineeId).length;
        return [
          {
            nominee: asPerson(u),
            nominatedByName: profileOf(n.byId)?.displayName ?? 'Someone',
            status: n.status,
            yes: votes.filter(Boolean).length,
            no: votes.filter((v) => !v).length,
            needed: Math.floor(others / 2) + 1,
            myVote: n.votes[ME] ?? null,
          },
        ];
      });
  }
  /** Same rule as _message_is_for() in migration 20270101000001. */
  function askIsFor(p: DemoPlan, uid: string): boolean {
    if (!p.ask) return false;
    if (p.creatorId === uid) return true;
    if (p.ask.audience === 'group') {
      const g = state.groups.find((x) => x.id === p.groupId);
      return !!g && (g.ownerId === uid || g.memberIds.includes(uid));
    }
    if (!areFriends(p.creatorId, uid)) return false;
    if (p.ask.audience === 'picked') return p.ask.people.includes(uid);
    // Only your own list exists in the demo.
    return p.ask.audience === 'friends' || (state.closeFriends ?? []).includes(uid);
  }
  const askOpen = (p: DemoPlan) =>
    p.status === 'voting' &&
    (p.startsAt ? Date.parse(p.startsAt) : Date.parse(p.ask!.at) + 86_400_000) > Date.now();
  const saidYes = (p: DemoPlan, uid: string) =>
    state.voters.some(
      (v) =>
        v.planId === p.id &&
        v.userId === uid &&
        state.responses.some((r) => r.voterId === v.id && r.value === 'yes'),
    );
  /** Same rule as _in_plan_chat(). */
  const inPlanChat = (p: DemoPlan | undefined, uid: string) =>
    !!p && !p.groupId && (p.creatorId === uid || (saidYes(p, uid) && areFriends(p.creatorId, uid)));
  function planChat(planId: string): DemoConversation {
    let c = state.conversations.find((x) => x.planId === planId);
    if (!c) {
      c = { id: `chat-${planId}`, kind: 'plan', groupId: null, planId, memberIds: [] };
      state.conversations.push(c);
    }
    return c;
  }
  /** Same shape and rules as _plan_cards(). */
  const cardOf = (p: DemoPlan): PlanCard => {
    const u = profileOf(p.creatorId);
    const mine = state.voters.find((v) => v.planId === p.id && v.userId === ME);
    const isMine = p.creatorId === ME;
    const stops = stopsOf(p.id).map((x) => ({
      id: x.id,
      location: x.location.name === UNDECIDED_PLACE ? null : x.location,
      startsAt: x.startsAt,
      minutes: x.extra?.durationMinutes ?? null,
      travelMinutes: null,
      cost: x.extra?.costPerPerson ?? null,
    }));
    return {
      planId: p.id,
      shareCode: p.shareCode,
      sender: {
        id: p.creatorId,
        displayName: u?.displayName ?? 'Former member',
        avatarUrl: u?.avatarUrl ?? null,
      },
      isMine,
      title: p.title,
      body: p.ask?.body ?? p.title,
      sentAt: p.ask?.at ?? p.createdAt,
      startsAt: p.startsAt,
      stopId: stops[0]?.id ?? null,
      location: stops[0]?.location ?? null,
      stops,
      budgetMax: p.budgetMax,
      status: p.status,
      myAnswer: state.responses.find((r) => r.voterId === mine?.id)?.value ?? null,
      inCount: state.responses.filter((r) => r.planId === p.id && r.value === 'yes').length,
      open: p.ask
        ? askOpen(p)
        : p.status === 'voting' && (!p.startsAt || Date.parse(p.startsAt) > Date.now()),
      isMessage: !!p.ask,
      isClose: isMine
        ? p.ask?.audience === 'close'
        : (state.closeFriends ?? []).includes(p.creatorId),
      canOpen: isParticipant(p, ME),
      audience: isMine ? (p.ask?.audience ?? null) : null,
    };
  };
  function canAccessChat(c: DemoConversation, uid: string) {
    if (c.kind === 'plan')
      return inPlanChat(
        state.plans.find((p) => p.id === c.planId),
        uid,
      );
    if (c.kind === 'group') {
      const g = state.groups.find((x) => x.id === c.groupId);
      return !!g && (g.ownerId === uid || g.memberIds.includes(uid));
    }
    const other = c.memberIds.find((m) => m !== uid);
    return c.memberIds.includes(uid) && !!other && areFriends(uid, other);
  }
  function conversationOf(c: DemoConversation): Conversation {
    const msgs = state.messages
      .filter((m) => m.conversationId === c.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const last = msgs.at(-1);
    const other = c.kind === 'dm' ? profileOf(c.memberIds.find((m) => m !== ME) ?? '') : null;
    const g = state.groups.find((x) => x.id === c.groupId);
    const readAt = state.reads[c.id] ?? '';
    return {
      id: c.id,
      kind: c.kind,
      groupId: c.groupId,
      planId: c.planId ?? null,
      title:
        g?.name ??
        other?.displayName ??
        state.plans.find((p) => p.id === c.planId)?.title ??
        'Chat',
      otherId: other?.id ?? null,
      otherUsername: other?.username ?? null,
      lastBody: last?.body ?? null,
      lastAt: last?.createdAt ?? null,
      lastSenderName: last ? (profileOf(last.senderId)?.displayName ?? 'Former member') : null,
      lastFromMe: last?.senderId === ME,
      unread: msgs.filter((m) => m.senderId !== ME && m.createdAt > readAt).length,
    };
  }
  function chatFor(id: string) {
    const c = state.conversations.find((x) => x.id === id);
    if (!c || !canAccessChat(c, me())) throw new UserFacingError('This chat is not available');
    return c;
  }

  /** Demo only: friends answer a new plan over the next few seconds, and one suggests a change. */
  function simulateFriends(plan: DemoPlan) {
    const later = (ms: number, fn: (live: DemoPlan) => void) =>
      setTimeout(() => {
        const live = state.plans.find((p) => p.id === plan.id);
        if (!live || live.status === 'cancelled') return;
        try {
          fn(live);
          commit();
        } catch {
          // The plan changed underneath the script (e.g. confirmed): skip this step.
        }
      }, ms);
    later(3500, (p) => respondAs(p, { userId: 'u-aisha', token: null }, 'yes'));
    later(8000, (p) => respondAs(p, { userId: null, token: `sim-${p.id}` }, 'yes', 'Marcus'));
    later(14000, (p) => {
      respondAs(p, { userId: 'u-ben', token: null }, 'yes');
      const first = stopsOf(p.id)[0];
      if (first?.startsAt) {
        suggestAs(
          p,
          { userId: 'u-ben', token: null },
          {
            kind: 'edit',
            stopId: first.id,
            proposed: { startsAt: new Date(Date.parse(first.startsAt) + 3_600_000).toISOString() },
            note: 'Can we start an hour later?',
          },
        );
      }
    });
  }
  /** Demo only: one SAMPLE friend the message reached says yes a few seconds later. */
  function simulateAnswer(plan: DemoPlan) {
    const who = ['u-aisha', 'u-ben', 'u-weiling', 'u-dan', 'u-chloe'].find((x) =>
      askIsFor(plan, x),
    );
    if (!who) return;
    setTimeout(() => {
      const live = state.plans.find((p) => p.id === plan.id);
      if (!live || !askOpen(live) || !askIsFor(live, who)) return;
      respondAs(live, { userId: who, token: null }, 'yes');
      if (!live.groupId) {
        if (!live.inviteeIds.includes(who)) live.inviteeIds.push(who);
        planChat(live.id);
      }
      commit();
    }, 5000);
  }
  /** Demo only: when you suggest something, Cheryl agrees a few seconds later. */
  function simulateAgree(sg: DemoSuggestion) {
    setTimeout(() => {
      const plan = state.plans.find((p) => p.id === sg.planId);
      const aisha =
        plan && state.voters.find((v) => v.planId === plan.id && v.userId === 'u-aisha');
      if (!plan || !aisha || sg.status !== 'open' || aisha.id in sg.votes) return;
      try {
        voteSuggestionAs(sg, { userId: 'u-aisha', token: null }, true);
        commit();
      } catch {
        // closed in the meantime
      }
    }, 4000);
  }

  const listItem = (p: DemoPlan, uid: string): PlanListItem => {
    const mine = state.voters.find((v) => v.planId === p.id && v.userId === uid);
    const stops = stopsOf(p.id);
    const answers = state.responses.filter((r) => r.planId === p.id);
    const yes = answers.filter((r) => r.value === 'yes');
    const count = (value: ResponseValue) => answers.filter((r) => r.value === value).length;
    return {
      id: p.id,
      title: p.title,
      kind: p.kind ?? 'scheduled',
      archivedAt: p.archivedAt ?? null,
      interestedCount: count('interested'),
      maybeCount: count('maybe'),
      noCount: count('no'),
      peopleCount: new Set([
        ...memberIds(p),
        ...state.voters.filter((v) => v.planId === p.id).map((v) => v.userId ?? v.id),
      ]).size,
      shareCode: p.shareCode,
      startsAt: p.startsAt,
      voteDeadline: p.voteDeadline,
      status: p.status,
      isCreator: p.creatorId === uid,
      createdAt: p.createdAt,
      stopCount: stops.length,
      firstStopName: stops[0]?.location.name ?? null,
      coverPlaceId: stops.find((x) => x.location.placeId)?.location.placeId ?? null,
      host: (() => {
        if (p.creatorId === uid) return null;
        const u = state.users.find((x) => x.id === p.creatorId);
        return u ? asPerson(u) : null;
      })(),
      yesCount: yes.length,
      myResponse: mine ? (state.responses.find((r) => r.voterId === mine.id)?.value ?? null) : null,
      yesTimes: yes.map((r) => r.at).sort(),
    };
  };

  /** SAMPLE people's ratings, worded so nobody can take them for a real opinion, and your own. */
  const demoRatings = (): DemoRating[] => {
    const at = [...placeById.values()].find((p) => p.name === 'Peranakan Museum')?.id;
    const words = 'SAMPLE · a comment looks like this.';
    return [
      ...(at
        ? [
            { id: 'rating-s1', userId: 'u-aisha', place: at, rating: 5, comment: words, audience: 'friends', at: '2026-12-01' } as const, // prettier-ignore
            { id: 'rating-s2', userId: 'u-priya', place: at, rating: 4, comment: words, audience: 'everyone', at: '2026-11-01' } as const, // prettier-ignore
          ]
        : []),
      ...(state.ratings ?? []),
    ];
  };
  /** For the planner on this device. Signed out, there is nothing hidden. */
  const hiddenNow = () => backend.hidden.list().catch(() => []);
  const backend: Backend = {
    mode: 'demo',

    auth: {
      getSession: () => run(() => state.session),
      onChange(cb) {
        authListeners.add(cb);
        return () => authListeners.delete(cb);
      },
      sendCode: (email) =>
        run(() => {
          if (!/^\S+@\S+\.\S+$/.test(email)) throw new UserFacingError('That email looks off');
        }),
      signInWithGoogleIdToken: () =>
        run(() => {
          throw new UserFacingError('Google sign-in is not available in demo mode');
        }),
      signInWithGoogle: () =>
        run(() => {
          throw new UserFacingError('Google sign-in is not available in demo mode');
        }),
      verifyCode: (email, code) =>
        run(() => {
          if (code !== DEMO_CODE) throw new UserFacingError('In demo mode the code is 123456');
          state.session = { userId: ME, email };
          // The one-tap tour signs in with a ready profile in the same step, so the app goes
          // straight home instead of flashing the username screen.
          if (email === DEMO_TOUR_EMAIL && !state.users.some((u) => u.id === ME)) {
            state.users = [...state.users, person(ME, 'demo_you', 'You')];
          }
          commit();
          for (const l of authListeners) l(state.session);
          return state.session;
        }),
      signOut: () =>
        run(() => {
          state.session = null;
          commit();
          for (const l of authListeners) l(null);
        }),
      deleteAccount: () =>
        run(() => {
          state = initialState();
          commit();
          for (const l of authListeners) l(null);
        }),
    },

    profiles: {
      me: () => run(() => (state.session ? (profileOf(ME) ?? null) : null)),
      create: ({ username, displayName, ...basics }) =>
        run(() => {
          me();
          if (basics.birthYear == null)
            throw new UserFacingError('Enter a real birth year. You need to be 13 or older.');
          checkYear(basics.birthYear);
          if (state.users.some((u) => u.username === username)) {
            throw new UserFacingError('That username is taken');
          }
          const p = person(ME, username, displayName);
          state.users = [...state.users.filter((u) => u.id !== ME), p];
          saveBasics(basics);
          commit();
          return profileOf(ME)!;
        }),
      basics: () =>
        run(() => {
          me();
          const b = state.basics;
          const birthYear = state.birthYears[ME] ?? null;
          return b || birthYear
            ? {
                birthYear,
                gender: b?.gender ?? null,
                homeArea: b?.homeArea ?? null,
                under18Until: b?.under18Until ?? null,
              }
            : null;
        }),
      setBasics: (b) =>
        run(() => {
          me();
          if (b.birthYear != null) checkYear(b.birthYear);
          saveBasics(b);
          const p = state.users.find((u) => u.id === ME);
          if (p && bandOf(ME) !== 'adult')
            p.interests = p.interests.filter((k) => !interestByKey(k)?.adultsOnly);
          commit();
          return profileOf(ME)!;
        }),
      update: (patch) =>
        run(() => {
          me();
          if (bandOf(ME) !== 'adult' && patch.interests?.some((k) => interestByKey(k)?.adultsOnly))
            throw new UserFacingError('That one is for people aged 18 and over');
          if (
            (patch.interests?.length ?? 0) + (patch.customInterests?.length ?? 0) >
            MAX_INTERESTS
          ) {
            throw new UserFacingError(`Pick up to ${MAX_INTERESTS} interests`);
          }
          if (patch.customInterests) customInterestsSchema.parse(patch.customInterests);
          const p = state.users.find((u) => u.id === ME)!;
          Object.assign(p, patch);
          commit();
          return profileOf(ME)!;
        }),
      usernameAvailable: (username) =>
        run(
          () =>
            /^[a-z0-9_]{3,20}$/.test(username) &&
            !state.users.some((u) => u.username === username && u.id !== ME),
        ),

      // On the device only: the picked, resized picture is kept as its local data URI.
      setAvatar: (localUri) =>
        run(() => {
          const u = state.users.find((x) => x.id === ME);
          if (!u) throw new UserFacingError('Sign in first');
          u.avatarUrl = localUri;
          commit();
          return profileOf(ME)!;
        }),
      setFace: (code) =>
        run(() => {
          const u = state.users.find((x) => x.id === ME);
          if (!u) throw new UserFacingError('Sign in first');
          u.avatarUrl = code;
          commit();
          return profileOf(ME)!;
        }),
      removeAvatar: () =>
        run(() => {
          const u = state.users.find((x) => x.id === ME);
          if (!u) throw new UserFacingError('Sign in first');
          u.avatarUrl = null;
          commit();
          return profileOf(ME)!;
        }),
    },

    interests: {
      // The app's own copy, with the pictures from the same public storage as the live app.
      catalogue: () => run(() => []),
    },

    hidden: {
      list: () => run(() => [...(state.hidden ?? [])]),
      set: (target, on) =>
        run(() => {
          me();
          const rest = (state.hidden ?? []).filter(
            (h) => h.type !== target.type || h.id !== target.id,
          );
          const name =
            target.type === 'place'
              ? placeById.get(target.id)?.name
              : target.type === 'event'
                ? listingById.get(target.id)?.title
                : kindLabel(target.id);
          state.hidden = on
            ? [{ ...target, name: name ?? target.id, at: new Date().toISOString() }, ...rest]
            : rest;
          commit();
        }),
    },

    places: {
      // Browsing shows only the real snapshot, like the live app; SAMPLE places stay reachable by id.
      list: async () => {
        const real = places.filter((p) => !samplePlaceIds.has(p.id));
        const cool = ((await loadOpenPlaces()) ?? []).filter(
          (r) => r.confidence >= SURE && nicheOf(r),
        );
        await openHoursReady();
        const all = withOpenPlaces(real.map(withOpenHours), cool);
        // Known from now on, so hearts, plans and pages find them by id.
        for (const p of all) if (!placeById.has(p.id) || p.hoursFrom) placeById.set(p.id, p);
        return run(() => all);
      },
      get: async (id) => {
        const had = placeById.get(id);
        await openHoursReady();
        if (had) return run(() => withOpenHours(had));
        const row = (await loadOpenPlaces())?.find((r) => r.id === id);
        return row ? openToPlace(row) : null;
      },
      openIn: async (b) =>
        ((await loadOpenPlaces()) ?? [])
          .filter((r) => r.lat >= b.south && r.lat < b.north && r.lng >= b.west && r.lng < b.east)
          .slice(0, b.north - b.south > 0.05 ? 1000 : 8000)
          .map(openToPlace),
      openOfKinds: async (kinds, limit = 1000) =>
        ((await loadOpenPlaces()) ?? [])
          .filter((r) => r.kinds.some((k) => kinds.includes(k)))
          .slice(0, limit)
          .map(openToPlace),
      searchOpen: async (q) => searchOpenRows((await loadOpenPlaces()) ?? [], q),
      // On this device only, like everything in the demo.
      photos: (id) =>
        run(() => [
          ...fallbackPhotos(placeById.get(id) ?? null),
          ...addedPhotos.filter((p) => p.placeId === id),
        ]),
      googlePhoto: () => Promise.resolve(null),
      googleHours: () => Promise.resolve(null),
      siteOf: () => Promise.resolve(null),
      googleSite: () => Promise.resolve(null),
      myPhotos: (id) =>
        run(() => new Set(addedPhotos.filter((p) => p.placeId === id).map((p) => p.id))),
      addPhoto: (placeId, photo) =>
        run(() => {
          me();
          addedPhotos.push({
            id: newId('photo'),
            placeId,
            url: photo.full,
            thumbUrl: photo.thumb,
            credit: 'Added by you, on this device only',
            sourceUrl: null,
            representative: false,
            reportable: true,
          });
        }),
      removePhoto: (id) =>
        run(() => {
          addedPhotos = addedPhotos.filter((p) => p.id !== id);
        }),
      reportPhoto: () => run(() => undefined),
      photosToCheck: () => run(() => []),
      decidePhoto: () => run(() => undefined),
      myHearts: () =>
        run(() => new Set(state.hearts.filter((h) => h.userId === ME).map((h) => h.placeId))),
      myVisits: () =>
        run(
          () => new Map(state.visits.filter((v) => v.userId === ME).map((v) => [v.placeId, v.on])),
        ),
      setHeart: (placeId, on) =>
        run(() => {
          me();
          state.hearts = state.hearts.filter((h) => !(h.userId === ME && h.placeId === placeId));
          if (on) state.hearts.push({ userId: ME, placeId });
          commit();
        }),
      setVisited: (placeId, on) =>
        run(() => {
          me();
          state.visits = state.visits.filter((v) => !(v.userId === ME && v.placeId === placeId));
          if (on)
            state.visits.push({ userId: ME, placeId, on: new Date().toISOString().slice(0, 10) });
          commit();
        }),
      // One person's answers never add up to three, so the demo never shows a count.
      answerVisit: () => run(() => undefined),
      peopleSay: () => run(() => new Map()),
      friendHearts: () =>
        run(() => {
          const out = new Map<string, Person[]>();
          for (const h of state.hearts) {
            if (h.userId === ME || !areFriends(ME, h.userId)) continue;
            const u = profileOf(h.userId);
            if (!u || u.heartsVisibility === 'private') continue;
            out.set(h.placeId, [...(out.get(h.placeId) ?? []), asPerson(u)]);
          }
          return out;
        }),
      report: (placeId, reason, note) =>
        run(() => {
          me();
          state.reports.push({ placeId, reason, note });
          commit();
        }),
      add: (p) =>
        run(() => {
          me();
          const name = p.name.trim().replace(/\s+/g, ' ');
          if (name.length < 2 || name.length > 80)
            throw new Error('a place name must be 2 to 80 characters');
          const same = places.find(
            (x) =>
              x.name.toLowerCase() === name.toLowerCase() &&
              Math.abs(x.lat - p.lat) < 0.0015 &&
              Math.abs(x.lng - p.lng) < 0.0015,
          );
          if (same) return same.id;
          const id = `demo-place-${places.length + 1}`;
          const place: Place = {
            id,
            name,
            slug: id,
            category: p.category,
            description: 'Added by the Hangoutz community.',
            address: p.address,
            area: p.area,
            lat: p.lat,
            lng: p.lng,
            nearestMrtCode: null,
            nearestMrtName: null,
            walkMinutes: null,
            priceBand: p.priceBand,
            tags: [],
            indoor: false,
            openingHours: null,
            photoUrl: null,
            photoCredit: null,
            photoSourceUrl: null,
            photoThumbUrl: null,
            photoRepresentative: false,
            kind: null,
            website: null,
            createdAt: new Date().toISOString(),
          };
          places.push(place);
          placeById.set(id, place);
          return id;
        }),
    },

    ratings: {
      of: (place) =>
        run(() => {
          const key = 'placeId' in place ? place.placeId : place.googlePlaceId;
          return demoRatings()
            .filter((r) => r.place === key)
            .flatMap((r): PlaceReview[] => {
              const mine = r.userId === ME;
              const friend = !mine && areFriends(ME, r.userId);
              if (!mine && (state.muted ?? []).includes(r.userId)) return [];
              if (!mine && !friend && (r.audience !== 'everyone' || !r.comment)) return [];
              const { id, rating, comment } = r;
              const month = `${r.at.slice(0, 7)}-01`;
              return [
                {
                  id,
                  rating,
                  comment,
                  mine,
                  friendId: friend ? r.userId : null,
                  audience: mine ? r.audience : null,
                  hidden: false,
                  month,
                },
              ];
            })
            .sort(
              (a, b) =>
                Number(b.mine) - Number(a.mine) || Number(!a.friendId) - Number(!b.friendId),
            );
        }),
      save: (place, input) =>
        run(() => {
          me();
          const key = 'placeId' in place ? place.placeId : place.googlePlaceId;
          if (containsProfanity(input.comment ?? '')) throw new UserFacingError(PROFANITY_MESSAGE);
          state.ratings = [
            ...(state.ratings ?? []).filter((r) => r.userId !== ME || r.place !== key),
            { ...input, id: `rating-${key}`, userId: ME, place: key, at: new Date().toISOString() },
          ];
          commit();
        }),
      remove: (place) =>
        run(() => {
          me();
          const key = 'placeId' in place ? place.placeId : place.googlePlaceId;
          state.ratings = (state.ratings ?? []).filter((r) => r.userId !== ME || r.place !== key);
          commit();
        }),
      report: () => run(() => undefined),
      muteAuthor: (id) =>
        run(() => {
          const by = demoRatings().find((r) => r.id === id)?.userId;
          if (by) state.muted = [...new Set([...(state.muted ?? []), by])];
          commit();
        }),
      clearMutes: () =>
        run(() => {
          const n = state.muted?.length ?? 0;
          state.muted = [];
          commit();
          return n;
        }),
      // Five different people never rated anything in the demo, so it shows no average.
      signals: () => run(() => new Map()),
      friendsLike: () =>
        run(() => {
          const out = new Map<string, string[]>();
          for (const r of demoRatings())
            if (r.rating >= 4 && r.userId !== ME && areFriends(ME, r.userId))
              out.set(r.place, [...(out.get(r.place) ?? []), r.userId]);
          return out;
        }),
    },

    finds: {
      send: (f) =>
        run(() => {
          me();
          if (f.name.trim().length < 2) throw new UserFacingError('Give it a name');
          state.finds = [
            {
              id: `find-${Date.now().toString(36)}`,
              name: f.name.trim(),
              why: f.why.trim(),
              status: 'waiting',
              sentOn: sgDate(new Date().toISOString()),
              placeId: null,
              listingId: null,
            },
            ...(state.finds ?? []),
          ];
          commit();
        }),
      mine: () => run(() => [...(state.finds ?? [])]),
      withdraw: (id) =>
        run(() => {
          state.finds = (state.finds ?? []).filter((f) => f.id !== id);
          commit();
        }),
      foundBy: () => run(() => null),
      missing: () => undefined,
    },

    publicPlans: {
      preview: (planId, w) => run(() => previewOf(planId, w)),
      post: (planId, w) =>
        run(() => {
          const p = previewOf(planId, w);
          if (p.plan.stops.length < MIN_PUBLIC_STOPS)
            throw new UserFacingError('A shared plan needs two public places');
          if (p.plan.stops.length > MAX_PUBLIC_STOPS)
            throw new UserFacingError('A shared plan holds up to eight stops');
          if ((state.shared ?? []).some((x) => x.planId === planId))
            throw new UserFacingError('You have shared this plan already');
          const id = `shared-${Date.now().toString(36)}`;
          const status = p.read_first ? 'review' : 'live';
          const ends = Math.max(
            ...stopsOf(planId).map((s) => (s.startsAt ? Date.parse(s.startsAt) : 0)),
          );
          const dayAfter = Date.parse(`${sgDate(new Date(ends).toISOString())}T16:00:00Z`);
          const liveFrom = new Date(Math.max(Date.now(), ends ? dayAfter : 0)).toISOString();
          state.shared = [
            {
              id,
              planId,
              status,
              liveFrom,
              used: 0,
              plan: { ...p.plan, id, hearted: false, mine: true },
            },
            ...(state.shared ?? []),
          ];
          commit();
          return { status, liveNow: status === 'live' && Date.parse(liveFrom) <= Date.now() };
        }),
      takeDown: (id) =>
        run(() => {
          state.shared = (state.shared ?? []).filter((x) => x.id !== id);
          commit();
        }),
      mine: () => run(() => [...(state.shared ?? [])]),
      feed: () => run(() => sharedNow()),
      get: (id) => run(() => sharedNow().find((x) => x.id === id) ?? null),
      heart: (id, on) =>
        run(() => {
          const rest = (state.sharedHearts ?? []).filter((x) => x !== id);
          state.sharedHearts = on ? [...rest, id] : rest;
          commit();
        }),
      used: () => run(() => undefined),
      report: () => run(() => undefined),
      queue: () => run(() => []),
      review: () => run(() => undefined),
    },

    // A walk through the review with SAMPLE drafts. Nothing here touches the real catalogue.
    // The demo's own small world, counted for real.
    stats: () =>
      run(() => {
        const today = Date.parse(sgDate(new Date().toISOString()));
        const days = Array.from({ length: 30 }, (_, i) => {
          const day = new Date(today - (29 - i) * 86_400_000).toISOString().slice(0, 10);
          return {
            day,
            signups: i === 29 ? state.users.length : 0,
            active: i === 29 ? 1 : 0,
            plans: state.plans.filter((p) => p.createdAt.slice(0, 10) === day).length,
          };
        });
        const n = state.users.length;
        const listed = [...placeById.values()];
        const none = { ever: 0, new_7: 0, today: 0, days: days.map((d) => ({ day: d.day, n: 0 })) };
        return {
          visits: { since: null, open: none, guest: none, guest_plan: none },
          at: new Date().toISOString(),
          accounts: n,
          signed_in_ever: 1,
          active_today: 1,
          active_7: 1,
          active_30: 1,
          returning_7: 0,
          days,
          friendships: state.friendships.length,
          people_with_a_friend: n,
          groups: state.groups.length,
          plans: state.plans.length,
          plans_7: days.slice(-7).reduce((t, d) => t + d.plans, 0),
          ai_plans: 0,
          ai_plans_7: 0,
          people_who_planned: new Set(state.plans.map((p) => p.creatorId)).size,
          yes_answers: 0,
          messages_7: 0,
          hearts: state.hearts.length,
          places: listed.length,
          places_with_photo: listed.filter((p) => p.photoUrl).length,
          open_places: 0,
          events: 0,
          community_photos: addedPhotos.length,
          waiting: { photos: 0, listings: 0 },
          google: [],
        };
      }),

    radar: {
      allowed: () => run(() => true),
      queue: () => run(() => radarDrafts.map((d) => ({ ...d }))),
      edit: (id, patch) =>
        run(() => {
          radarDrafts = radarDrafts.map((d) => (d.id === id ? { ...d, ...patch } : d));
        }),
      approve: (id) =>
        run(() => {
          const d = radarDrafts.find((x) => x.id === id);
          radarDrafts = radarDrafts.filter((x) => x.id !== id);
          radarApproved += 1;
          return { kind: d?.target ?? 'place', id };
        }),
      skip: (id) =>
        run(() => {
          radarDrafts = radarDrafts.filter((x) => x.id !== id);
        }),
      rechecks: () => run(() => ({ total: 0, items: [] })),
      recheck: () => run(() => undefined),
      overview: () =>
        run(() => ({
          goal: RADAR_WEEKLY_GOAL,
          this_week: radarApproved,
          last_week: 0,
          waiting: radarDrafts.length,
          missing: [],
          sources: [],
          scouts: [],
        })),
      setScout: () => run(() => undefined),
      saveSource: () => run(() => undefined),
    },

    drafts: {
      list: () =>
        run(() =>
          [...(state.drafts ?? [])]
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .map((d) => ({ ...d, items: [...d.items] })),
        ),
      create: (item) =>
        run(() => {
          me();
          const id = `draft-${Date.now().toString(36)}`;
          state.drafts = [
            ...(state.drafts ?? []),
            { id, updatedAt: new Date().toISOString(), items: [item] },
          ];
          commit();
          return id;
        }),
      set: (draftId, item, on) =>
        run(() => {
          me();
          const d = (state.drafts ?? []).find((x) => x.id === draftId);
          if (!d) throw new UserFacingError('That draft is not there any more.');
          const rest = d.items.filter((i) => i.kind !== item.kind || i.id !== item.id);
          if (on && rest.length >= MAX_DRAFT_ITEMS)
            throw new UserFacingError('A draft holds up to 6 places.');
          d.items = on ? [...rest, item] : rest;
          d.updatedAt = new Date().toISOString();
          commit();
        }),
      remove: (draftId) =>
        run(() => {
          state.drafts = (state.drafts ?? []).filter((d) => d.id !== draftId);
          commit();
        }),
    },

    friends: {
      overview: () =>
        run(() => {
          const out: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
          for (const f of state.friendships) {
            if (f.status === 'blocked' || (f.a !== ME && f.b !== ME)) continue;
            const other = profileOf(f.a === ME ? f.b : f.a);
            if (!other) continue;
            if (f.status === 'accepted') out.friends.push(asPerson(other));
            else if (f.a === ME) out.outgoing.push(asPerson(other));
            else out.incoming.push(asPerson(other));
          }
          out.friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
          return out;
        }),
      search: (username) =>
        run(() => {
          const u = state.users.find(
            (x) => x.username === username.trim().toLowerCase() && x.id !== ME,
          );
          if (!u || blocked(ME, u.id)) return null;
          const f = rel(ME, u.id);
          const relation: Relation = !f
            ? 'none'
            : f.status === 'accepted'
              ? 'friends'
              : f.a === ME
                ? 'requested'
                : 'incoming';
          return { ...asPerson(u), relation };
        }),
      request: (userId) =>
        run((): Relation => {
          me();
          const f = rel(ME, userId);
          if (f?.status === 'blocked') throw new UserFacingError('User not found');
          if (f?.status === 'accepted') return 'friends';
          if (f && f.a === userId) {
            f.status = 'accepted';
            commit();
            return 'friends';
          }
          if (!f) state.friendships.push({ a: ME, b: userId, status: 'pending' });
          commit();
          // Demo nicety: requests are accepted a moment later, so you can see overlap appear.
          setTimeout(() => {
            const pending = state.friendships.find(
              (x) => x.a === ME && x.b === userId && x.status === 'pending',
            );
            if (pending) {
              pending.status = 'accepted';
              commit();
            }
          }, 2500);
          return 'requested';
        }),
      respond: (userId, accept) =>
        run(() => {
          const f = state.friendships.find(
            (x) => x.a === userId && x.b === ME && x.status === 'pending',
          );
          if (!f) return;
          if (accept) f.status = 'accepted';
          else state.friendships = state.friendships.filter((x) => x !== f);
          commit();
        }),
      remove: (userId) =>
        run(() => {
          state.friendships = state.friendships.filter(
            (f) =>
              !(
                f.status !== 'blocked' &&
                ((f.a === ME && f.b === userId) || (f.a === userId && f.b === ME))
              ),
          );
          commit();
        }),
      block: (userId) =>
        run(() => {
          state.friendships = state.friendships.filter(
            (f) => !((f.a === ME && f.b === userId) || (f.a === userId && f.b === ME)),
          );
          state.friendships.push({ a: ME, b: userId, status: 'blocked' });
          for (const g of state.groups) {
            if (g.ownerId === ME) g.memberIds = g.memberIds.filter((m) => m !== userId);
          }
          commit();
        }),
      unblock: (userId) =>
        run(() => {
          state.friendships = state.friendships.filter(
            (f) => !(f.a === ME && f.b === userId && f.status === 'blocked'),
          );
          commit();
        }),
      blocked: () =>
        run(() =>
          state.friendships
            .filter((f) => f.a === ME && f.status === 'blocked')
            .flatMap((f) => {
              const u = profileOf(f.b);
              return u ? [asPerson(u)] : [];
            }),
        ),
      close: () => run(() => (state.closeFriends ?? []).filter((id) => areFriends(ME, id))),
      setClose: (userId, on) =>
        run(() => {
          me();
          if (on && !areFriends(ME, userId))
            throw new UserFacingError('Only friends can go on the list');
          const rest = (state.closeFriends ?? []).filter((x) => x !== userId && areFriends(ME, x));
          state.closeFriends = on ? [...rest, userId] : rest;
          commit();
        }),
      // Demo: nothing is sent anywhere; the report is acknowledged like the real one.
      report: (userId) =>
        run(() => {
          if (me() === userId) throw new UserFacingError('You can’t report yourself');
          if (!profileOf(userId)) throw new UserFacingError('Account not found');
        }),
    },

    groups: {
      list: () =>
        run(() =>
          state.groups
            .filter((g) => g.ownerId === ME || g.memberIds.includes(ME))
            .map((g): Group => ({
              id: g.id,
              name: g.name,
              ownerId: g.ownerId,
              isOwner: g.ownerId === ME,
              members: [g.ownerId, ...g.memberIds].flatMap((id) => {
                const u = profileOf(id);
                return u ? [asPerson(u)] : [];
              }),
            })),
        ),
      create: (name, memberIds) =>
        run(() => {
          me();
          if (memberIds.some((m) => !areFriends(ME, m)))
            throw new UserFacingError('You can only add friends');
          const g = { id: newId('group'), name: name.trim(), ownerId: ME, memberIds };
          state.groups.push(g);
          commit();
          return { id: g.id, name: g.name, ownerId: ME, isOwner: true, members: [] };
        }),
      update: (id, { name, memberIds }) =>
        run(() => {
          const g = state.groups.find((x) => x.id === id && x.ownerId === ME);
          if (!g) throw new UserFacingError('Only the owner can edit this group');
          g.name = name.trim();
          g.memberIds = memberIds.filter((m) => m !== ME && areFriends(ME, m));
          commit();
        }),
      remove: (id) =>
        run(() => {
          state.groups = state.groups.filter((g) => !(g.id === id && g.ownerId === ME));
          commit();
        }),
      leave: (id) =>
        run(() => {
          const g = state.groups.find((x) => x.id === id);
          if (g) g.memberIds = g.memberIds.filter((m) => m !== ME);
          commit();
        }),
      listings: (groupId) =>
        run(() => {
          memberGroup(groupId);
          return state.groupListings
            .filter((x) => x.groupId === groupId && listingById.has(x.listingId))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((x): GroupListing => {
              const u = profileOf(x.addedBy);
              return {
                listingId: x.listingId,
                addedBy: u
                  ? { id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl }
                  : null,
                addedByMe: x.addedBy === ME,
                note: x.note,
                createdAt: x.createdAt,
              };
            });
        }),
      shareListing: (groupId, listingId, note) =>
        run(() => {
          memberGroup(groupId);
          if (!listingById.has(listingId)) throw new UserFacingError('Listing not found');
          if (state.groupListings.some((x) => x.groupId === groupId && x.listingId === listingId))
            return;
          state.groupListings.push({
            groupId,
            listingId,
            addedBy: ME,
            note: note?.trim() ? note.trim().slice(0, MAX_GROUP_LISTING_NOTE) : null,
            createdAt: new Date().toISOString(),
          });
          commit();
        }),
      unshareListing: (groupId, listingId) =>
        run(() => {
          const g = memberGroup(groupId);
          state.groupListings = state.groupListings.filter(
            (x) =>
              !(
                x.groupId === groupId &&
                x.listingId === listingId &&
                (x.addedBy === ME || g.ownerId === ME)
              ),
          );
          commit();
        }),
    },

    plans: {
      list: () =>
        run(() =>
          state.plans
            .filter((p) => isParticipant(p, ME))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((p) => listItem(p, ME)),
        ),
      get: (id) =>
        run((): PlanDetail | null => {
          const p = state.plans.find((x) => x.id === id);
          if (!p || !isParticipant(p, ME)) return null;
          const mine = state.voters.find((v) => v.planId === p.id && v.userId === ME);
          return {
            ...timelineOf(p, mine),
            id: p.id,
            creatorId: p.creatorId,
            isCreator: p.creatorId === ME,
            groupName: state.groups.find((g) => g.id === p.groupId)?.name ?? null,
            guestListMode: p.guestListMode ?? 'creator',
            members: memberIds(p).flatMap((uid) => {
              const u = profileOf(uid);
              return u ? [asPerson(u)] : [];
            }),
            nominations: nominationsOf(p),
            collab: collabOf(p),
          };
        }),
      create: (input) =>
        run(() => {
          me();
          const title = input.title.trim();
          if (title.length < 1 || title.length > 60) throw new UserFacingError('Give it a title');
          if (input.stops.length < 1 || input.stops.length > MAX_PLAN_STOPS) {
            throw new UserFacingError('A plan needs 1 to 8 stops');
          }
          if (input.voteDeadline && Date.parse(input.voteDeadline) < Date.now()) {
            throw new UserFacingError('The deadline has to be in the future');
          }
          const kind = input.kind ?? 'scheduled';
          const choices = (input.choices ?? [])
            .map((c) => ({ ...c, label: c.label.trim() }))
            .filter((c) => c.label);
          if (kind === 'decide' && (choices.length < 2 || choices.length > 6)) {
            throw new UserFacingError('A group decision needs 2 to 6 options');
          }
          const stops = input.stops.map((d) => ({
            startsAt: d.startsAt,
            location: cleanLocation(d.location),
            note: cleanNote(d.note),
          }));
          const now = new Date();
          const plan: DemoPlan = {
            id: newId('plan'),
            creatorId: ME,
            title,
            startsAt: null,
            voteDeadline: input.voteDeadline,
            kind,
            archivedAt: null,
            choices:
              kind === 'decide'
                ? choices.map((c, i) => ({
                    id: newId('choice'),
                    position: i + 1,
                    label: c.label.slice(0, 80),
                    placeId: c.placeId && placeById.has(c.placeId) ? c.placeId : null,
                    voterIds: [],
                  }))
                : [],
            groupId: input.groupId,
            inviteeIds: input.inviteeIds,
            shareCode: generateShareCode(rng),
            status: 'voting',
            createdAt: now.toISOString(),
            budgetMax: input.budgetMax,
            guestListMode: input.guestListMode ?? 'creator',
          };
          state.plans.push(plan);
          stops.forEach((d, i) =>
            state.stops.push({ id: newId('stop'), planId: plan.id, position: i + 1, ...d }),
          );
          syncStart(plan);
          respondAs(plan, { userId: ME, token: null }, 'yes');
          commit();
          simulateFriends(plan);
          return { id: plan.id, shareCode: plan.shareCode };
        }),
      ask: (input) =>
        run(() => {
          me();
          const body = input.body.trim().replace(/\s+/g, ' ');
          if (!body || body.length > MAX_ASK_LENGTH)
            throw new UserFacingError('A message is 1 to 200 characters');
          if (containsProfanity(body)) throw new UserFacingError(PROFANITY_MESSAGE);
          if (input.startsAt && Date.parse(input.startsAt) < Date.now() - 5 * 60_000)
            throw new UserFacingError('That time has passed');
          const people = [...new Set(input.people ?? [])];
          if (input.audience === 'picked') {
            if (!people.length) throw new UserFacingError('Pick 1 to 30 friends');
            if (people.some((x) => !areFriends(ME, x)))
              throw new UserFacingError('You can only ask friends');
          }
          if (input.audience === 'close' && !(state.closeFriends ?? []).length)
            throw new UserFacingError('Pick your close friends first');
          const group = state.groups.find((g) => g.id === input.groupId);
          if (input.audience === 'group' && !group) throw new UserFacingError('Pick a group');
          const now = new Date().toISOString();
          const plan: DemoPlan = {
            id: newId('plan'),
            creatorId: ME,
            title: body.length <= 60 ? body : `${body.slice(0, 57).trimEnd()}…`,
            startsAt: null,
            voteDeadline: null,
            kind: 'spontaneous',
            groupId: input.audience === 'group' ? group!.id : null,
            inviteeIds: [],
            shareCode: generateShareCode(rng),
            status: 'voting',
            createdAt: now,
            budgetMax: null,
            ask: { body, audience: input.audience, people, at: now },
          };
          const location = cleanLocation(
            input.location ?? {
              placeId: null,
              name: UNDECIDED_PLACE,
              address: null,
              lat: null,
              lng: null,
            },
          );
          state.plans.push(plan);
          state.stops.push({
            id: newId('stop'),
            planId: plan.id,
            position: 1,
            startsAt: input.startsAt,
            location,
            note: null,
          });
          syncStart(plan);
          respondAs(plan, { userId: ME, token: null }, 'yes');
          if (group && plan.groupId) {
            let c = state.conversations.find((x) => x.groupId === group.id);
            if (!c) {
              c = { id: `chat-${group.id}`, kind: 'group', groupId: group.id, memberIds: [] };
              state.conversations.push(c);
            }
            state.messages.push({ ...msg(newId('m'), c.id, ME, body, now), planId: plan.id });
            state.reads[c.id] = now;
          }
          // Picked friends each get it in their own chat, like plan_message_to_chats().
          if (input.audience === 'picked')
            for (const who of people) {
              let c = state.conversations.find(
                (x) => x.kind === 'dm' && x.memberIds.includes(who) && x.memberIds.includes(ME),
              );
              if (!c) {
                c = { id: newId('chat'), kind: 'dm', groupId: null, memberIds: [ME, who] };
                state.conversations.push(c);
              }
              state.messages.push({ ...msg(newId('m'), c.id, ME, body, now), planId: plan.id });
              state.reads[c.id] = now;
            }
          commit();
          simulateAnswer(plan);
          return { id: plan.id, shareCode: plan.shareCode };
        }),
      stories: () =>
        run(() =>
          state.plans
            .filter((p) => p.ask && (p.ask.audience === 'friends' || p.ask.audience === 'close'))
            .filter((p) => askIsFor(p, ME) && askOpen(p))
            .map(cardOf)
            .sort(
              (a, b) => Number(b.isMine) - Number(a.isMine) || b.sentAt.localeCompare(a.sentAt),
            ),
        ),
      answerAsk: (planId, value) =>
        run(() => {
          me();
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !askIsFor(p, ME)) throw new UserFacingError('Plan not found');
          if (p.creatorId === ME) throw new UserFacingError('It is your plan');
          if (value === null) {
            const v = state.voters.find((x) => x.planId === planId && x.userId === ME);
            state.voters = state.voters.filter((x) => x !== v);
            state.responses = state.responses.filter((r) => r.voterId !== v?.id);
            if (!p.groupId) p.inviteeIds = p.inviteeIds.filter((x) => x !== ME);
            commit();
            return;
          }
          if (!askOpen(p)) throw new UserFacingError('This one is over');
          respondAs(p, { userId: ME, token: null }, value);
          if (!p.groupId) {
            if (!p.inviteeIds.includes(ME)) p.inviteeIds.push(ME);
            if (value === 'yes') planChat(planId);
          }
          commit();
        }),
      confirm: (id) =>
        run(() => {
          const p = state.plans.find((x) => x.id === id && x.creatorId === ME);
          if (!p) throw new UserFacingError('Only the organiser can confirm');
          if (p.status === 'voting') p.status = 'locked';
          for (const sg of state.suggestions)
            if (sg.planId === id && sg.status === 'open') sg.status = 'closed';
          commit();
        }),
      cancel: (id) =>
        run(() => {
          const p = state.plans.find((x) => x.id === id && x.creatorId === ME);
          if (p && p.status !== 'cancelled') p.status = 'cancelled';
          commit();
        }),
      archive: (planId, archived) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          if (!p) throw new UserFacingError('Only the organiser can archive a plan');
          p.archivedAt = archived ? new Date().toISOString() : null;
          commit();
        }),
      setDeadline: (planId, deadline) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          if (!p || p.status !== 'voting')
            throw new UserFacingError('Only the organiser can change the deadline');
          if (deadline && Date.parse(deadline) < Date.now())
            throw new UserFacingError('The deadline has to be in the future');
          p.voteDeadline = deadline;
          commit();
        }),
      voteChoice: (planId, choiceId, on) =>
        run(() => {
          me();
          const p = state.plans.find((x) => x.id === planId);
          const c = p?.choices?.find((x) => x.id === choiceId);
          if (!p || !c || !isParticipant(p, ME)) throw new UserFacingError('Option not found');
          if (p.status !== 'voting') throw new UserFacingError('This plan is already decided');
          const v = voterFor(p, { userId: ME, token: null });
          c.voterIds = c.voterIds.filter((x) => x !== v.id);
          if (on) c.voterIds.push(v.id);
          commit();
        }),
      saveGenerated: (planId, plan, original) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          if (!p) throw new UserFacingError('Plan not found');
          stopsOf(planId).forEach((st, i) => {
            const it = plan.items[i];
            if (!it) return;
            st.extra = {
              durationMinutes: it.durationMinutes,
              costPerPerson: it.costPerPerson.min,
              costUnverified: !it.costPerPerson.verified,
              alternatives: it.alternatives,
              listingId: it.venueKind === 'event' ? it.venueId : null,
              origin: plan.generatedBy === 'model' ? 'ai' : 'ranker',
            };
          });
          p.snapshot ??= original;
          commit();
          return true;
        }),
      friends: () =>
        run(() =>
          state.plans
            .filter(
              (p) =>
                p.visibility === 'friends' &&
                p.status !== 'cancelled' &&
                p.creatorId !== ME &&
                areFriends(ME, p.creatorId),
            )
            .sort((a, b) => (b.startsAt ?? b.createdAt).localeCompare(a.startsAt ?? a.createdAt))
            .flatMap((p) => {
              const c = profileOf(p.creatorId);
              if (!c) return [];
              return [
                {
                  id: p.id,
                  title: p.title,
                  startsAt: p.startsAt,
                  createdAt: p.createdAt,
                  creator: { id: c.id, displayName: c.displayName, avatarUrl: c.avatarUrl },
                  stops: stopsOf(p.id).map((st) => ({
                    name: st.location.name,
                    placeId: st.location.placeId,
                  })),
                  participants: state.voters.filter((v) => v.planId === p.id && v.userId).length,
                },
              ];
            }),
        ),
      saveItinerary: (planId, expectedVersion, stops) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !isParticipant(p, ME) || !collabOf(p).canEdit)
            throw new UserFacingError('You cannot edit this plan');
          if (stops.length < 1 || stops.length > 12)
            throw new UserFacingError('A plan has 1 to 12 stops');
          if ((p.version ?? 1) !== expectedVersion)
            throw new UserFacingError(
              'Someone else changed this plan. Reload to see their version.',
            );
          const clean = stops.map((st) => ({
            startsAt: st.startsAt,
            location: cleanLocation(st.location),
            note: cleanNote(st.note),
            extra: {
              durationMinutes: st.durationMinutes,
              costPerPerson: st.costPerPerson,
              costUnverified: st.costUnverified,
              alternatives: st.alternatives.slice(0, 3),
              listingId: st.listingId,
              origin: st.origin,
            },
          }));
          state.stops = state.stops.filter((x) => x.planId !== planId);
          clean.forEach((d, i) =>
            state.stops.push({ id: newId('stop'), planId, position: i + 1, ...d }),
          );
          p.version = (p.version ?? 1) + 1;
          syncStart(p);
          commit();
          return p.version;
        }),
      setRole: (planId, userId, role) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          if (!p) throw new UserFacingError('Only the organiser can change roles');
          if (userId === p.creatorId) return;
          if (!state.voters.some((v) => v.planId === p.id && v.userId === userId))
            throw new UserFacingError('They can get a role once they answer the plan.');
          p.roles = { ...p.roles, [userId]: role };
          commit();
        }),
      setSharing: (planId, sharing) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          if (!p) throw new UserFacingError('Only the organiser can change this');
          if (sharing.visibility) p.visibility = sharing.visibility;
          if (sharing.participantsCanEdit !== undefined)
            p.participantsCanEdit = sharing.participantsCanEdit;
          commit();
        }),
      pickChoice: (planId, choiceId) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId && x.creatorId === ME);
          const c = p?.choices?.find((x) => x.id === choiceId);
          if (!p || !c) throw new UserFacingError('Only the organiser can decide');
          if (p.status !== 'voting') throw new UserFacingError('This plan is already decided');
          const first = stopsOf(p.id)[0];
          const place = c.placeId ? placeById.get(c.placeId) : undefined;
          if (first) {
            first.location = place
              ? {
                  placeId: place.id,
                  name: place.name,
                  address: place.address,
                  lat: place.lat,
                  lng: place.lng,
                }
              : { placeId: null, name: c.label, address: null, lat: null, lng: null };
          }
          p.status = 'locked';
          commit();
        }),
      respond: (planId, value) =>
        run(() => {
          me();
          const p = state.plans.find((x) => x.id === planId);
          if (!p || p.status === 'cancelled') throw new UserFacingError('Plan not found');
          respondAs(p, { userId: ME, token: null }, value);
          commit();
        }),
      suggest: (planId, draft) =>
        run(() => {
          me();
          const p = state.plans.find((x) => x.id === planId);
          if (!p || p.status === 'cancelled') throw new UserFacingError('Plan not found');
          const sg = suggestAs(p, { userId: ME, token: null }, draft);
          commit();
          if (sg.status === 'open') simulateAgree(sg);
          return sg.status;
        }),
      voteSuggestion: (planId, suggestionId, agree) =>
        run(() => {
          me();
          const sg = state.suggestions.find((x) => x.id === suggestionId && x.planId === planId);
          if (!sg) throw new UserFacingError('Suggestion not found');
          const result = voteSuggestionAs(sg, { userId: ME, token: null }, agree);
          commit();
          return result;
        }),
      subscribe(_id, cb) {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      idForCode: (shareCode) =>
        run(() => state.plans.find((p) => p.shareCode === shareCode)?.id ?? null),
      nominate: (planId, userId) =>
        run((): NominationStatus => {
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !memberIds(p).includes(me()))
            throw new UserFacingError('Only people in this plan can suggest someone');
          if (p.status !== 'voting') throw new UserFacingError('This plan is closed');
          const mode = p.guestListMode ?? 'creator';
          if (mode !== 'vote' && p.creatorId !== ME)
            throw new UserFacingError('Only the organiser picks who joins this plan');
          if (!areFriends(ME, userId))
            throw new UserFacingError('You can only suggest your friends');
          if (memberIds(p).includes(userId)) return 'added';
          if (mode === 'creator') {
            p.inviteeIds.push(userId);
            commit();
            return 'added';
          }
          let n = state.nominations.find((x) => x.planId === p.id && x.nomineeId === userId);
          if (!n) {
            n = { planId: p.id, nomineeId: userId, byId: ME, status: 'open', votes: {} };
            state.nominations.push(n);
          } else if (n.status === 'rejected') {
            n.byId = ME;
            n.votes = {};
          }
          n.votes[ME] = true;
          const result = settle(p, n);
          commit();
          return result;
        }),
      voteNomination: (planId, userId, approve) =>
        run((): NominationStatus => {
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !memberIds(p).includes(me()))
            throw new UserFacingError('Only people in this plan can vote on who joins');
          const n = state.nominations.find(
            (x) => x.planId === planId && x.nomineeId === userId && x.status === 'open',
          );
          if (!n) throw new UserFacingError('That vote is already decided');
          if (p.status !== 'voting') throw new UserFacingError('This plan is closed');
          n.votes[ME] = approve;
          const result = settle(p, n);
          commit();
          return result;
        }),
    },

    listings: {
      // Browsing shows only the real snapshot, like the live app. SAMPLE listings (the sample
      // projects and your sample project) stay reachable by id, from your listings and org pages.
      list: () => run(() => listings.filter((l) => l.status !== 'archived' && !l.isSample)),
      get: (id) =>
        run(
          () =>
            listingById.get(id) ??
            // Your own submissions, like opportunities_select's created_by rule.
            state.submissions.find(
              (x) => x.listing.id === id && !!state.session && x.ownerId === ME,
            )?.listing ??
            null,
        ),
      myActivity: () =>
        run(() => {
          me();
          return new Map(state.activity.map((a) => [a.listingId, a]));
        }),
      setState: (listingId, next) =>
        run(() => {
          me();
          if (!listingById.has(listingId)) throw new UserFacingError('Listing not found');
          const rest = state.activity.filter((a) => a.listingId !== listingId);
          if (next === null) {
            state.activity = rest;
          } else {
            const prev = state.activity.find((a) => a.listingId === listingId);
            state.activity = [
              ...rest,
              {
                listingId,
                state: next,
                reminders: prev?.reminders ?? true,
                calendarAdded: prev?.calendarAdded ?? false,
                note: prev?.note ?? null,
                updatedAt: new Date().toISOString(),
              },
            ];
          }
          commit();
        }),
      updateTracker: (listingId, patch) =>
        run(() => {
          me();
          if (patch.note && patch.note.length > MAX_TRACKER_NOTE_LENGTH)
            throw new UserFacingError(`Notes can be up to ${MAX_TRACKER_NOTE_LENGTH} characters`);
          state.activity = state.activity.map((a) =>
            a.listingId !== listingId
              ? a
              : {
                  ...a,
                  ...(patch.reminders !== undefined && { reminders: patch.reminders }),
                  ...(patch.calendarAdded !== undefined && { calendarAdded: patch.calendarAdded }),
                  ...(patch.note !== undefined && { note: patch.note?.trim() || null }),
                  updatedAt: new Date().toISOString(),
                },
          );
          commit();
        }),
      openedRegistration: (listingId) =>
        run(() => {
          me();
          if (!listingById.has(listingId)) throw new UserFacingError('Listing not found');
          const prev = state.activity.find((a) => a.listingId === listingId);
          // Same rule as record_link_opened(): never a registration, never a step back.
          if (prev && ORDER.indexOf(prev.state) >= ORDER.indexOf('link_opened')) return prev.state;
          state.activity = [
            ...state.activity.filter((a) => a.listingId !== listingId),
            {
              listingId,
              state: 'link_opened',
              reminders: prev?.reminders ?? true,
              calendarAdded: prev?.calendarAdded ?? false,
              note: prev?.note ?? null,
              updatedAt: new Date().toISOString(),
            },
          ];
          commit();
          return 'link_opened';
        }),
      friendsInterested: (listingIds) =>
        run(() => {
          const out = new Map<string, FriendSummary[]>();
          if (!state.session) return out;
          const wanted = new Set(listingIds);
          // Same rules as friends_interested(): accepted friends who share, saved/interested only.
          for (const a of state.othersActivity) {
            if (!wanted.has(a.listingId) || !listingById.has(a.listingId)) continue;
            if (!['saved', 'interested', 'link_opened'].includes(a.state)) continue;
            if (!areFriends(ME, a.userId)) continue;
            const u = profileOf(a.userId);
            if (!u || effectiveListingVisibility(u) !== 'friends') continue;
            const list = out.get(a.listingId) ?? [];
            list.push({ id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl });
            out.set(a.listingId, list);
          }
          return out;
        }),
      submit: (input) =>
        run(() => {
          const uid = me();
          const v = listingSubmissionSchema.parse(input);
          const mine = state.submissions.filter((x) => x.ownerId === uid);
          if (mine.filter((x) => x.listing.status === 'pending').length >= MAX_PENDING_SUBMISSIONS)
            throw new UserFacingError(
              `You have ${MAX_PENDING_SUBMISSIONS} listings waiting for review; wait for those first`,
            );
          const dayAgo = Date.now() - 24 * 3_600_000;
          if (
            mine.filter((x) => Date.parse(x.createdAt) > dayAgo).length >= MAX_SUBMISSIONS_PER_DAY
          )
            throw new UserFacingError(
              `That is ${MAX_SUBMISSIONS_PER_DAY} listings today; try again tomorrow`,
            );
          const org = v.organisationId
            ? state.organisations.find(
                (o) => o.id === v.organisationId && o.members.some((m) => m.userId === uid),
              )
            : undefined;
          if (v.organisationId && !org)
            throw new UserFacingError('Only members of an organisation can list for it');
          const now = new Date().toISOString();
          const id = `sub-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          const listing: Listing = {
            id,
            slug: submissionSlug(v.title, id.slice(-6)),
            title: v.title,
            type: v.type,
            categoryKey: v.category as Listing['categoryKey'],
            category: CATEGORY_LABELS[v.category as Listing['categoryKey']] ?? v.category,
            description: v.description,
            status: v.audience === 'friends' ? 'published' : 'pending',
            friendsOnly: v.audience === 'friends',
            organiserName: v.organiserName,
            organiserVerified: !!org?.verified,
            sourceType: org ? 'organiser' : 'community',
            organisationId: org?.id ?? null,
            placeId: null,
            locationName: v.locationName,
            address: v.address,
            area: v.area,
            nearestMrt: null,
            lat: v.lat,
            lng: v.lng,
            isOnline: v.isOnline,
            startsAt: v.startsAt,
            endsAt: v.endsAt,
            registrationOpensAt: null,
            registrationDeadline: v.registrationDeadline,
            priceType: v.priceType,
            priceMin: v.priceMin,
            priceMax: null,
            registrationUrl: v.registrationUrl,
            informationUrl: null,
            eligibilityDescription: null,
            minimumAge: v.minimumAge,
            maximumAge: null,
            commitmentType: null,
            commitmentDescription: null,
            requiredSkills: [],
            tags: [],
            imageUrl: null,
            imageCredit: null,
            imageSourceUrl: null,
            sourceUrl: v.sourceUrl,
            isSample: false,
            verifiedAt: null,
            updatedAt: now,
            occurrences: [],
          };
          state.submissions = [
            { ownerId: uid, listing, createdAt: now, rejectionReason: null },
            ...state.submissions,
          ];
          commit();
          return { id };
        }),
      mySubmissions: () =>
        run(() => {
          const uid = me();
          return state.submissions
            .filter((x) => x.ownerId === uid)
            .map((x) => ({
              id: x.listing.id,
              title: x.listing.title,
              type: x.listing.type,
              status: x.listing.status,
              rejectionReason: x.rejectionReason,
              createdAt: x.createdAt,
            }));
        }),
      myPhoto: (id) =>
        run(() => {
          const x = state.submissions.find((s) => s.listing.id === id && s.ownerId === ME);
          return x ? (x.listing.imageUrl ? 'up' : 'none') : null;
        }),
      addPhoto: (id, photo) =>
        run(() => {
          const x = state.submissions.find((s) => s.listing.id === id && s.ownerId === me());
          if (!x) throw new UserFacingError('Only the person who posted it can add its photo');
          x.listing = {
            ...x.listing,
            imageUrl: photo.full,
            imageThumbUrl: photo.thumb,
            imageCredit: 'Added by you, on this device only',
            photoAdded: true,
          };
        }),
      removePhoto: (id) =>
        run(() => {
          const x = state.submissions.find((s) => s.listing.id === id && s.ownerId === me());
          if (x)
            x.listing = {
              ...x.listing,
              imageUrl: null,
              imageThumbUrl: null,
              imageCredit: null,
              photoAdded: false,
            };
        }),
      reportPhoto: () => run(() => undefined),
      withdraw: (id) =>
        run(() => {
          const uid = me();
          const x = state.submissions.find((s) => s.listing.id === id && s.ownerId === uid);
          if (!x || x.listing.status !== 'pending')
            throw new UserFacingError('Only listings still waiting for review can be withdrawn');
          state.submissions = state.submissions.filter((s) => s !== x);
          commit();
        }),
      report: (listingId, reason, note) =>
        run(() => {
          const uid = me();
          if (!LISTING_REPORT_REASONS.includes(reason)) throw new UserFacingError('Pick a reason');
          if (state.listingReports.some((r) => r.listingId === listingId && r.reporterId === uid))
            throw new UserFacingError('You already reported this listing; we will look at it');
          state.listingReports.push({
            listingId,
            reporterId: uid,
            reason,
            note: note?.trim() || null,
            createdAt: new Date().toISOString(),
          });
          commit();
        }),
    },

    organisations: {
      get: (id) =>
        run(() => {
          const o = allOrgs().find((x) => x.id === id || x.slug === id);
          if (!o) return null;
          if (o.status !== 'published' && !isMember(o)) return null;
          const { status: _s, members: _m, featuredRank: _f, ...pub } = o;
          return pub;
        }),
      unlockPosting: () =>
        run(() => {
          me();
          throw new UserFacingError(
            'Organisation passkeys work on the real Hangoutz only, not in the demo',
          );
        }),
      directory: () =>
        run(() => {
          const now = Date.now();
          return allOrgs()
            .filter((o) => o.status === 'published')
            .map(({ status: _s, members: _m, ...o }) => ({
              ...o,
              openCount: new Set(
                orgLinks()
                  .filter((l) => l.organisationId === o.id && publicLink(l))
                  .map((l) => listingById.get(l.listingId))
                  .filter(
                    (x): x is Listing =>
                      !!x && x.status === 'published' && !shouldArchive(expiryOf(x), now),
                  )
                  .map((x) => x.id),
              ).size,
            }))
            .sort(
              (a, b) =>
                (a.featuredRank ?? 999) - (b.featuredRank ?? 999) || a.name.localeCompare(b.name),
            );
        }),
      links: (organisationId) =>
        run(() =>
          orgLinks()
            .filter((l) => l.organisationId === organisationId && visibleLink(l))
            .map(({ listingId, relation, confirmed }) => ({ listingId, relation, confirmed })),
        ),
      forListing: (listingId) =>
        run(() => {
          const orgs = allOrgs();
          return orgLinks()
            .filter((l) => l.listingId === listingId && visibleLink(l))
            .map((l) => {
              const o = orgs.find((x) => x.id === l.organisationId)!;
              return {
                organisation: {
                  id: o.id,
                  slug: o.slug,
                  name: o.name,
                  kind: o.kind,
                  verified: o.verified,
                  isSample: o.isSample,
                },
                relation: l.relation,
                confirmed: l.confirmed,
              };
            })
            .sort(
              (a, b) =>
                ORGANISATION_RELATIONS.indexOf(a.relation) -
                ORGANISATION_RELATIONS.indexOf(b.relation),
            );
        }),
      mine: () =>
        run(() => {
          const uid = me();
          return state.organisations
            .filter((o) => o.members.some((m) => m.userId === uid))
            .map((o) => ({
              id: o.id,
              name: o.name,
              kind: o.kind,
              status: o.status,
              verified: o.verified,
              role: o.members.find((m) => m.userId === uid)!.role,
            }));
        }),
      request: (input) =>
        run(() => {
          const uid = me();
          const v = organisationRequestSchema.parse(input);
          const mine = state.organisations.filter(
            (o) => o.status === 'pending' && o.members.some((m) => m.userId === uid),
          );
          if (mine.length >= 3)
            throw new UserFacingError('You have 3 organisations waiting for review');
          if (
            state.organisations.some(
              (o) => o.name.toLowerCase() === v.name.toLowerCase() && o.status !== 'rejected',
            )
          )
            throw new UserFacingError('An organisation with that name is already registered');
          const id = `org-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          state.organisations.push({
            id,
            slug: submissionSlug(v.name, id.slice(-6)),
            name: v.name,
            kind: v.kind,
            description: v.description,
            websiteUrl: v.websiteUrl,
            area: v.area,
            planningArea: null,
            region: null,
            address: null,
            location: null,
            dataSource: null,
            logoUrl: null,
            verified: false,
            isSample: false,
            status: 'pending',
            members: [{ userId: uid, role: 'owner' }],
          });
          commit();
          return { id };
        }),
    },

    projects: {
      cards: () =>
        run(() => {
          const out = new Map<string, ProjectCardInfo>();
          for (const [id, p] of Object.entries(state.projects)) {
            const roles = p.roles
              .filter((r) => r.isOpen)
              .map((r) => ({ title: r.title, openings: r.slots }));
            out.set(id, {
              mission: p.mission,
              stage: p.stage,
              recruiting: p.accepting && p.stage !== 'finished' && roles.length > 0,
              roles,
            });
          }
          return out;
        }),
      get: (id) =>
        run((): ProjectInfo | null => {
          const listing =
            listingById.get(id) ??
            state.submissions.find((x) => x.listing.id === id && !!state.session)?.listing;
          const p = state.projects[id];
          if (!listing || listing.type !== 'project' || !p) return null;
          const uid = state.session ? ME : null;
          const canManage = !!uid && p.creatorId === uid;
          const accepted = state.applications.some(
            (a) => a.projectId === id && a.applicantId === uid && a.status === 'accepted',
          );
          return {
            mission: p.mission,
            stage: p.stage,
            accepting: p.accepting,
            howToApply: p.howToApply,
            roles: p.roles,
            updates: [...p.updates].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
            canManage,
            applyBlock: applyBlock(id),
            nextSteps: canManage || accepted ? p.nextSteps : null,
          };
        }),
      submit: (input) =>
        run(() => {
          const uid = me();
          const v = projectSubmissionSchema.parse(input);
          const mine = state.submissions.filter((x) => x.ownerId === uid);
          if (mine.filter((x) => x.listing.status === 'pending').length >= MAX_PENDING_SUBMISSIONS)
            throw new UserFacingError(
              `You have ${MAX_PENDING_SUBMISSIONS} listings waiting for review; wait for those first`,
            );
          const now = new Date().toISOString();
          const id = `sub-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          const listing: Listing = {
            id,
            slug: submissionSlug(v.title, id.slice(-6)),
            title: v.title,
            type: 'project',
            categoryKey: v.category as Listing['categoryKey'],
            category: CATEGORY_LABELS[v.category as Listing['categoryKey']] ?? v.category,
            description: v.description,
            status: 'pending',
            organiserName: v.organiserName,
            organiserVerified: false,
            sourceType: 'community',
            organisationId: null,
            placeId: null,
            locationName: v.locationName,
            address: v.address,
            area: v.area,
            nearestMrt: null,
            lat: v.lat,
            lng: v.lng,
            isOnline: v.isOnline,
            startsAt: v.startsAt,
            endsAt: v.endsAt,
            registrationOpensAt: null,
            registrationDeadline: null,
            priceType: 'free',
            priceMin: null,
            priceMax: null,
            registrationUrl: null,
            informationUrl: v.infoUrl,
            eligibilityDescription: null,
            minimumAge: v.minimumAge,
            maximumAge: null,
            commitmentType: v.commitmentType,
            commitmentDescription: v.commitmentDescription,
            requiredSkills: v.skills,
            tags: [],
            imageUrl: null,
            imageCredit: null,
            imageSourceUrl: null,
            sourceUrl: null,
            isSample: false,
            verifiedAt: null,
            updatedAt: now,
            occurrences: [],
          };
          state.submissions = [
            { ownerId: uid, listing, createdAt: now, rejectionReason: null },
            ...state.submissions,
          ];
          state.projects = {
            ...state.projects,
            [id]: {
              creatorId: uid,
              mission: v.mission,
              stage: v.stage,
              accepting: true,
              howToApply: v.howToApply,
              nextSteps: v.nextSteps,
              roles: v.roles.map((r, i) => ({
                id: `role-${id}-${i}`,
                title: r.title,
                description: r.description,
                skills: r.skills,
                commitment: r.commitment,
                slots: r.slots,
                isOpen: true,
              })),
              updates: [],
            },
          };
          commit();
          return { id };
        }),
      mine: () =>
        run(() => {
          const uid = me();
          const all = [
            ...listings.filter((l) => state.projects[l.id]?.creatorId === uid),
            ...state.submissions
              .filter((x) => x.ownerId === uid && x.listing.type === 'project')
              .map((x) => x.listing),
          ];
          return all.map((l) => ({
            id: l.id,
            title: l.title,
            status: l.status,
            pendingApplications: visibleApplicants(l.id).filter((a) => a.status === 'submitted')
              .length,
            createdAt: l.updatedAt,
          }));
        }),
      apply: (projectId, input) =>
        run(() => {
          const uid = me();
          const v = applicationSchema.parse(input);
          const why = applyBlock(projectId);
          if (why) throw new UserFacingError(APPLY_BLOCK_TEXT[why] ?? 'Not taking applications');
          const p = state.projects[projectId]!;
          if (v.roleId && !p.roles.some((r) => r.id === v.roleId && r.isOpen))
            throw new UserFacingError('That role is not open');
          if (
            state.applications.filter((a) => a.applicantId === uid && a.status === 'submitted')
              .length >= MAX_WAITING_APPLICATIONS
          )
            throw new UserFacingError(
              `You have ${MAX_WAITING_APPLICATIONS} applications waiting; wait for answers first`,
            );
          state.applications = [
            ...state.applications,
            {
              id: newId('app'),
              projectId,
              roleId: v.roleId,
              applicantId: uid,
              message: v.message,
              status: 'submitted',
              createdAt: new Date().toISOString(),
              decidedAt: null,
            },
          ];
          // The tracker records it, as apply_to_project does.
          const prev = state.activity.find((a) => a.listingId === projectId);
          if (!prev || ['saved', 'interested', 'link_opened'].includes(prev.state)) {
            state.activity = [
              ...state.activity.filter((a) => a.listingId !== projectId),
              {
                listingId: projectId,
                state: 'applied',
                reminders: prev?.reminders ?? true,
                calendarAdded: prev?.calendarAdded ?? false,
                note: prev?.note ?? null,
                updatedAt: new Date().toISOString(),
              },
            ];
          }
          commit();
        }),
      withdrawApplication: (applicationId) =>
        run(() => {
          const uid = me();
          const a = state.applications.find(
            (x) =>
              x.id === applicationId &&
              x.applicantId === uid &&
              (x.status === 'submitted' || x.status === 'accepted'),
          );
          if (!a) throw new UserFacingError('Application not found');
          a.status = 'withdrawn';
          a.decidedAt = null;
          commit();
        }),
      myApplications: () =>
        run(() => {
          const uid = me();
          return state.applications
            .filter((a) => a.applicantId === uid)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((a) => {
              const p = state.projects[a.projectId];
              return {
                id: a.id,
                projectId: a.projectId,
                projectTitle: listingById.get(a.projectId)?.title ?? 'Project',
                roleTitle: p?.roles.find((r) => r.id === a.roleId)?.title ?? null,
                message: a.message,
                status: a.status,
                nextSteps: a.status === 'accepted' ? (p?.nextSteps ?? null) : null,
                createdAt: a.createdAt,
                decidedAt: a.decidedAt,
              };
            });
        }),
      applicants: (projectId) =>
        run(() => {
          me();
          return visibleApplicants(projectId);
        }),
      decide: (applicationId, decision) =>
        run(() => {
          const uid = me();
          const a = state.applications.find((x) => x.id === applicationId);
          const p = a && state.projects[a.projectId];
          if (!a || !p || p.creatorId !== uid) throw new UserFacingError('Application not found');
          if (a.status === 'withdrawn') throw new UserFacingError('They withdrew this application');
          const role = p.roles.find((r) => r.id === a.roleId);
          if (decision === 'accepted' && a.status !== 'accepted' && role) {
            const taken = state.applications.filter(
              (x) => x.roleId === role.id && x.status === 'accepted',
            ).length;
            if (taken >= role.slots) throw new UserFacingError('That role is already full');
            if (taken + 1 >= role.slots) role.isOpen = false;
          }
          a.status = decision;
          a.decidedAt = new Date().toISOString();
          commit();
        }),
      setRoleOpen: (roleId, open) =>
        run(() => {
          const uid = me();
          const p = Object.values(state.projects).find(
            (x) => x.creatorId === uid && x.roles.some((r) => r.id === roleId),
          );
          if (!p) throw new UserFacingError('Only the project team can change roles');
          p.roles = p.roles.map((r) => (r.id === roleId ? { ...r, isOpen: open } : r));
          commit();
        }),
      updateDetails: (projectId, patch) =>
        run(() => {
          const uid = me();
          const p = state.projects[projectId];
          if (!p || p.creatorId !== uid)
            throw new UserFacingError('Only the project team can change this');
          if (patch.nextSteps !== undefined) {
            const t = patch.nextSteps.trim();
            if (t.length < 10 || t.length > 500)
              throw new UserFacingError('Next steps should be 10 to 500 characters');
            p.nextSteps = t;
          }
          if (patch.stage !== undefined) p.stage = patch.stage;
          if (patch.accepting !== undefined) p.accepting = patch.accepting;
          commit();
        }),
      postUpdate: (projectId, body) =>
        run(() => {
          const uid = me();
          const v = projectUpdateSchema.parse({ body });
          const p = state.projects[projectId];
          if (!p || p.creatorId !== uid)
            throw new UserFacingError('Only the project team can post updates');
          const dayAgo = Date.now() - 24 * 3_600_000;
          if (p.updates.filter((u) => Date.parse(u.createdAt) > dayAgo).length >= 10)
            throw new UserFacingError('That is 10 updates today; try again tomorrow');
          p.updates = [
            { id: newId('upd'), body: v.body, createdAt: new Date().toISOString() },
            ...p.updates,
          ];
          commit();
        }),
      deleteUpdate: (updateId) =>
        run(() => {
          const uid = me();
          const p = Object.values(state.projects).find(
            (x) => x.creatorId === uid && x.updates.some((u) => u.id === updateId),
          );
          if (!p) throw new UserFacingError('Only the project team can remove updates');
          p.updates = p.updates.filter((u) => u.id !== updateId);
          commit();
        }),
    },

    locations: {
      search: (query) => run(() => searchLandmarks(query)),
      // Demo: no address lookup, so the pin says which station it is near.
      at: (lat, lng) =>
        run(() => ({ name: pinName(lat, lng), address: '', lat, lng, postalCode: null })),
    },

    chats: {
      list: () =>
        run(() => {
          me();
          for (const g of state.groups) {
            if (!state.conversations.some((c) => c.groupId === g.id)) {
              state.conversations.push({
                id: `chat-${g.id}`,
                kind: 'group',
                groupId: g.id,
                memberIds: [],
              });
            }
          }
          return state.conversations
            .filter((c) => canAccessChat(c, ME))
            .map(conversationOf)
            .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
        }),
      openDm: (userId) =>
        run(() => {
          me();
          if (!areFriends(ME, userId)) throw new UserFacingError('You can only message friends');
          const existing = state.conversations.find(
            (c) => c.kind === 'dm' && c.memberIds.includes(userId) && c.memberIds.includes(ME),
          );
          if (existing) return existing.id;
          const c: DemoConversation = {
            id: newId('chat'),
            kind: 'dm',
            groupId: null,
            memberIds: [ME, userId],
          };
          state.conversations.push(c);
          commit();
          return c.id;
        }),
      openGroup: (groupId) =>
        run(() => {
          const g = state.groups.find((x) => x.id === groupId);
          if (!g || !(g.ownerId === me() || g.memberIds.includes(ME)))
            throw new UserFacingError('This group is not available');
          let c = state.conversations.find((x) => x.groupId === groupId);
          if (!c) {
            c = { id: `chat-${groupId}`, kind: 'group', groupId, memberIds: [] };
            state.conversations.push(c);
            commit();
          }
          return c.id;
        }),
      openPlan: (planId) =>
        run(() => {
          const p = state.plans.find((x) => x.id === planId);
          if (p?.groupId) {
            const g = state.conversations.find((x) => x.groupId === p.groupId);
            if (g && canAccessChat(g, me())) return g.id;
          }
          if (!inPlanChat(p, me()))
            throw new UserFacingError('The chat is for friends who said yes');
          const c = planChat(planId);
          commit();
          return c.id;
        }),
      messages: (id) =>
        run(() => {
          chatFor(id);
          return state.messages
            .filter((m) => m.conversationId === id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .map((m): Message => ({
              id: m.id,
              conversationId: m.conversationId,
              senderId: m.senderId,
              senderName: profileOf(m.senderId)?.displayName ?? 'Former member',
              senderAvatar: profileOf(m.senderId)?.avatarUrl ?? null,
              planId: m.planId ?? null,
              body: m.body,
              createdAt: m.createdAt,
              isMine: m.senderId === ME,
            }));
        }),
      send: (id, body) =>
        run(() => {
          const c = chatFor(id);
          const text = body.trim();
          if (!text || text.length > 1000)
            throw new UserFacingError('Messages are 1 to 1000 characters');
          const now = new Date().toISOString();
          state.messages.push(msg(newId('m'), id, ME, text, now));
          state.reads[id] = now;
          commit();
          // Demo only: the friend writes back, so the chat feels alive.
          const other = c.kind === 'dm' ? c.memberIds.find((m) => m !== ME) : null;
          if (other) {
            setTimeout(() => {
              const reply = DEMO_REPLIES[state.messages.length % DEMO_REPLIES.length]!;
              state.messages.push(msg(newId('m'), id, other, reply, new Date().toISOString()));
              commit();
            }, 2500);
          }
        }),
      plans: (id) =>
        run(() => {
          chatFor(id);
          const ids = new Set(
            state.messages.filter((m) => m.conversationId === id).map((m) => m.planId),
          );
          return state.plans.filter((p) => ids.has(p.id)).map(cardOf);
        }),
      sendPlan: (id, planId) =>
        run(() => {
          chatFor(id);
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !isParticipant(p, ME)) throw new UserFacingError('Plan not found');
          const now = new Date().toISOString();
          state.messages.push({ ...msg(newId('m'), id, ME, p.title, now), planId });
          state.reads[id] = now;
          commit();
        }),
      answerPlan: (id, planId, value) =>
        run(() => {
          chatFor(id);
          const p = state.plans.find((x) => x.id === planId);
          if (!p || !state.messages.some((m) => m.conversationId === id && m.planId === planId))
            throw new UserFacingError('Plan not found');
          if (p.creatorId === ME) throw new UserFacingError('It is your plan');
          if (value === null) {
            const v = state.voters.find((x) => x.planId === planId && x.userId === ME);
            state.voters = state.voters.filter((x) => x !== v);
            state.responses = state.responses.filter((r) => r.voterId !== v?.id);
            if (!p.groupId) p.inviteeIds = p.inviteeIds.filter((x) => x !== ME);
          } else {
            if (!cardOf(p).open) throw new UserFacingError('This one is over');
            respondAs(p, { userId: ME, token: null }, value);
            if (!p.groupId && !p.inviteeIds.includes(ME)) p.inviteeIds.push(ME);
          }
          commit();
        }),
      unsend: (messageId) =>
        run(() => {
          me();
          state.messages = state.messages.filter((m) => !(m.id === messageId && m.senderId === ME));
          commit();
        }),
      report: (messageId, reason) =>
        run(() => {
          const m = state.messages.find((x) => x.id === messageId);
          if (!m) throw new UserFacingError('That message is gone');
          chatFor(m.conversationId);
          if (m.senderId === ME) throw new UserFacingError('You cannot report your own message');
          state.messageReports.push({ messageId, reason, bodyCopy: m.body });
          commit();
        }),
      markRead: (id) =>
        run(() => {
          chatFor(id);
          state.reads[id] = new Date().toISOString();
        }),
      subscribe(_id, cb) {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },

    saved: (() => {
      // Same rules as collection_role() in migration 20261223000001.
      const roleOf = (c: DemoCollection): CollectionRole | null => {
        if (c.ownerId === ME) return 'owner';
        const m = c.members.find((x) => x.userId === ME);
        if (m) return m.permission;
        if (c.visibility === 'friends' && areFriends(ME, c.ownerId)) return 'view';
        return null;
      };
      const own = (id: string) => {
        const c = state.collections.find((x) => x.id === id);
        if (!c || roleOf(c) !== 'owner') throw new UserFacingError('Only the owner can do that');
        return c;
      };
      const friendHeartsNow = () => {
        const out = new Map<string, Person[]>();
        for (const h of state.hearts) {
          if (h.userId === ME || !areFriends(ME, h.userId)) continue;
          const u = profileOf(h.userId);
          if (!u || u.heartsVisibility === 'private') continue;
          out.set(h.placeId, [...(out.get(h.placeId) ?? []), asPerson(u)]);
        }
        return out;
      };
      const mine = () => new Set(state.hearts.filter((h) => h.userId === ME).map((h) => h.placeId));
      return {
        shared: () => run(() => sharedFromHearts(friendHeartsNow(), mine())),
        friendCounts: () => run(() => countsFromHearts(friendHeartsNow(), mine())),
        ofFriend: (userId: string) =>
          run(() => {
            const u = profileOf(userId);
            if (!u || !areFriends(ME, userId) || u.heartsVisibility === 'private') return [];
            return state.hearts.filter((h) => h.userId === userId).map((h) => h.placeId);
          }),
        audience: () => run(() => [...state.heartsAudience]),
        setAudience: (ids: string[]) =>
          run(() => {
            me();
            state.heartsAudience = ids.filter((id) => areFriends(ME, id));
            commit();
          }),
        collections: () =>
          run(() =>
            state.collections
              .flatMap((c): Collection[] => {
                const role = roleOf(c);
                if (!role) return [];
                const owner = profileOf(c.ownerId);
                return [
                  {
                    id: c.id,
                    ownerId: c.ownerId,
                    owner: c.ownerId === ME || !owner ? null : asPerson(owner),
                    name: c.name,
                    description: c.description,
                    visibility: c.visibility,
                    coverPlaceId: c.coverPlaceId,
                    placeIds: [...c.places]
                      .sort((a, b) => b.at.localeCompare(a.at))
                      .map((p) => p.placeId),
                    members: c.members.flatMap((m) => {
                      const u = profileOf(m.userId);
                      return u ? [{ person: asPerson(u), permission: m.permission }] : [];
                    }),
                    role,
                    updatedAt: c.updatedAt,
                  },
                ];
              })
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          ),
        createCollection: (input: CollectionInput, placeIds: string[] = []) =>
          run(() => {
            me();
            if (state.collections.filter((c) => c.ownerId === ME).length >= 50)
              throw new UserFacingError('You can have up to 50 collections');
            const at = new Date().toISOString();
            const id = `col-${Math.random().toString(36).slice(2, 10)}`;
            state.collections.push({
              id,
              ownerId: ME,
              name: cleanCollectionName(input.name),
              description: cleanCollectionDescription(input.description),
              visibility: input.visibility,
              coverPlaceId: placeIds[0] ?? null,
              places: placeIds.map((placeId) => ({ placeId, addedBy: ME, at })),
              members: [],
              updatedAt: at,
            });
            commit();
            return id;
          }),
        updateCollection: (
          id: string,
          patch: Partial<CollectionInput> & { coverPlaceId?: string | null },
        ) =>
          run(() => {
            const c = own(id);
            if (patch.name !== undefined) c.name = cleanCollectionName(patch.name);
            if (patch.description !== undefined)
              c.description = cleanCollectionDescription(patch.description);
            if (patch.visibility !== undefined) c.visibility = patch.visibility;
            if (patch.coverPlaceId !== undefined) c.coverPlaceId = patch.coverPlaceId;
            c.updatedAt = new Date().toISOString();
            commit();
          }),
        deleteCollection: (id: string) =>
          run(() => {
            own(id);
            state.collections = state.collections.filter((c) => c.id !== id);
            commit();
          }),
        setCollectionPlace: (id: string, placeId: string, on: boolean) =>
          run(() => {
            const c = state.collections.find((x) => x.id === id);
            const role = c ? roleOf(c) : null;
            if (!c || (role !== 'owner' && role !== 'edit'))
              throw new UserFacingError('You can only change collections you can edit');
            c.places = c.places.filter((p) => p.placeId !== placeId);
            if (on) {
              if (c.places.length >= 300)
                throw new UserFacingError('A collection holds up to 300 places');
              c.places.push({ placeId, addedBy: ME, at: new Date().toISOString() });
            }
            c.updatedAt = new Date().toISOString();
            commit();
          }),
        setCollectionMembers: (
          id: string,
          members: { userId: string; permission: CollectionPermission }[],
        ) =>
          run(() => {
            const c = own(id);
            if (members.some((m) => !areFriends(ME, m.userId)))
              throw new UserFacingError('You can only share a collection with friends');
            c.members = members.slice(0, 30);
            commit();
          }),
        leaveCollection: (id: string) =>
          run(() => {
            const c = state.collections.find((x) => x.id === id);
            if (c) c.members = c.members.filter((m) => m.userId !== ME);
            commit();
          }),
      };
    })(),

    notes: {
      mine: () => run(() => state.notes.find((n) => n.userId === me()) ?? null),
      friends: () =>
        run(() => {
          const uid = me();
          const now = Date.now();
          return state.notes
            .filter(
              (n) => n.userId !== uid && areFriends(uid, n.userId) && Date.parse(n.expiresAt) > now,
            )
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }),
      post: (input) =>
        run(() => {
          const uid = me();
          const body = noteBodySchema.parse(input.body);
          const now = Date.now();
          state.notes = [
            ...state.notes.filter((n) => n.userId !== uid),
            {
              userId: uid,
              kind: input.kind,
              body,
              placeId: input.placeId ?? null,
              createdAt: new Date(now).toISOString(),
              expiresAt: new Date(now + noteHours(input.kind) * 3_600_000).toISOString(),
            },
          ];
          commit();
        }),
      clear: () =>
        run(() => {
          const uid = me();
          state.notes = state.notes.filter((n) => n.userId !== uid);
          commit();
        }),
    },

    // Demo: the planner runs here, with the real mall directory and places snapshot plus the
    // synthetic FIXTURE restaurants (labelled as test data on the plan).
    aiPlanner: {
      async generate(input) {
        const [places, open, hidden] = await Promise.all([
          backend.places.list(),
          loadOpenPlaces(),
          hiddenNow(),
        ]);
        return generateOnDevice(
          deviceDeps({
            places,
            open,
            hidden,
            search: (q) => backend.locations.search(q),
            demo: true,
          }),
          input,
          true,
        );
      },
      async options(input) {
        const [places, open, hidden] = await Promise.all([
          backend.places.list(),
          loadOpenPlaces(),
          hiddenNow(),
        ]);
        return optionsOnDevice(
          deviceDeps({
            places,
            open,
            hidden,
            search: (q) => backend.locations.search(q),
            demo: true,
          }),
          input,
        );
      },
      vibes: async (lines) => lines.map(() => null),
      edit: (draft, edit) =>
        editOnDevice(draft, edit, async () =>
          deviceDeps({
            places: await backend.places.list(),
            open: await loadOpenPlaces(),
            hidden: await hiddenNow(),
            search: (q) => backend.locations.search(q),
            demo: true,
          }),
        ),
      saveSources: (planId, items) =>
        run(() => {
          stopsOf(planId).forEach((st, i) => {
            const it = items[i];
            if (!it) return;
            st.extra = {
              costPerPerson: null,
              costUnverified: false,
              alternatives: [],
              origin: 'ranker',
              ...st.extra,
              durationMinutes: it.minutes,
              listingId: it.listingId,
            };
            st.topPrice = (it.provenance.range as { max: number } | undefined)?.max;
          });
          commit();
          return true;
        }),
      // The demo never calls the live server, so it has no routes: pins only.
      routes: () => Promise.resolve([]),
      fan: () => Promise.resolve([]),
      ways: () => Promise.resolve([]),
      films: () => Promise.resolve(null),
      pageFacts: () => Promise.resolve(null),
      feedback: () => Promise.resolve(),
      meetingArea: () => Promise.resolve(demoMeetingArea),
      setMeetingArea: (area) => {
        demoMeetingArea = area;
        return Promise.resolve();
      },
    },

    // Demo mode records nothing: it is one device with sample people.
    planner: {
      generate: (input) => localPlan(backend, input, true),
    },
    explore: {
      async feed(f, page) {
        return clientExploreFeed(backend, f, page, true);
      },
      facts: () =>
        run(
          () =>
            new Map(
              demoContent.facts.map((f) => [
                f.place_id ? `place:${f.place_id}` : `event:${f.opportunity_id}`,
                {
                  common: f.common,
                  openedOn: f.opened_on,
                  why: f.why,
                  whySource: f.source_url,
                  hiddenGem: f.hidden_gem,
                  checkedOn: f.checked_on,
                },
              ]),
            ),
        ),
      async trending() {
        // The same rule as trending_ids(): hearted by at least three different people.
        return run(() => {
          const people = new Map<string, Set<string>>();
          for (const h of state.hearts) {
            const set = people.get(h.placeId) ?? new Set<string>();
            set.add(h.userId);
            people.set(h.placeId, set);
          }
          return [...people]
            .filter(([, who]) => who.size >= 3)
            .sort((a, b) => b[1].size - a[1].size)
            .slice(0, 12)
            .map(([id]) => ({ kind: 'place' as const, id }));
        });
      },
      async communityEvents() {
        // Demo mode has no real OnePA data; the three fake rows show only with the dev flag.
        if (!FEATURES.sampleCommunityEvents) return [];
        const day = 86_400_000;
        return [5, 8, 12].map((d, i) => ({
          id: `sample-ce-${i}`,
          title: [
            'SAMPLE · Board games night',
            'SAMPLE · Morning qigong',
            'SAMPLE · Garden open day',
          ][i]!,
          startsAt: new Date(Date.now() + d * day).toISOString(),
          venue: 'SAMPLE · Your CC',
          url: 'https://www.onepa.gov.sg/events',
          isSample: true,
        }));
      },
    },

    contact: {
      send: () =>
        run(() => {
          throw new UserFacingError(
            'This is the demo, so nothing is sent. Write to us in the live app.',
          );
        }),
      waiting: () => run(() => []),
      done: () => run(() => undefined),
    },

    metrics: {
      noteActive: () => Promise.resolve(),
      countVisit: () => Promise.resolve(),
      countListing: () => Promise.resolve(),
    },

    privacy: {
      exportMyData: () =>
        run(() => {
          const account = profileOf(me());
          return {
            exported_at: new Date().toISOString(),
            note: 'Demo mode: sample data only.',
            account,
            hearts: state.hearts
              .filter((h) => h.userId === ME)
              .map((h) => placeById.get(h.placeId)?.name),
            visits: state.visits.filter((v) => v.userId === ME),
            friends: state.friendships
              .filter((f) => f.a === ME || f.b === ME)
              .map((f) => ({
                with: profileOf(f.a === ME ? f.b : f.a)?.username,
                status: f.status,
              })),
            groups: state.groups
              .filter((g) => g.ownerId === ME || g.memberIds.includes(ME))
              .map((g) => g.name),
            plans_created: state.plans.filter((p) => p.creatorId === ME).map((p) => p.title),
            interests: account?.interests ?? [],
            birth_year: state.birthYears[ME] ?? null,
            private_details: state.basics ?? null,
            not_for_me: (state.hidden ?? []).map(({ type, name, at }) => ({ type, name, on: at })),
            opportunity_activity: state.activity.map((a) => ({
              listing: listingById.get(a.listingId)?.title,
              state: a.state,
              reminders: a.reminders,
              calendar_added: a.calendarAdded,
              note: a.note,
              updated_at: a.updatedAt,
            })),
            plan_answers: state.responses
              .filter((r) => state.voters.find((v) => v.id === r.voterId)?.userId === ME)
              .map((r) => ({
                plan: state.plans.find((p) => p.id === r.planId)?.title,
                answer: r.value,
              })),
            messages_sent: state.messages
              .filter((m) => m.senderId === ME)
              .map((m) => ({ at: m.createdAt, text: m.body })),
          };
        }),
    },

    public: {
      getPlan: (shareCode, guestToken) =>
        run((): PublicPlan | null => {
          const p = state.plans.find((x) => x.shareCode === shareCode && x.status !== 'cancelled');
          if (!p) return null;
          const mine = guestToken
            ? state.voters.find((v) => v.planId === p.id && v.guestToken === guestToken)
            : undefined;
          return { ...timelineOf(p, mine), myName: mine?.displayName ?? null };
        }),
      act: ({ shareCode, guestToken, displayName, action }) =>
        run((): string => {
          const p = openPlan(shareCode);
          const who: Who = state.session
            ? { userId: ME, token: null }
            : { userId: null, token: guestToken };
          if (!who.userId && !who.token) throw new UserFacingError('Missing guest token');
          let result = 'ok';
          if (action.type === 'respond') respondAs(p, who, action.value, displayName);
          else if (action.type === 'suggest') result = suggestAs(p, who, action.suggestion).status;
          else {
            const sg = state.suggestions.find(
              (x) => x.id === action.suggestionId && x.planId === p.id,
            );
            if (!sg) throw new UserFacingError('Suggestion not found');
            result = voteSuggestionAs(sg, who, action.agree);
          }
          commit();
          return result;
        }),
      claimGuest: (guestToken) =>
        run(() => {
          me();
          let plans = 0;
          for (const v of state.voters.filter((x) => x.guestToken === guestToken)) {
            v.userId = ME;
            v.guestToken = null;
            plans++;
          }
          const mine = state.guestHearts.filter((h) => h.token === guestToken);
          for (const h of mine) {
            if (!state.hearts.some((x) => x.userId === ME && x.placeId === h.placeId)) {
              state.hearts.push({ userId: ME, placeId: h.placeId });
            }
          }
          state.guestHearts = state.guestHearts.filter((h) => h.token !== guestToken);
          commit();
          return { plans, hearts: mine.length };
        }),
    },
  };
  return backend;
}
