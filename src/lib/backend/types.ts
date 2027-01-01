/**
 * The app's data contract. Screens and hooks only ever talk to `Backend`; two
 * implementations satisfy it:
 *   supabase.ts - the real thing (Postgres + RLS, edge functions, realtime)
 *   demo.ts     - in-memory sample data, used when no Supabase keys are configured, so the
 *                 whole app can be explored (and tested) for free with zero setup.
 */
import type {
  aiPlanner,
  AgeBand,
  Interest,
  CategoryKey,
  CommitmentType,
  ListingReportReason,
  ListingStatus,
  OrganisationKind,
  OrganisationRelation,
  OrganisationRequest,
  ListingSubmission,
  NoteKind,
  ApplicationInput,
  ApplicationStatus,
  ProjectStage,
  ProjectSubmission,
  OpportunitySummary,
  OpportunityType,
  ParticipationState,
  ResponseValue,
  PlanKind,
  FriendSummary,
  OpeningHours,
  PlaceCategory,
  PlaceSummary,
  PriceBand,
  Weather,
  DiscoveryFacts,
  ExploreFilters,
  ExploreSection,
  GeneratedPlan,
  PlannerInput,
  PeopleQuestion,
  PeopleSay,
  RadarDraft,
  RadarOverview,
  RadarRecheck,
  RadarSource,
  SharedPlan,
  PublicPlanStatus,
  PublicPreview,
  PublicReportReason,
} from '@kaki/shared';

export type Session = { userId: string; email: string | null };

/** Who sees your saved places: all friends, only friends you pick (saved.setAudience), or no one. */
export type HeartsVisibility = 'friends' | 'selected' | 'private';

/** Who sees the listings you saved or are interested in (ADR-033). */
export type ListingVisibility = 'friends' | 'private';

/** Null means the default: friends for adults, only you for 13-17s and unknown ages. */
export function effectiveListingVisibility(
  p: Pick<Profile, 'listingVisibility' | 'ageBand'>,
): ListingVisibility {
  return p.listingVisibility ?? (p.ageBand === 'adult' ? 'friends' : 'private');
}

export type Profile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  heartsVisibility: HeartsVisibility;
  /** Your choice, or null for the default by age (see effectiveListingVisibility). */
  listingVisibility: ListingVisibility | null;
  /** Free-time interest keys (see INTERESTS in @kaki/shared). */
  interests: string[];
  /** Interests people typed themselves: 2 to 30 characters each, 50 in all with the others. */
  customInterests: string[];
  /** From a birth year only ever stored privately. Null until given. */
  ageBand: AgeBand | null;
};

/** Never shown to anyone else, never used to rank or limit suggestions. */
export type Gender = 'woman' | 'man' | 'another' | 'prefer_not_to_say';
/** Owner-only (profile_private): each one can be changed or deleted at any time. */
export type MyBasics = {
  birthYear: number | null;
  gender: Gender | null;
  /** A town from TOWNS, never an address. Separate from the opt-in for meeting halfway. */
  homeArea: string | null;
};
export type MyBasicsStored = MyBasics & {
  /** For someone who gave a teenager's birth year: the year under-18 protection ends. */
  under18Until: number | null;
};

/** Something its owner never wants suggested again. Nobody else can read it. */
export type HiddenTarget = { type: 'place' | 'event' | 'kind'; id: string };
export type HiddenThing = HiddenTarget & { name: string; at: string };

export type Place = PlaceSummary & {
  slug: string;
  description: string;
  address: string;
  lat: number;
  lng: number;
  indoor: boolean;
  openingHours: OpeningHours | null;
  /** Where those came from, when not from our own record, and the month they were checked. */
  hoursFrom?: { source: 'osm' | 'own_site'; on: string } | null;
  photoCredit: string | null;
  /** The photo's source page (author and licence), linked from the credit. */
  photoSourceUrl: string | null;
  /** A 640px copy for cards (thumbs/<photo_path>); null when none was made. */
  photoThumbUrl: string | null;
  /** The photo shows the kind of place, not this exact place (labelled in the UI). */
  photoRepresentative: boolean;
  /** Structured kind (PLACE_KINDS key); what clusters and mutual interests match on. */
  kind: string | null;
  /** Official website, when known. */
  website: string | null;
  /** Set by an admin, or inferred from the kind where reliable; null when unknown (ADR-054). */
  weather?: Weather | null;
  createdAt: string;
  /** The NICHES key it proves it is in (climbing, record shops…); null for everything else. */
  niche?: string | null;
  /** From Overture Maps, not checked by a person: credited on its page. */
  openData?: boolean;
  /** The open data itself is not sure it is still there. */
  unsure?: boolean;
  /** Beyond doubt: open, and where we say it is. */
  sure?: boolean;
  /** Nothing official could settle where exactly it is. */
  pinDoubted?: boolean;
  /** It has closed, or may have, and how we know. */
  closed?: {
    sure: boolean;
    why: 'own_list' | 'own_site' | 'building' | 'reports' | 'checked';
  } | null;
  /** The day its building shuts for good. */
  closesOn?: string | null;
  /** The open data's own type labels. */
  openKinds?: readonly string[];
};

/** One photo of a place, in display order; the first is the primary. */
export type PlacePhoto = {
  id: string;
  url: string;
  thumbUrl: string | null;
  credit: string | null;
  sourceUrl: string | null;
  representative: boolean;
  /** Someone on Hangoutz added it, so it can be reported. `credit` says their username. */
  reportable?: boolean;
};
/** Totals about the whole app, for its private statistics page. Never anything about one person. */
/** Browsers, not people: see visits.ts. */
export type VisitCount = {
  ever: number;
  new_7: number;
  today: number;
  days: { day: string; n: number }[];
};
export type AppStats = {
  /** Counted from `since` on. */
  visits: { since: string | null; open: VisitCount; guest: VisitCount; guest_plan: VisitCount };
  at: string;
  accounts: number;
  signed_in_ever: number;
  active_today: number;
  active_7: number;
  active_30: number;
  returning_7: number;
  days: { day: string; signups: number; active: number; plans: number }[];
  friendships: number;
  people_with_a_friend: number;
  groups: number;
  plans: number;
  plans_7: number;
  ai_plans: number;
  ai_plans_7: number;
  people_who_planned: number;
  yes_answers: number;
  messages_7: number;
  hearts: number;
  places: number;
  places_with_photo: number;
  open_places: number;
  events: number;
  community_photos: number;
  waiting: { photos: number; listings: number };
  google: { month: string; what: string; used: number }[];
};
export type PhotoReportReason = 'sexual' | 'violent' | 'person' | 'wrong' | 'other';
/** A photo an admin should look at. */
export type ContactAbout = 'privacy' | 'harm' | 'copyright' | 'other';
export type ContactMessage = {
  id: string;
  about: ContactAbout;
  body: string;
  replyTo: string;
  link: string | null;
  createdAt: string;
};
export type PhotoToCheck = {
  id: string;
  /** Of a place, or the picture of an event. */
  of: 'place' | 'event';
  placeName: string;
  path: string;
  url: string;
  hidden: boolean;
  reasons: PhotoReportReason[];
};

/**
 * A listing of any kind (event, volunteering, project, programme, place ...). `category` is the
 * display label; `categoryKey` the stable key. `organiserVerified` is true only when the
 * listing's organisation was actually verified (spec 14.15).
 */
export type Submission = {
  id: string;
  title: string;
  type: OpportunityType;
  status: ListingStatus;
  /** Why a moderator turned it down, shown only to the submitter. */
  rejectionReason: string | null;
  createdAt: string;
};

/** A published organisation's public page (spec 2.5). */
export type Organisation = {
  id: string;
  slug: string;
  name: string;
  kind: OrganisationKind;
  description: string | null;
  websiteUrl: string | null;
  area: string | null;
  /** URA planning area; always set for a Community Club (ADR-039). */
  planningArea: string | null;
  region: string | null;
  /** Only ever a logo the organisation gave permission for; otherwise null and the app shows initials. */
  logoUrl: string | null;
  /** An admin confirmed the people running it really run it (spec 14.15). */
  verified: boolean;
  /** A SAMPLE profile (demo and dev seed only), never the real organisation. */
  isSample: boolean;
  /** Public street address and map location (Community Clubs from open data; ADR-040). */
  address: string | null;
  location: { lat: number; lng: number } | null;
  /** Where the record came from when not registered in the app: People's Association open data. */
  dataSource: 'pa_open_data' | null;
};

/** An organisation in Explore's directory, with how many of its listings are open now. */
export type OrganisationSummary = Organisation & {
  /** Counted from real rows: published, not over, linked by a confirmed (or sample) link. */
  openCount: number;
  featuredRank: number | null;
};

/** How an organisation is involved in one listing (ADR-039). */
export type OrganisationLink = {
  listingId: string;
  relation: OrganisationRelation;
  /** Unconfirmed links reach only the people who manage them, or are SAMPLE links. */
  confirmed: boolean;
};

/** An organisation as a listing page names it. */
export type ListingOrganisation = {
  organisation: Pick<Organisation, 'id' | 'slug' | 'name' | 'kind' | 'verified' | 'isSample'>;
  relation: OrganisationRelation;
  confirmed: boolean;
};

/** An organisation the signed-in person belongs to, in any state. */
export type MyOrganisation = {
  id: string;
  name: string;
  kind: OrganisationKind;
  status: 'pending' | 'published' | 'rejected';
  verified: boolean;
  role: 'owner' | 'editor';
};

/** One open role on a project (spec 2.3). */
export type ProjectRole = {
  id: string;
  title: string;
  description: string | null;
  skills: string[];
  commitment: string | null;
  slots: number;
  isOpen: boolean;
};

export type ProjectUpdate = { id: string; body: string; createdAt: string };

/** Why the signed-in person cannot apply in the app; null means they can (APPLY_BLOCK_TEXT). */
export type ApplyBlock =
  | 'sign_in'
  | 'own_project'
  | 'not_open'
  | 'already_applied'
  | 'too_young'
  | 'too_old'
  | 'age_band'
  | 'external';

/** What a project page shows on top of its listing. */
export type ProjectInfo = {
  mission: string | null;
  stage: ProjectStage;
  accepting: boolean;
  howToApply: string | null;
  roles: ProjectRole[];
  updates: ProjectUpdate[];
  /** The viewer runs this project (creator, organisation member or admin). */
  canManage: boolean;
  applyBlock: ApplyBlock | null;
  /** Private: only for the team and accepted applicants. */
  nextSteps: string | null;
};

/** What a project card adds to its listing: mission and open roles (spec 2.3). */
export type ProjectCardInfo = {
  mission: string | null;
  stage: ProjectStage;
  recruiting: boolean;
  roles: { title: string; openings: number | null }[];
};

/** A project the signed-in person runs. */
export type MyProject = {
  id: string;
  title: string;
  status: ListingStatus;
  pendingApplications: number;
  createdAt: string;
};

/** Your own application to someone's project. */
export type MyApplication = {
  id: string;
  projectId: string;
  projectTitle: string;
  roleTitle: string | null;
  message: string;
  status: ApplicationStatus;
  /** Shown once accepted: how to reach the team. */
  nextSteps: string | null;
  createdAt: string;
  decidedAt: string | null;
};

/** For the team: one applicant. Only these fields, nothing else about them (ADR-036). */
export type Applicant = {
  id: string;
  roleId: string | null;
  roleTitle: string | null;
  message: string;
  status: Exclude<ApplicationStatus, 'withdrawn'>;
  createdAt: string;
  displayName: string;
  username: string;
  isUnder18: boolean;
};

export type Listing = OpportunitySummary & {
  slug: string;
  /** When it was added; null in older demo snapshots. */
  createdAt?: string | null;
  /** Null when unknown (ADR-054). */
  weather?: Weather | null;
  /** Seen only by its author and their friends (live without review). */
  friendsOnly?: boolean;
  categoryKey: CategoryKey;
  description: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  isOnline: boolean;
  /** The organiser's own form or site. Opening it never marks anyone as registered. */
  registrationUrl: string | null;
  informationUrl: string | null;
  commitmentType: CommitmentType | null;
  requiredSkills: string[];
  /** Interest keys, used for "For you". */
  tags: string[];
  sourceUrl: string | null;
  /** Fictional demo content. Always titled "SAMPLE · ...". */
  isSample: boolean;
  organisationId: string | null;
  placeId: string | null;
  occurrences: ListingOccurrence[];
  updatedAt: string;
};

export type ListingOccurrence = {
  startsAt: string;
  endsAt: string | null;
  note: string | null;
  cancelled: boolean;
};

/** A person's own tracker entry for a listing (spec 9.2). Private to them. */
export type ListingActivity = {
  listingId: string;
  state: ParticipationState;
  reminders: boolean;
  calendarAdded: boolean;
  note: string | null;
  updatedAt: string;
};

/** States a person sets themselves. `link_opened` is only recorded by openedRegistration(). */
export type ChosenState = Exclude<ParticipationState, 'link_opened'>;

export const MAX_TRACKER_NOTE_LENGTH = 500;

export type Person = FriendSummary & { username: string };

export type Relation = 'none' | 'requested' | 'incoming' | 'friends';
export type SearchResult = Person & { relation: Relation };

/** A short note shown to friends for 24 hours (migration 20261222000006). */
export type StatusNote = {
  userId: string;
  kind: NoteKind;
  body: string;
  placeId: string | null;
  createdAt: string;
  expiresAt: string;
};

/** A place saved by friends who share with you (and maybe by you), from saved.shared(). */
export type SharedPlace = {
  placeId: string;
  /** Friends who saved it, earliest first. Ids only: names come from your friends list. */
  saverIds: string[];
  friendCount: number;
  mine: boolean;
};

/** For each friend who shares their saved places with you. */
export type FriendSavedCount = { userId: string; saved: number; inCommon: number };

export type CollectionVisibility = 'private' | 'friends' | 'selected';
export type CollectionPermission = 'view' | 'edit';
export type CollectionRole = 'owner' | CollectionPermission;

/** A named list of places (migration 20261223000001). */
export type Collection = {
  id: string;
  ownerId: string;
  /** Null when it is yours. */
  owner: Person | null;
  name: string;
  description: string | null;
  visibility: CollectionVisibility;
  coverPlaceId: string | null;
  /** Newest first. */
  placeIds: string[];
  members: { person: Person; permission: CollectionPermission }[];
  role: CollectionRole;
  updatedAt: string;
};

export type CollectionInput = {
  name: string;
  description?: string | null;
  visibility: CollectionVisibility;
};

export type FriendsOverview = {
  friends: Person[];
  incoming: Person[];
  outgoing: Person[];
};

/** A listing someone shared with a group's list. */
export type GroupListing = {
  listingId: string;
  addedBy: FriendSummary | null;
  addedByMe: boolean;
  note: string | null;
  createdAt: string;
};

export const MAX_GROUP_LISTING_NOTE = 200;

export type Group = {
  id: string;
  name: string;
  ownerId: string;
  isOwner: boolean;
  members: Person[];
};

export type PlanStatus = 'voting' | 'locked' | 'cancelled';

export type PlanListItem = {
  id: string;
  title: string;
  shareCode: string;
  startsAt: string | null;
  voteDeadline: string | null;
  status: PlanStatus;
  isCreator: boolean;
  createdAt: string;
  stopCount: number;
  firstStopName: string | null;
  /** The first stop that is a catalogue place (its photo is the plan's cover). */
  coverPlaceId: string | null;
  /** Who made the plan, when it is not you ("Hosted by"). */
  host: Person | null;
  yesCount: number;
  myResponse: ResponseValue | null;
  /** When each "yes" came in (ISO, oldest first): drives the step chart. */
  yesTimes: string[];
  kind: PlanKind;
  /** Set when the organiser archived it (it leaves the main lists; nothing is deleted). */
  archivedAt: string | null;
  /** Answers other than Going. */
  interestedCount: number;
  maybeCount: number;
  noCount: number;
  /** How many people are in it (invited, group, or joined by link), you included. */
  peopleCount: number;
};

export type GuestListMode = 'creator' | 'vote';
export type NominationStatus = 'open' | 'added' | 'rejected';

/** A friend someone suggested for a plan. In 'vote' mode a majority of the people in it decides. */
export type Nomination = {
  nominee: Person;
  nominatedByName: string;
  status: NominationStatus;
  yes: number;
  no: number;
  /** Yes votes needed: more than half of the people in the plan, not counting the nominee. */
  needed: number;
  myVote: boolean | null;
};

/** A place someone adds: their name for it, an address and pin from OneMap (never Google). */
export type NewPlace = {
  name: string;
  category: PlaceCategory;
  priceBand: PriceBand;
  address: string;
  postalCode: string | null;
  lat: number;
  lng: number;
  area: string;
  region: 'central' | 'east' | 'north' | 'north-east' | 'west';
};

/** "Found something new?": what a person tells us about. A person on our side checks it first. */
export type NewFind = {
  name: string;
  why: string;
  link: string | null;
  location: string | null;
  address: string | null;
  postalCode: string | null;
  lat: number | null;
  lng: number | null;
  area: string | null;
  region: NewPlace['region'] | null;
  /** Show "Found by" with their name once it is live. */
  credit: boolean;
};
export type MyFind = {
  id: string;
  name: string;
  why: string;
  status: 'waiting' | 'approved' | 'skipped' | 'expired';
  sentOn: string;
  placeId: string | null;
  listingId: string | null;
};

/** Where a stop is: a catalogue place (placeId) or any Singapore location. */
export type StopLocation = {
  placeId: string | null;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
};

/** Catalogue details for a stop at a catalogue place (null for other locations). */
export type StopPlaceMeta = {
  category: PlaceCategory;
  nearestMrtCode: string | null;
  nearestMrtName: string | null;
  walkMinutes: number | null;
  photoUrl: string | null;
};

export type PlanStop = {
  id: string;
  position: number;
  startsAt: string | null;
  location: StopLocation;
  note: string | null;
  meta: StopPlaceMeta | null;
};

/** A new stop, or the fields of a stop that a suggestion changes. */
export type StopDraft = { startsAt: string | null; location: StopLocation; note: string | null };
export type StopChange = Partial<StopDraft>;

export type SuggestionKind = 'edit' | 'add' | 'remove';
export type SuggestionStatus = 'open' | 'applied' | 'rejected' | 'closed';

export type SuggestionDraft =
  | { kind: 'edit'; stopId: string; proposed: StopChange; note?: string | null }
  | { kind: 'add'; proposed: StopDraft & { position?: number }; note?: string | null }
  | { kind: 'remove'; stopId: string; note?: string | null };

export type PlanSuggestion = {
  id: string;
  kind: SuggestionKind;
  stopId: string | null;
  proposed: (StopChange & { position?: number }) | null;
  note: string | null;
  status: SuggestionStatus;
  authorName: string;
  isMine: boolean;
  agree: number;
  disagree: number;
  myVote: boolean | null;
  createdAt: string;
};

export type PlanResponse = {
  name: string;
  value: ResponseValue;
  at: string;
  isMe: boolean;
  isGuest: boolean;
};

/** The parts of a plan the app and the web page both show. */
export type PlanTimeline = {
  shareCode: string;
  title: string;
  startsAt: string | null;
  voteDeadline: string | null;
  createdAt: string;
  status: PlanStatus;
  budgetMax: PriceBand | null;
  creatorName: string;
  stops: PlanStop[];
  responses: PlanResponse[];
  myResponse: ResponseValue | null;
  suggestions: PlanSuggestion[];
  kind: PlanKind;
  archivedAt: string | null;
  /** Group decisions: the options people vote between. */
  choices: PlanChoice[];
};

/** One option of a group decision, with who voted for it (names only). */
export type PlanChoice = {
  id: string;
  position: number;
  label: string;
  placeId: string | null;
  votes: number;
  voterNames: string[];
  mine: boolean;
};

export type PlanRole = 'creator' | 'collaborator' | 'participant' | 'viewer';
export type PlanVisibility = 'private' | 'friends';

/** Stop details a generated or edited plan keeps (migration 20261224000001). */
export type StopExtra = {
  durationMinutes: number | null;
  costPerPerson: number | null;
  costUnverified: boolean;
  /** Ids of places or listings the planner offered instead of this stop. */
  alternatives: string[];
  listingId: string | null;
  origin: 'user' | 'ranker' | 'ai';
  /** Set when the stop came from Google Maps: the one thing of Google's that may be stored. */
  googlePlaceId?: string | null;
};

/** A stop as the itinerary editor saves it. */
export type EditableStop = StopExtra & {
  startsAt: string | null;
  location: StopLocation;
  note: string | null;
};

/** Who may do what on a plan. */
export type PlanCollab = {
  /** The itinerary version the editor starts from; null where the database has no versions yet. */
  version: number | null;
  myRole: PlanRole;
  /** Mirrors can_edit_plan() in the database, which is what actually decides. */
  canEdit: boolean;
  visibility: PlanVisibility;
  participantsCanEdit: boolean;
  /** Roles of signed-in people in the plan, by user id. */
  roles: Record<string, PlanRole>;
  /** Extra details by stop id (empty where the database has none). */
  stopExtras: Record<string, StopExtra>;
};

/** A plan a friend chose to show friends: what a card and a template need, nothing more. */
export type FriendPlan = {
  id: string;
  title: string;
  startsAt: string | null;
  createdAt: string;
  creator: { id: string; displayName: string; avatarUrl: string | null };
  /** Stops in order; placeId is null for places outside the catalogue. */
  stops: { name: string; placeId: string | null }[];
  /** How many signed-in people are in it (never who). */
  participants: number;
};

export type PlanDetail = PlanTimeline & {
  id: string;
  creatorId: string;
  isCreator: boolean;
  groupName: string | null;
  /** 'creator': the organiser picks who joins. 'vote': anyone in it suggests, the majority decides. */
  guestListMode: GuestListMode;
  /** The people in the plan (creator, group, invitees). Link guests are separate. */
  members: Person[];
  nominations: Nomination[];
  collab: PlanCollab;
};

/** What the public web page (`/p/[code]`) receives: names only, never user ids or emails. */
export type PublicPlan = PlanTimeline & { myName: string | null };

export type NewPlan = {
  title: string;
  kind?: PlanKind;
  /** Group decisions: 2 to 6 options. */
  choices?: { label: string; placeId: string | null }[];
  /** When suggestions close. Null = open until the organiser confirms. */
  voteDeadline: string | null;
  budgetMax: PriceBand | null;
  groupId: string | null;
  inviteeIds: string[];
  stops: StopDraft[];
  guestListMode?: GuestListMode;
};

/**
 * Who a plan message goes to (ADR-067). 'friends' is every accepted friend, never the public;
 * 'picked' goes to each person on their own, and nobody sees who else was asked.
 */
/** The first stop of a plan nobody has picked a place for yet. */
export const UNDECIDED_PLACE = 'Place to be decided';

export type PlanAudience = 'friends' | 'close' | 'group' | 'picked';
export const MAX_ASK_LENGTH = 200;

/** "Anyone free for Mac's tonight?": the plan's whole text. No title, and time and place can wait. */
export type NewAsk = {
  body: string;
  audience: PlanAudience;
  startsAt: string | null;
  location: StopLocation | null;
  /** For 'picked'. */
  people?: string[];
  /** For 'group'. */
  groupId?: string | null;
};

/** A plan message as its sender or someone it was sent to sees it. */
export type PlanAsk = {
  planId: string;
  sender: { id: string; displayName: string; avatarUrl: string | null };
  isMine: boolean;
  body: string;
  sentAt: string;
  startsAt: string | null;
  /** The plan's first stop, which a suggested change edits. */
  stopId: string | null;
  /** Null when no place was picked. */
  location: StopLocation | null;
  myAnswer: ResponseValue | null;
  /** How many are in, counting the sender. Never who. */
  inCount: number;
  /** Still taking answers. */
  open: boolean;
  /** Only on your own messages. */
  audience: PlanAudience | null;
};

/** One stop on a plan card. */
export type PlanCardStop = {
  id: string;
  /** Null when no place was picked yet. */
  location: StopLocation | null;
  startsAt: string | null;
  minutes: number | null;
  /** To the next stop. */
  travelMinutes: number | null;
  cost: number | null;
};
/** A whole plan as a card: in a chat, or behind a friend's ring (ADR-077). */
export type PlanCard = PlanAsk & {
  title: string;
  shareCode: string;
  budgetMax: PriceBand | null;
  status: 'voting' | 'locked' | 'cancelled';
  stops: PlanCardStop[];
  /** Sent as a message, so a change can be suggested from the card. */
  isMessage: boolean;
  /** From someone on YOUR close friends list, or your own to yours. Never says who has you on theirs. */
  isClose: boolean;
  /** The plan's own page opens for you: you made it, answered it or are in its group. */
  canOpen: boolean;
};

/** A Singapore location from the type-ahead (OneMap or the bundled landmark list). */
export type LocationHit = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  postalCode?: string | null;
};

/** What a guest or signed-in person does on a plan's link. */
export type PlanAction =
  | { type: 'respond'; value: ResponseValue }
  | { type: 'suggest'; suggestion: SuggestionDraft }
  | { type: 'vote_suggestion'; suggestionId: string; agree: boolean };

export type ConversationKind = 'dm' | 'group' | 'plan';

export type Conversation = {
  id: string;
  kind: ConversationKind;
  groupId: string | null;
  /** A plan's own chat: the organiser and the friends who said yes. */
  planId: string | null;
  /** Group name, plan title, or the friend's display name. */
  title: string;
  otherId: string | null;
  otherUsername: string | null;
  lastBody: string | null;
  lastAt: string | null;
  lastSenderName: string | null;
  lastFromMe: boolean;
  unread: number;
};

export type Message = {
  id: string;
  conversationId: string;
  senderId: string | null;
  senderName: string;
  senderAvatar: string | null;
  body: string;
  createdAt: string;
  isMine: boolean;
  /** A plan sent into a group's chat, drawn as a plan message. */
  planId: string | null;
};

export type MessageReportReason = 'harassment' | 'spam' | 'inappropriate' | 'other';

export const MAX_MESSAGE_LENGTH = 1000;

export type ReportReason = 'closed' | 'moved' | 'wrong_info' | 'inappropriate' | 'other';
export type UserReportReason =
  'harassment' | 'spam' | 'unsafe' | 'impersonation' | 'underage' | 'other';

export type Unsubscribe = () => void;

export interface Backend {
  readonly mode: 'supabase' | 'demo';

  auth: {
    getSession(): Promise<Session | null>;
    onChange(cb: (session: Session | null) => void): Unsubscribe;
    sendCode(email: string): Promise<void>;
    verifyCode(email: string, code: string): Promise<Session>;
    /**
     * Website only: leaves for Google's sign-in page and comes back signed in (the session is
     * read from the return address). Not offered in demo mode or the phone apps yet.
     */
    signInWithGoogle(): Promise<void>;
    /** Website: signs in with the ID token from Google's own button (nonce = the raw value). */
    signInWithGoogleIdToken(token: string, nonce: string): Promise<void>;
    signOut(): Promise<void>;
    /** Deletes the auth user; every table cascades (Apple guideline 5.1.1(v)). */
    deleteAccount(): Promise<void>;
  };

  profiles: {
    me(): Promise<Profile | null>;
    /** The account and its private details in one step. */
    create(input: { username: string; displayName: string } & MyBasics): Promise<Profile>;
    /** Your own private details; null when none were given. */
    basics(): Promise<MyBasicsStored | null>;
    /** Replaces all three; null deletes. */
    setBasics(b: MyBasics): Promise<Profile>;
    update(
      patch: Partial<
        Pick<
          Profile,
          'displayName' | 'heartsVisibility' | 'listingVisibility' | 'interests' | 'customInterests'
        >
      >,
    ): Promise<Profile>;
    usernameAvailable(username: string): Promise<boolean>;
    /**
     * Upload a profile picture (a local JPEG the device already cropped and resized) and use it.
     * The previous upload is removed.
     */
    setAvatar(localUri: string): Promise<Profile>;
    /** A drawn face ("face:1-2-…"). Replaces and deletes an uploaded photo. */
    setFace(code: string): Promise<Profile>;
    /** Back to the default illustration; the uploaded file is deleted. */
    removeAvatar(): Promise<Profile>;
  };

  interests: {
    /** The interest list as it is today; [] when it cannot be read (the app has its own copy). */
    catalogue(): Promise<Interest[]>;
  };

  /** "Not for me": private, and never shown again. */
  hidden: {
    list(): Promise<HiddenThing[]>;
    set(target: HiddenTarget, on: boolean): Promise<void>;
  };

  /** With the key from the private link, or null for a signed-in admin. */
  stats(key: string | null): Promise<AppStats>;

  places: {
    /** Every active place (a few hundred at most: filtering happens on the device). */
    list(): Promise<Place[]>;
    get(id: string): Promise<Place | null>;
    /** The rest of the open data (37,000 venues), by name or type: only what someone searched for. */
    searchOpen(query: string): Promise<Place[]>;
    /** The open data inside one square of the map, surest first (at most 1,000). */
    openIn(box: { south: number; west: number; north: number; east: number }): Promise<Place[]>;
    /** All of some kinds of venue across Singapore, surest first (at most 1,000). */
    openOfKinds(kinds: readonly string[], limit?: number): Promise<Place[]>;
    /** Every photo of a place, primary first (place_images; falls back to the place photo). */
    photos(placeId: string): Promise<PlacePhoto[]>;
    /** Google's photo of an open place with none of ours. Live only: never kept (ADR-092). */
    googlePhoto(placeId: string): Promise<GooglePhoto | null>;
    /** Google's hours for a place we have none for. Live only: never kept (ADR-106). */
    googleHours(placeId: string): Promise<GoogleHours | null>;
    /** A place's own website, or the one its business has at another branch (ADR-111). */
    siteOf(place: { id: string; name: string }): Promise<string | null>;
    /** The website Google knows for it. Live only: never kept. */
    googleSite(placeId: string): Promise<string | null>;
    /** Which of a place's photos are mine. */
    myPhotos(placeId: string): Promise<Set<string>>;
    /** `doubt`: the check on this device was not sure, so it stays hidden until an admin looks. */
    addPhoto(
      placeId: string,
      photo: { full: string; thumb: string; doubt: boolean },
    ): Promise<void>;
    removePhoto(photoId: string): Promise<void>;
    reportPhoto(photoId: string, reason: PhotoReportReason): Promise<void>;
    /** Admins only: reported or doubtful photos. */
    photosToCheck(): Promise<PhotoToCheck[]>;
    decidePhoto(photo: PhotoToCheck, keep: boolean): Promise<void>;
    myHearts(): Promise<Set<string>>;
    /** place id -> ISO date visited */
    myVisits(): Promise<Map<string, string>>;
    setHeart(placeId: string, on: boolean): Promise<void>;
    setVisited(placeId: string, on: boolean): Promise<void>;
    /** One quick tap after a visit. Private; others only see counts, once three people agree. */
    answerVisit(input: VisitAnswer): Promise<void>;
    /** What people who have been answered, by place id or Google place id. Only where 3 agree. */
    peopleSay(ids: PlaceRef[]): Promise<Map<string, PeopleSay[]>>;
    /** Friends who hearted each place (RLS: only friends sharing their hearts). */
    friendHearts(): Promise<Map<string, Person[]>>;
    report(placeId: string, reason: ReportReason, note?: string): Promise<void>;
    /** Add a missing place (ADR-044). Live at once; returns the new or existing place's id. */
    add(input: NewPlace): Promise<string>;
  };

  /** Been there: one rating and one comment each (v4 section 3.4, ADR-066). */
  ratings: {
    /** Yours first, then friends, then strangers' comments without a name. */
    of(place: PlaceRef): Promise<PlaceReview[]>;
    save(place: PlaceRef, input: RatingInput): Promise<void>;
    remove(place: PlaceRef): Promise<void>;
    report(reviewId: string, reason: RatingReportReason): Promise<void>;
    /** Never see this author's comments again, without learning who they are. */
    muteAuthor(reviewId: string): Promise<void>;
    /** Brings every muted author back; returns how many. */
    clearMutes(): Promise<number>;
    /** By place id. */
    signals(): Promise<Map<string, PlaceSignal>>;
    /** Place id to the friends (ids) who rated it 4 or 5 and shared that. */
    friendsLike(): Promise<Map<string, string[]>>;
  };

  /** Things people found (v4 section 3.6, ADR-068). */
  finds: {
    send(input: NewFind): Promise<void>;
    mine(): Promise<MyFind[]>;
    withdraw(id: string): Promise<void>;
    /** The finder's name, only when they asked for it and you may see it. */
    foundBy(target: DraftItem): Promise<string | null>;
    /** A search that found nothing, with no person attached. Never throws, never blocks. */
    missing(words: string): void;
  };

  /**
   * Plans people share (v4 section 8, ADR-069). The database builds the public copy from allowed
   * fields; nobody is ever told whose it was.
   */
  publicPlans: {
    /** "This is exactly what everyone will see." Stores nothing. */
    preview(planId: string, words: PublicWords): Promise<PublicPreview>;
    post(
      planId: string,
      words: PublicWords,
    ): Promise<{ status: PublicPlanStatus; liveNow: boolean }>;
    takeDown(id: string): Promise<void>;
    mine(): Promise<MyPublicPlan[]>;
    /** Newest first. */
    feed(): Promise<SharedPlan[]>;
    get(id: string): Promise<SharedPlan | null>;
    heart(id: string, on: boolean): Promise<void>;
    /** Someone made it their own: a private thank-you for the person who shared it. */
    used(id: string): Promise<void>;
    report(id: string, reason: PublicReportReason): Promise<void>;
    /** Admins only. */
    queue(): Promise<PublicPlanCheck[]>;
    review(id: string, keep: boolean): Promise<void>;
  };

  /** The weekly review (v4 section 3.6). Admins only: the database checks every call. */
  radar: {
    allowed(): Promise<boolean>;
    queue(): Promise<RadarDraft[]>;
    edit(id: string, patch: Partial<RadarDraft>): Promise<void>;
    /** Puts it live. */
    approve(id: string): Promise<DraftItem>;
    skip(id: string): Promise<void>;
    rechecks(): Promise<{ total: number; items: RadarRecheck[] }>;
    recheck(item: Pick<RadarRecheck, 'kind' | 'id'>, stillTrue: boolean): Promise<void>;
    overview(): Promise<RadarOverview>;
    setScout(username: string, on: boolean): Promise<void>;
    saveSource(
      source: Omit<RadarSource, 'id' | 'last_run_at' | 'last_status' | 'last_found'>,
    ): Promise<void>;
  };

  /** Private drafts of a plan: a few places kept together. */
  drafts: {
    list(): Promise<PlanDraft[]>;
    /** Returns the new draft's id. */
    create(item: DraftItem): Promise<string>;
    set(draftId: string, item: DraftItem, on: boolean): Promise<void>;
    remove(draftId: string): Promise<void>;
  };

  friends: {
    overview(): Promise<FriendsOverview>;
    search(username: string): Promise<SearchResult | null>;
    request(userId: string): Promise<Relation>;
    respond(userId: string, accept: boolean): Promise<void>;
    remove(userId: string): Promise<void>;
    block(userId: string): Promise<void>;
    unblock(userId: string): Promise<void>;
    blocked(): Promise<Person[]>;
    /** Ids on your close friends list. Only you can read it, and nobody is told they are on it. */
    close(): Promise<string[]>;
    setClose(userId: string, on: boolean): Promise<void>;
    /** Tell the moderators about an account. Only admins read it; your name is never shown to them. */
    report(userId: string, reason: UserReportReason, note?: string | null): Promise<void>;
  };

  groups: {
    list(): Promise<Group[]>;
    create(name: string, memberIds: string[]): Promise<Group>;
    update(id: string, input: { name: string; memberIds: string[] }): Promise<void>;
    remove(id: string): Promise<void>;
    leave(id: string): Promise<void>;
    /** The group's shared list of listings, newest first. Members only. */
    listings(groupId: string): Promise<GroupListing[]>;
    shareListing(groupId: string, listingId: string, note?: string | null): Promise<void>;
    /** Remove from the list: the person who shared it, or the group owner. */
    unshareListing(groupId: string, listingId: string): Promise<void>;
  };

  plans: {
    list(): Promise<PlanListItem[]>;
    get(id: string): Promise<PlanDetail | null>;
    create(input: NewPlan): Promise<{ id: string; shareCode: string }>;
    /** Send a plan as a message. A group's goes into its chat; picked friends each get it in their own chat. */
    ask(input: NewAsk): Promise<{ id: string; shareCode: string }>;
    /** Open plans sent to all friends or close friends, yours first. The rest are in their chats. */
    stories(): Promise<PlanCard[]>;
    /** "I'm in" ('yes'), about to suggest a change ('maybe'), or neither any more (null). */
    answerAsk(planId: string, value: 'yes' | 'maybe' | null): Promise<void>;
    /** Organiser: freeze the timeline (people can still answer). */
    confirm(id: string): Promise<void>;
    cancel(id: string): Promise<void>;
    /** Yes, I'm in / No, I can't. */
    respond(planId: string, value: ResponseValue): Promise<void>;
    /** Suggest a change; it applies once more than half of the people who answered agree. */
    suggest(planId: string, draft: SuggestionDraft): Promise<SuggestionStatus>;
    voteSuggestion(planId: string, suggestionId: string, agree: boolean): Promise<SuggestionStatus>;
    /** Calls `cb` whenever the timeline, answers, suggestions or status change. */
    subscribe(id: string, cb: () => void): Unsubscribe;
    idForCode(shareCode: string): Promise<string | null>;
    /** Suggest a friend for the plan. Creator mode: the organiser adds them directly. */
    nominate(planId: string, userId: string): Promise<NominationStatus>;
    voteNomination(planId: string, userId: string, approve: boolean): Promise<NominationStatus>;
    /** Organiser: archive (true) or bring back (false). Nothing is deleted. */
    archive(planId: string, archived: boolean): Promise<void>;
    /** Organiser: move the deadline for suggestions, or clear it (null). */
    setDeadline(planId: string, deadline: string | null): Promise<void>;
    /** Group decisions: vote for an option (or take the vote back). */
    voteChoice(planId: string, choiceId: string, on: boolean): Promise<void>;
    /** Organiser: pick the option; it becomes the first stop and the plan is confirmed. */
    pickChoice(planId: string, choiceId: string): Promise<void>;
    /**
     * Stores a generated plan's stop details (length, cost, alternatives) and, once, the
     * planner's first suggestion as the plan's original snapshot. Returns false where the
     * backend cannot store them yet (migration 20261224000002 not applied);
     * the plan itself is already saved by create().
     */
    saveGenerated(planId: string, plan: GeneratedPlan, original: GeneratedPlan): Promise<boolean>;
    /**
     * Replace the itinerary (creator, collaborators, and participants when allowed). Refuses
     * when someone else saved since `expectedVersion`. Returns the new version.
     */
    /** Plans your friends shared with friends, newest first. */
    friends(): Promise<FriendPlan[]>;
    saveItinerary(planId: string, expectedVersion: number, stops: EditableStop[]): Promise<number>;
    /** Creator: make someone a collaborator, participant or viewer. */
    setRole(planId: string, userId: string, role: Exclude<PlanRole, 'creator'>): Promise<void>;
    /** Creator: who can see the plan, and whether everyone in it may edit. */
    setSharing(
      planId: string,
      sharing: { visibility?: PlanVisibility; participantsCanEdit?: boolean },
    ): Promise<void>;
  };

  /**
   * Listings of every kind, and the signed-in person's own tracker for them. Published and
   * cancelled listings are public; filtering happens on the device (a few hundred at most).
   */
  listings: {
    list(): Promise<Listing[]>;
    /** Any listing the person may see, including their own pending submissions. */
    get(id: string): Promise<Listing | null>;
    myActivity(): Promise<Map<string, ListingActivity>>;
    /** Save, mark interested, registered, applied ... or null to remove it from My Activity. */
    setState(listingId: string, state: ChosenState | null): Promise<void>;
    updateTracker(
      listingId: string,
      patch: Partial<Pick<ListingActivity, 'reminders' | 'calendarAdded' | 'note'>>,
    ): Promise<void>;
    /**
     * Call when the person opens the organiser's registration link. Records link_opened unless
     * they had already registered or gone further. Returns the resulting state.
     */
    openedRegistration(listingId: string): Promise<ParticipationState>;
    /**
     * Friends who saved or are interested in these listings and share that with friends.
     * Never strangers, never registrations or notes.
     */
    friendsInterested(listingIds: string[]): Promise<Map<string, FriendSummary[]>>;
    /**
     * Submit a listing for review (spec 8.1). It starts pending, is visible only to its submitter,
     * and an admin publishes it. Who submitted it is never shown to others.
     */
    submit(input: ListingSubmission): Promise<{ id: string }>;
    /** Your own submissions, newest first, with their review status. */
    /** Yours to add a photo to, and where it stands; null for anyone else's. */
    myPhoto(id: string): Promise<'none' | 'up' | 'waiting' | null>;
    addPhoto(id: string, photo: { full: string; thumb: string; doubt: boolean }): Promise<void>;
    removePhoto(id: string): Promise<void>;
    reportPhoto(id: string, reason: PhotoReportReason): Promise<void>;
    mySubmissions(): Promise<Submission[]>;
    /** Withdraw (delete) one of your submissions while it is still pending. */
    withdraw(id: string): Promise<void>;
    /** Tell the moderators something is wrong. Only admins read it, never with your name. */
    report(listingId: string, reason: ListingReportReason, note?: string | null): Promise<void>;
  };

  /** Organisations (spec 2.5, 5.5): public pages, and registering your own for review. */
  organisations: {
    /** A published organisation, or one you belong to. Works signed out. */
    get(id: string): Promise<Organisation | null>;
    /** Every published organisation with open-listing counts (Explore, Community Clubs). Works signed out. */
    directory(): Promise<OrganisationSummary[]>;
    /**
     * Check an organisation's passkey before posting for it. True unlocks one listing for 10
     * minutes; false means wrong. Five wrong tries an hour, then it refuses.
     */
    unlockPosting(organisationId: string, passkey: string): Promise<boolean>;
    /** The listings an organisation is linked to, and how. One entry per listing and relation. */
    links(organisationId: string): Promise<OrganisationLink[]>;
    /** The organisations linked to a listing, strongest involvement first. */
    forListing(listingId: string): Promise<ListingOrganisation[]>;
    mine(): Promise<MyOrganisation[]>;
    /** Ask to register one. It waits for review; you become its owner. */
    request(input: OrganisationRequest): Promise<{ id: string }>;
  };

  /**
   * Community projects (Phase 6, ADR-036). No messaging: an application is one message, the team
   * accepts or declines, and accepted people see the team's next steps.
   */
  projects: {
    /** Details, roles, updates and what the viewer may do. Null if it is not a visible project. */
    get(id: string): Promise<ProjectInfo | null>;
    /** Card details for every visible project, by listing id. Works signed out. */
    cards(): Promise<Map<string, ProjectCardInfo>>;
    /** Submit a project for review; it starts pending like any listing. */
    submit(input: ProjectSubmission): Promise<{ id: string }>;
    /** Projects you run, any status. */
    mine(): Promise<MyProject[]>;
    apply(projectId: string, input: ApplicationInput): Promise<void>;
    withdrawApplication(applicationId: string): Promise<void>;
    myApplications(): Promise<MyApplication[]>;
    /** The team's view of who applied (withdrawn ones are left out). */
    applicants(projectId: string): Promise<Applicant[]>;
    decide(applicationId: string, decision: 'accepted' | 'declined'): Promise<void>;
    setRoleOpen(roleId: string, open: boolean): Promise<void>;
    updateDetails(
      projectId: string,
      patch: Partial<{ stage: ProjectStage; accepting: boolean; nextSteps: string }>,
    ): Promise<void>;
    postUpdate(projectId: string, body: string): Promise<void>;
    deleteUpdate(updateId: string): Promise<void>;
  };

  /** "Where" type-ahead: any location in Singapore. */
  locations: {
    search(query: string): Promise<LocationHit[]>;
    /** A name for a pin dropped on the map. The pin itself never moves. */
    at(lat: number, lng: number): Promise<LocationHit>;
  };

  /**
   * Friends-only direct messages and one chat per group. Not end-to-end encrypted; messages are
   * deleted after 90 days and admins only ever see a message someone reported.
   */
  chats: {
    list(): Promise<Conversation[]>;
    /** Returns the conversation id (created on first use). Friends only. */
    openDm(userId: string): Promise<string>;
    openGroup(groupId: string): Promise<string>;
    /** The chat of a plan you are in. A group's plan uses the group's chat. */
    openPlan(planId: string): Promise<string>;
    messages(conversationId: string): Promise<Message[]>;
    send(conversationId: string, body: string): Promise<void>;
    /** Every plan sent into this chat, whole. */
    plans(conversationId: string): Promise<PlanCard[]>;
    /** Puts a plan you are in into this chat. */
    sendPlan(conversationId: string, planId: string): Promise<void>;
    /** "I'm in" from the card in the chat, or null to take it back. */
    answerPlan(
      conversationId: string,
      planId: string,
      value: 'yes' | 'maybe' | null,
    ): Promise<void>;
    unsend(messageId: string): Promise<void>;
    report(messageId: string, reason: MessageReportReason): Promise<void>;
    markRead(conversationId: string): Promise<void>;
    /** Calls `cb` when a message arrives or is removed (in this conversation, or any if null). */
    subscribe(conversationId: string | null, cb: () => void): Unsubscribe;
  };

  /**
   * Saved places, social (ADR-050). Saving is still places.setHeart; this adds what friends saved,
   * who you share with, and collections. Collections need migration 20261223000001: until it is
   * applied, collections() returns null and the app says so.
   */
  saved: {
    /** Places friends who share with you saved, yours-in-common first. */
    shared(): Promise<SharedPlace[]>;
    friendCounts(): Promise<FriendSavedCount[]>;
    /** One friend's saved place ids (empty when they do not share with you). */
    ofFriend(userId: string): Promise<string[]>;
    /** The friends you picked, for 'selected' visibility. */
    audience(): Promise<string[]>;
    setAudience(friendIds: string[]): Promise<void>;
    collections(): Promise<Collection[] | null>;
    createCollection(input: CollectionInput, placeIds?: string[]): Promise<string>;
    updateCollection(
      id: string,
      patch: Partial<CollectionInput> & { coverPlaceId?: string | null },
    ): Promise<void>;
    deleteCollection(id: string): Promise<void>;
    setCollectionPlace(id: string, placeId: string, on: boolean): Promise<void>;
    /** Replaces who the collection is shared with (friends only). Owner only. */
    setCollectionMembers(
      id: string,
      members: { userId: string; permission: CollectionPermission }[],
    ): Promise<void>;
    leaveCollection(id: string): Promise<void>;
  };

  notes: {
    /** Your own note, even after it expired (so you can see and replace it). */
    mine(): Promise<StatusNote | null>;
    /** Friends' notes that have not expired, newest first (RLS: accepted friends only). */
    friends(): Promise<StatusNote[]>;
    /** Posts or replaces your note; it lasts 24 hours from now. */
    post(input: { kind: NoteKind; body: string; placeId?: string | null }): Promise<void>;
    clear(): Promise<void>;
  };

  /**
   * Product metrics without trackers (ADR-053). Fire and forget: never throws, never blocks.
   * noteActive records the Singapore day a signed-in person opened the app (one row a day);
   * countListing adds one to a listing's daily view or registration-link count, with no person.
   */
  /** One feed of places and events, filtered, ordered and paged (ADR-054). */
  explore: {
    feed(filters: ExploreFilters, page: { offset: number; limit: number }): Promise<ExplorePage>;
    /** OnePA / CC events for the strip. Sample rows only when the dev flag is on. */
    communityEvents(): Promise<CommunityEvent[]>;
    /**
     * Places and events hearted or saved by at least three different people in the last 30 days,
     * most people first (trending_ids, migration 20261224000006). Ids only; [] when none.
     */
    trending(): Promise<TrendingId[]>;
    /** What an admin checked, by `place:<id>` or `event:<id>`: the proof behind Explore's labels. */
    facts(): Promise<Map<string, DiscoveryFacts>>;
  };

  /** The plan wizard (master overhaul phase 5, ADR-055). */
  planner: {
    /** A plan from the wizard's answers, or why nothing fits. Never invents a venue or price. */
    generate(input: PlannerInput): Promise<PlannerResult>;
  };

  /**
   * The AI planner (planner v1): free text in, a validated plan or one question out. Runs on the
   * server (plan-generate) when deployed, otherwise on this device with free sources only.
   */
  aiPlanner: {
    generate(input: AiPlanInput): Promise<AiPlanResponse>;
    /** "I want a beach but don't know which": three to five real places, side by side. */
    options(input: AiOptionsInput): Promise<aiPlanner.OptionsResult>;
    /**
     * Activities for feelings our own words cannot place, a line each; null where there is no answer.
     * Signed in only: signed out and in the demo the words on the device are all there is.
     */
    vibes(lines: string[]): Promise<(string[] | null)[]>;
    /** One change to the draft, re-scheduled and re-validated. Never substitutes silently. */
    edit(draft: AiDraft, edit: aiPlanner.EditOp): Promise<AiDraft>;
    /**
     * After the plan is saved as a normal plan: where each stop's facts came from (provider,
     * place id, provenance). Google places keep only their id. False where not stored yet.
     */
    saveSources(planId: string, items: AiStopSource[]): Promise<boolean>;
    /** Real journeys between a saved plan's stops, or [] when the routing service is not available. */
    routes(date: string, points: AiRoutePoint[], own?: boolean): Promise<aiPlanner.Leg[]>;
    /** Everyone's quickest way to one place, in the order given. Where they start is never kept. */
    fan(date: string, to: AiRoutePoint, from: AiRoutePoint[]): Promise<aiPlanner.Leg[]>;
    /** Every way to make one journey, to choose from: bus and MRT, on foot, by car. Never kept. */
    ways(date: string, from: AiRoutePoint, to: AiRoutePoint): Promise<aiPlanner.Leg[]>;
    /** The films in cinemas on a day, or null when we cannot say. */
    films(date: string): Promise<aiPlanner.FilmsNow | null>;
    /** The price and hours written on a stop's own website, word for word; null when not read. */
    pageFacts(ref: AiPageRef): Promise<aiPlanner.PageFacts | null>;
    /** What this person kept, swapped or removed, as kinds only: it shapes their own suggestions. */
    feedback(action: 'kept' | 'swapped' | 'removed', tags: string[]): Promise<void>;
    /** Opt-in: the planning area used, without a name on it, to suggest a fair place to meet. */
    meetingArea(): Promise<string | null>;
    setMeetingArea(area: string | null): Promise<void>;
  };

  /** Writing to us, signed in or not; only admins read it. */
  contact: {
    send(m: Pick<ContactMessage, 'about' | 'body' | 'replyTo' | 'link'>): Promise<void>;
    waiting(): Promise<ContactMessage[]>;
    done(id: string): Promise<void>;
  };

  metrics: {
    noteActive(): Promise<void>;
    countListing(listingId: string, what: 'view' | 'link'): Promise<void>;
    /** One more browser today, with nothing about whose (ADR-090). */
    countVisit(what: 'open' | 'guest' | 'guest_plan', first: boolean): Promise<void>;
  };

  privacy: {
    /** Everything we hold about the signed-in user, as JSON (PDPA access request). */
    exportMyData(): Promise<unknown>;
  };

  /** The no-login web vote page. Works signed out. */
  public: {
    getPlan(shareCode: string, guestToken: string | null): Promise<PublicPlan | null>;
    act(input: {
      shareCode: string;
      guestToken: string | null;
      displayName?: string;
      action: PlanAction;
    }): Promise<string>;
    claimGuest(guestToken: string): Promise<{ plans: number; hearts: number }>;
  };
}

/** Errors a screen can show as-is. Anything else gets a generic message. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

export type ExploreItem = { section: ExploreSection } & (
  { kind: 'place'; place: Place } | { kind: 'event'; listing: Listing }
);

export type TrendingId = { kind: 'place' | 'event'; id: string };

export type ExplorePage = {
  items: ExploreItem[];
  total: number;
  /** Items per topic under the current filters, topics ignored. */
  counts: Record<string, number>;
  /** Singapore date the order was computed for. */
  today: string;
};

export type PublicWords = { title: string; note: string; vibe: string | null };
export type MyPublicPlan = {
  id: string;
  planId: string | null;
  status: PublicPlanStatus;
  liveFrom: string;
  used: number;
  plan: SharedPlan;
};
export type PublicPlanCheck = {
  id: string;
  plan: SharedPlan;
  reports: PublicReportReason[];
  waiting: boolean;
};

export type AiPlanInput = {
  text: string;
  /** A town, an MRT station or a postal code. Never mixed into the words: see aiplanner/start.ts. */
  start?: string;
  date?: string;
  groupId?: string | null;
  /** The day as rows, instead of a sentence. */
  steps?: aiPlanner.Step[];
  frame?: aiPlanner.DayFrame;
  /** Towns or stations the others set off from, for this plan only. */
  others?: string[];
  /** Places already chosen: every one is kept, and only the gaps are filled. */
  around?: aiPlanner.Candidate[];
  /** A plan someone shared: its stops in its order. */
  shared?: aiPlanner.SharedDay;
};
export type AiOptionsInput = {
  text: string;
  start?: string;
  date?: string;
  near?: boolean;
  matters?: aiPlanner.Matters;
  groupId?: string | null;
};
/** One of ours, or a place only Google lists (its id and nothing else). */
export type PlaceRef = { placeId: string } | { googlePlaceId: string };
export type VisitAnswer = PlaceRef & {
  question: PeopleQuestion;
  answer: boolean;
  weekend: boolean;
};
export type AiDraft = {
  requirements: aiPlanner.Requirements & { date: string };
  plan: aiPlanner.Plan;
  verdict: aiPlanner.Verdict;
  source: 'server' | 'device';
};
export type AiPlanResponse =
  | { kind: 'question'; requirements: aiPlanner.Requirements; question: aiPlanner.Question }
  | ({ kind: 'plan' } & AiDraft);
export type AiRoutePoint = { id: string; lat: number; lng: number; leaveAt: string };
/** Which of our own records to read the website of. Never an address typed or sent by the app. */
export type AiPageRef = { kind: 'place' | 'event'; id: string };
export type AiStopSource = {
  provider:
    'catalogue' | 'google_places' | 'mall_directory' | 'osm' | 'onemap' | 'user' | 'overture';
  providerPlaceId: string | null;
  stopKind: 'meal' | 'movie' | 'activity' | 'rest' | 'fixed';
  provenance: Record<string, unknown>;
  minutes: number;
  listingId: string | null;
};

/** What everyone may know about a place: an average once five people rated it, and how many different
 * people hearted it (never counting you or your friends) once three have. */
export type PlaceSignal = { average: number | null; people: number; hearts: number };

export type RatingAudience = 'friends' | 'everyone';
export type RatingInput = { rating: number; comment: string | null; audience: RatingAudience };
/** One rating as this person may see it. Nobody but a friend ever has a name here. */
export type PlaceReview = {
  id: string;
  rating: number;
  comment: string | null;
  mine: boolean;
  friendId: string | null;
  /** Yours only. */
  audience: RatingAudience | null;
  /** Yours only: hidden after reports, until someone has looked. */
  hidden: boolean;
  /** YYYY-MM-01: the month is all anyone needs. */
  month: string;
};
export const RATING_REPORT_REASONS = [
  { value: 'harassment', label: 'Mean or hateful' },
  { value: 'personal_info', label: 'Gives away someone’s details' },
  { value: 'spam', label: 'Spam' },
  { value: 'untrue', label: 'Not about this place' },
  { value: 'other', label: 'Something else' },
] as const;
export type RatingReportReason = (typeof RATING_REPORT_REASONS)[number]['value'];
export const MAX_RATING_COMMENT = 300;

/** A few places kept together for a plan. Only you can see it. */
export type DraftItem = { kind: 'place' | 'event'; id: string };
export type PlanDraft = { id: string; updatedAt: string; items: DraftItem[] };
/** As many as a day holds: "Plan my day around these" keeps every one. */
export const MAX_DRAFT_ITEMS = 6;

/** What the planner returns. `source` says where it ran: the server or this device. */
export type PlannerResult =
  | { plan: GeneratedPlan; rejected: null; source: 'server' | 'device' }
  | { plan: null; rejected: Record<string, number>; source: 'server' | 'device' };

export type CommunityEvent = {
  id: string;
  title: string;
  startsAt: string | null;
  venue: string | null;
  url: string | null;
  isSample: boolean;
};

/** Google's own lines ("Monday: 9:00 AM – 9:00 PM"), shown as they are. */
export type GoogleHours = {
  lines: string[];
  openNow: boolean | null;
  mapsUrl: string | null;
};
export type GooglePhoto = {
  url: string;
  author: string | null;
  authorUrl: string | null;
  avatarUrl: string | null;
  mapsUrl: string | null;
};
