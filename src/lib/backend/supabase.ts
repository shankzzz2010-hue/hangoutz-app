import { useGuest } from '@/features/auth/guestMode';
import 'react-native-url-polyfill/auto';

import {
  createClient,
  FunctionsHttpError,
  type PostgrestError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import {
  chainKey,
  chainName,
  applicationSchema,
  createPlanSchema,
  listingSubmissionSchema,
  noteBodySchema,
  organisationRequestSchema,
  type OrganisationKind,
  type OrganisationRelation,
  ORGANISATION_RELATIONS,
  MRT_STATIONS,
  projectSubmissionSchema,
  projectUpdateSchema,
  submissionSlug,
  type ApplicationStatus,
  type ProjectStage,
  type AgeBand,
  type FriendSummary,
  type ListingStatus,
  type OpportunityType,
  type ParticipationState,
  type PlaceCategory,
  type PriceBand,
  type NoteKind,
  type ResponseValue,
  type PlanKind,
  itemStartsAt,
  kindLabel,
  activityOf,
  activityQuery,
  aiPlanner,
  type GeneratedPlan,
  type PeopleSay,
  pinName,
  type RadarDraft,
  type RadarOverview,
  type RadarRecheck,
  SharedPlan,
  PublicPlanStatus,
  PublicPreview,
} from '@kaki/shared';

import { supabaseAuthStorage } from '../storage';
import { searchLandmarks } from './landmarks';
import {
  openToPlace,
  hasShut,
  NAMED,
  searchWords,
  setOpenPhotos,
  openHoursReady,
  searchOpenRows,
  withExtras,
  withOpenPlaces,
  type OpenPhoto,
  type OpenRow,
} from './openPlaces';
import { fallbackPhotos, photoShown, type PlaceRow, placeFromRow } from './placeRows';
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
  cleanCollectionDescription,
  cleanCollectionName,
  countsFromHearts,
  sharedFromHearts,
} from '../../features/saved/logic';
import {
  LISTING_COLUMNS,
  ORG_COLUMNS,
  toActivity,
  toListing,
  toOrganisation,
  type ListingRow,
  type OrgRow,
  type ParticipationRow,
} from './listingRows';
import {
  MAX_GROUP_LISTING_NOTE,
  MAX_TRACKER_NOTE_LENGTH,
  UserFacingError,
  type AiDraft,
  type AiPlanResponse,
  type Applicant,
  type ApplyBlock,
  type Backend,
  type ExploreItem,
  type Collection,
  type CollectionPermission,
  type CollectionVisibility,
  type Conversation,
  type MyFind,
  type MyOrganisation,
  type ProjectCardInfo,
  type ProjectRole,
  type Group,
  type GroupListing,
  type Message,
  type Nomination,
  type NominationStatus,
  type Person,
  type AppStats,
  type PhotoReportReason,
  type PhotoToCheck,
  type ContactAbout,
  type Place,
  type PlaceRef,
  type PlaceReview,
  type PlaceSignal,
  type LocationHit,
  type PlanListItem,
  type PlanTimeline,
  type Gender,
  type Profile,
  type Relation,
  type Session,
  type StatusNote,
  type StopChange,
  type StopDraft,
  type StopLocation,
  type SuggestionDraft,
  type SuggestionKind,
  type SuggestionStatus,
  type PlanCollab,
  type PlanRole,
  type PlanStatus,
  type PlanVisibility,
  type StopExtra,
  UNDECIDED_PLACE,
  type PlanCard,
  type PlanAudience,
  PublicPlanCheck,
  PublicWords,
  type GoogleHours,
  type GooglePhoto,
} from './types';

// Row shapes as PostgREST returns them (snake_case). Kept next to the mapping code on purpose.
type InterestRow = {
  key: string;
  label: string;
  section: string;
  also: string[];
  related: string[];
  kinds: string[];
  sure_kinds: string[];
  proof: string[];
  adults_only: boolean;
  first_order: number | null;
  image_path: string | null;
  image_credit: string | null;
  image_source_url: string | null;
};
type NotForMeRow = {
  place_id: string | null;
  opportunity_id: string | null;
  kind: string | null;
  created_at: string;
  places: { name: string } | null;
  opportunities: { title: string } | null;
};
type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  hearts_visibility: 'friends' | 'private';
  listing_visibility: 'friends' | 'private' | null;
  interests: string[];
  custom_interests: string[];
};
type PersonRow = Pick<ProfileRow, 'id' | 'username' | 'display_name' | 'avatar_url'>;

const PLACE_COLUMNS =
  'id, name, slug, category, description, address, area, lat, lng, nearest_mrt, walk_minutes, price_band, tags, indoor, opening_hours, photo_path, photo_credit, photo_source_url, photo_representative, created_at';
// Added by migration 20261223000003; the app falls back without them until it is applied.
const NOT_OWN =
  /(facebook|instagram|linktr|tiktok|twitter|youtube|google|goo\.gl|bit\.ly|tripadvisor|foursquare|grab|foodpanda|deliveroo|chope|quandoo|sevenrooms|klook|burpple|hungrygowhere|wa\.me|whatsapp)/i;
const PLACE_EXTRA_COLUMNS = ', kind, website';
const PERSON_COLUMNS = 'id, username, display_name, avatar_url';

const stationName = new Map(MRT_STATIONS.map((s) => [s.code, s.name]));

/** Postgres errors our RPCs raise on purpose carry readable messages; show those. */
function fail(error: PostgrestError | Error | null, fallback = 'Something went wrong'): never {
  const code = (error as PostgrestError | null)?.code;
  if (error && code && ['22023', '42501', 'P0002', '23505', '54000', '40001'].includes(code)) {
    if (code === '23505' && /duplicate key/i.test(error.message))
      throw new UserFacingError('That already exists');
    throw new UserFacingError(error.message.charAt(0).toUpperCase() + error.message.slice(1));
  }
  throw error ?? new Error(fallback);
}

function must<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) fail(res.error);
  return res.data as T;
}

type CardRow = {
  plan_id: string;
  share_code: string;
  sender_id: string;
  sender_name: string;
  sender_avatar: string | null;
  title: string;
  body: string | null;
  sent_at: string;
  starts_at: string | null;
  budget_max: PriceBand | null;
  status: PlanCard['status'];
  my_answer: ResponseValue | null;
  in_count: number;
  open: boolean;
  is_message: boolean;
  is_close: boolean;
  audience: PlanAudience | null;
  can_open: boolean;
  stops: {
    id: string;
    name: string;
    address: string | null;
    place_id: string | null;
    lat: number | null;
    lng: number | null;
    starts_at: string | null;
    minutes: number | null;
    travel: number | null;
    cost: number | null;
  }[];
};
const toCard = (
  r: CardRow,
  me: string,
  picture: (raw: string | null) => string | null,
): PlanCard => {
  const stops = r.stops.map((x) => ({
    id: x.id,
    location:
      x.name === UNDECIDED_PLACE
        ? null
        : { placeId: x.place_id, name: x.name, address: x.address, lat: x.lat, lng: x.lng },
    startsAt: x.starts_at,
    minutes: x.minutes,
    travelMinutes: x.travel,
    cost: x.cost,
  }));
  return {
    planId: r.plan_id,
    shareCode: r.share_code,
    sender: {
      id: r.sender_id,
      displayName: r.sender_name,
      avatarUrl: picture(r.sender_avatar),
    },
    isMine: r.sender_id === me,
    title: r.title,
    body: r.body ?? r.title,
    sentAt: r.sent_at,
    startsAt: r.starts_at,
    stopId: stops[0]?.id ?? null,
    location: stops[0]?.location ?? null,
    stops,
    budgetMax: r.budget_max,
    status: r.status,
    myAnswer: r.my_answer,
    inCount: r.in_count,
    open: r.open,
    isMessage: r.is_message,
    isClose: r.is_close,
    canOpen: r.can_open,
    audience: r.audience,
  };
};

const NOTE_COLUMNS = 'user_id, kind, body, place_id, created_at, expires_at';
type NoteRow = {
  user_id: string;
  kind: NoteKind;
  body: string;
  place_id: string | null;
  created_at: string;
  expires_at: string;
};
const NOTES_OFF = 'Notes are not switched on yet. Try again soon.';
/**
 * The website can ship before migration 20261222000006 reaches a project: a missing table then
 * reads as "no notes" instead of an error on every screen that shows them.
 */
const notesMissing = (e: PostgrestError | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01');
type CollabHead = { version: number; visibility: PlanVisibility; participants_can_edit: boolean };
type StopExtraRow = {
  id: string;
  duration_minutes: number | null;
  cost_per_person: number | string | null;
  cost_unverified: boolean;
  alternatives: unknown;
  listing_id: string | null;
  origin: StopExtra['origin'];
  provider: string | null;
  provider_place_id: string | null;
};
const AVATAR_OFF = 'Profile pictures are not switched on yet. Try again soon.';
const EDIT_OFF = 'Editing plans together is not switched on yet. Try again soon.';
const SAVED_OFF = 'Collections are not switched on yet. Try again soon.';
/** Before migration 20261223000001 reaches a project, collections read as "not yet". */
const savedMissing = (e: PostgrestError | null) =>
  !!e && ['PGRST202', 'PGRST205', 'PGRST200', '42P01', '42883'].includes(e.code);
const mapNote = (r: NoteRow): StatusNote => ({
  userId: r.user_id,
  kind: r.kind,
  body: r.body,
  placeId: r.place_id,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});

type ReviewRow = Omit<PlaceReview, 'friendId'> & { friend_id: string | null };
type DraftRow = {
  id: string;
  updated_at: string;
  plan_draft_items: { place_id: string | null; opportunity_id: string | null; added_at: string }[];
};
type FactRow = {
  place_id: string | null;
  opportunity_id: string | null;
  common: boolean | null;
  opened_on: string | null;
  why: string | null;
  source_url: string | null;
  hidden_gem: boolean;
  checked_on: string | null;
};
const placeArgs = (p: PlaceRef) =>
  'placeId' in p
    ? { p_place: p.placeId, p_google: null }
    : { p_place: null, p_google: p.googlePlaceId };

const wordsArgs = (planId: string, w: PublicWords) => ({
  p_plan: planId,
  p_title: w.title.trim() || null,
  p_note: w.note.trim() || null,
  p_vibe: w.vibe,
});

export function createSupabaseBackend(config: { url: string; anonKey: string }): Backend {
  const isServer = Platform.OS === 'web' && typeof window === 'undefined';
  const sb: SupabaseClient = createClient(config.url, config.anonKey, {
    auth: {
      storage: isServer ? undefined : supabaseAuthStorage,
      persistSession: !isServer,
      autoRefreshToken: !isServer,
      // On the website, a sign-in link from the email lands here with the session in the
      // address; read it. The phone apps never receive one this way.
      detectSessionInUrl: Platform.OS === 'web' && !isServer,
    },
  });

  // Supabase's recommended pattern for React Native: refresh tokens only in the foreground.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void sb.auth.startAutoRefresh();
      else void sb.auth.stopAutoRefresh();
    });
  }

  const storageBase = `${config.url}/storage/v1/object/public`;
  const listingImageUrl = (path: string) => `${storageBase}/listing-images/${path}`;
  const photoUrl = (path: string | null) => (path ? `${storageBase}/place-photos/${path}` : null);
  const toPlace = (r: PlaceRow): Place =>
    placeFromRow(r, storageBase, (code) => stationName.get(code) ?? null);
  // Active places, or one place by id. Asks for kind and website, and drops them if this
  // database has not had migration 20261223000003 yet.
  let exploreRpc = true;
  let placeExtras = true;
  // weather: added by migration 20261224000001 (ADR-054).
  let placeWeather = true;
  let placeNiche = true;
  const placeCols = () =>
    (placeExtras ? PLACE_COLUMNS + PLACE_EXTRA_COLUMNS : PLACE_COLUMNS) +
    (placeWeather ? ', weather' : '') +
    (placeNiche ? ', niche, price_known, source' : '');
  function dropMissingPlaceColumn(message: string): boolean {
    if (placeNiche && /\b(niche|price_known|source)\b/.test(message)) return !(placeNiche = false);
    if (placeWeather && /\bweather\b/.test(message)) return !(placeWeather = false);
    if (placeExtras && /\b(kind|website)\b/.test(message)) return !(placeExtras = false);
    return false;
  }
  const OPEN_COLUMNS =
    'id, name, category, kinds, address, lat, lng, website, confidence, checked_on, niche, pin_doubted, spot_ok, closed, closed_why, closes_on';
  const openTable = () => sb.from('open_places').select(OPEN_COLUMNS);
  type OpenQuery = ReturnType<typeof openTable>;
  /** Open data, or nothing at all before migration 20270104000001 lets the app read it. */
  async function openRows(
    ask: (q: OpenQuery) => PromiseLike<unknown>,
    withClosed = false,
  ): Promise<OpenRow[]> {
    const { data, error } = (await ask(openTable())) as { data: OpenRow[] | null; error: unknown };
    // A closed one keeps its own page, for whoever saved a link to it, and is on no list.
    return error
      ? []
      : (data ?? []).filter((r) => withClosed || (r.closed !== 'closed' && !hasShut(r)));
  }
  let photosAsked: Promise<void> | null = null;
  /** Linked photos for open places, asked for once. None, before migration 20270112000001. */
  function openPhotosReady(): Promise<void> {
    photosAsked ??= (async () => {
      for (let from = 0; from < 10_000; from += 1000) {
        const { data, error } = await sb
          .from('open_place_photos')
          .select(
            'open_place_id, photo_url, thumb_url, photo_source, photo_attribution, other_branch',
          )
          .eq('is_primary', true)
          .order('open_place_id')
          .range(from, from + 999);
        if (error) return;
        setOpenPhotos((data ?? []) as OpenPhoto[]);
        if ((data ?? []).length < 1000) return;
      }
    })().catch(() => {
      photosAsked = null;
    });
    return photosAsked;
  }
  /** Every venue in a niche: Explore sorts them on the device, so what someone likes stays there. */
  async function coolOpenRows(): Promise<OpenRow[]> {
    const out: OpenRow[] = [];
    for (let from = 0; from < 6000; from += 1000) {
      const page = await openRows((q) =>
        q
          .not('niche', 'is', null)
          .gte('confidence', 0.8)
          .order('id')
          .range(from, from + 999),
      );
      out.push(...page);
      if (page.length < 1000) break;
    }
    return out;
  }
  async function placeRows(id?: string, ids?: string[]): Promise<PlaceRow[]> {
    for (;;) {
      const base = sb.from('places').select(placeCols());
      const { data, error } = await (id
        ? base.eq('id', id).limit(1)
        : ids
          ? base.in('id', ids)
          : base.eq('status', 'active').order('name'));
      if (!error) return data as unknown as PlaceRow[];
      if (dropMissingPlaceColumn(error.message)) continue;
      fail(error);
    }
  }
  /** Uploaded pictures are stored as 'avatars/<user>/<file>'; anything else is used as given. */
  const avatarUrl = (raw: string | null): string | null =>
    raw?.startsWith('avatars/')
      ? sb.storage.from('avatars').getPublicUrl(raw.slice('avatars/'.length)).data.publicUrl
      : raw;
  /** Puts a drawn face, or nothing, where the picture was, and deletes the photo it replaces. */
  const swapAvatar = async (next: string | null) => {
    const id = await uid();
    const before = must(
      await sb.from('profiles').select('avatar_url').eq('id', id).maybeSingle(),
    ) as { avatar_url: string | null } | null;
    must(await sb.from('profiles').update({ avatar_url: next }).eq('id', id));
    const old = before?.avatar_url;
    if (old?.startsWith(`avatars/${id}/`))
      await sb.storage.from('avatars').remove([old.slice('avatars/'.length)]);
  };
  const toPerson = (r: PersonRow): Person => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: avatarUrl(r.avatar_url),
  });
  const toProfile = (r: ProfileRow, ageBand: AgeBand | null): Profile => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: avatarUrl(r.avatar_url),
    heartsVisibility: r.hearts_visibility,
    listingVisibility: r.listing_visibility,
    interests: r.interests ?? [],
    customInterests: r.custom_interests ?? [],
    ageBand,
  });
  const PROFILE_COLUMNS =
    'id, username, display_name, avatar_url, hearts_visibility, listing_visibility, interests, custom_interests';
  const myAgeBand = async () => (must(await sb.rpc('my_age_band')) as AgeBand | null) ?? null;

  /** Roles, version and stop details; defaults where migration 20261224000001 is not applied. */
  async function planCollab(
    planId: string,
    creatorId: string,
    me: string,
    status: PlanStatus,
  ): Promise<PlanCollab> {
    const [head, voters, extras] = await Promise.all([
      sb
        .from('plans')
        .select('version, visibility, participants_can_edit')
        .eq('id', planId)
        .maybeSingle(),
      sb
        .from('plan_voters')
        .select('user_id, role')
        .eq('plan_id', planId)
        .not('user_id', 'is', null),
      sb
        .from('plan_stops')
        .select(
          'id, duration_minutes, cost_per_person, cost_unverified, alternatives, listing_id, origin, provider, provider_place_id',
        )
        .eq('plan_id', planId),
    ]);
    const roles: Record<string, PlanRole> = {};
    if (!voters.error) {
      for (const v of voters.data as { user_id: string; role: PlanRole | undefined }[]) {
        roles[v.user_id] = v.role ?? 'participant';
      }
    }
    roles[creatorId] = 'creator';
    const h = head.error ? null : (head.data as CollabHead | null);
    const myRole = roles[me] ?? 'viewer';
    const participantsCanEdit = h?.participants_can_edit ?? false;
    const stopExtras: Record<string, StopExtra> = {};
    if (!extras.error) {
      for (const r of extras.data as StopExtraRow[]) {
        stopExtras[r.id] = {
          durationMinutes: r.duration_minutes,
          costPerPerson: r.cost_per_person == null ? null : Number(r.cost_per_person),
          costUnverified: r.cost_unverified,
          alternatives: Array.isArray(r.alternatives)
            ? r.alternatives.filter((x): x is string => typeof x === 'string')
            : [],
          listingId: r.listing_id,
          origin: r.origin,
          googlePlaceId: r.provider === 'google_places' ? r.provider_place_id : null,
        };
      }
    }
    return {
      version: h?.version ?? null,
      myRole,
      // Without versions there is no safe way to save edits, so editing waits for the migration.
      canEdit: !!h && canEditPlan(myRole, participantsCanEdit, status),
      visibility: h?.visibility ?? 'private',
      participantsCanEdit,
      roles,
      stopExtras,
    };
  }

  /** A guest has used up what guests may ask of the server: only then does the device take over. */
  async function guestSpent(error: unknown): Promise<boolean> {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status !== 429) return false;
    const guest = !(await sb.auth.getSession()).data.session;
    if (guest) useGuest.setState({ spent: true });
    return guest;
  }

  async function uid(): Promise<string> {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new UserFacingError('Please sign in again');
    return id;
  }

  async function invoke<T>(name: string, body: unknown): Promise<T> {
    const { data, error } = await sb.functions.invoke(name, { body: body as object });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
        if (payload?.error) throw new UserFacingError(payload.error);
      }
      throw new UserFacingError('Could not reach the server. Check your connection and try again.');
    }
    return data as T;
  }

  /** A function that is not deployed (404) or not reachable: the device can do the work. */
  const notDeployed = (error: unknown) =>
    !(error instanceof FunctionsHttpError) || error.context.status === 404;
  async function functionError(error: unknown, fallback: string): Promise<UserFacingError> {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
      if (payload?.error) return new UserFacingError(payload.error);
    }
    return new UserFacingError(`${fallback} Try again.`);
  }

  const toSession = (s: { user: { id: string; email?: string | null } } | null): Session | null =>
    s ? { userId: s.user.id, email: s.user.email ?? null } : null;

  /** Plan actions are keyed by share code (the same path guests use). */
  async function shareCodeOf(planId: string): Promise<string> {
    const row = must(
      await sb.from('plans').select('share_code').eq('id', planId).maybeSingle(),
    ) as { share_code: string } | null;
    if (!row) throw new UserFacingError('Plan not found');
    return row.share_code;
  }

  /** For the planner on this device. Signed out, there is nothing hidden. */
  const hiddenNow = () => backend.hidden.list().catch(() => []);
  const backend: Backend = {
    mode: 'supabase',

    auth: {
      async getSession() {
        const { data } = await sb.auth.getSession();
        return toSession(data.session);
      },
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((_event, session) => cb(toSession(session)));
        return () => data.subscription.unsubscribe();
      },
      async sendCode(email) {
        const { error } = await sb.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            // Sign-in links return to the site the person is using (production or a preview).
            ...(Platform.OS === 'web' && typeof window !== 'undefined'
              ? { emailRedirectTo: window.location.origin }
              : {}),
          },
        });
        if (error) {
          throw new UserFacingError(
            error.status === 429
              ? 'Too many codes requested. Wait a minute and try again.'
              : 'Could not send the code. Check the email address.',
          );
        }
      },
      async signInWithGoogle() {
        if (Platform.OS !== 'web' || typeof window === 'undefined')
          throw new UserFacingError('Google sign-in is only on the website for now');
        const { error } = await sb.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        });
        if (error) throw new UserFacingError('Could not reach Google. Try again.');
      },
      async signInWithGoogleIdToken(token, nonce) {
        const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce });
        if (error) throw new UserFacingError('Google sign-in did not work. Try again.');
      },
      async verifyCode(email, code) {
        const { data, error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error || !data.session) throw new UserFacingError('That code did not work. Try again.');
        return toSession(data.session)!;
      },
      async signOut() {
        await sb.auth.signOut();
      },
      async deleteAccount() {
        await invoke('delete-account', {});
        await sb.auth.signOut({ scope: 'local' });
      },
    },

    profiles: {
      async setAvatar(localUri) {
        const id = await uid();
        const bytes = await (await fetch(localUri)).arrayBuffer();
        if (bytes.byteLength > 5 * 1024 * 1024)
          throw new UserFacingError('That photo is over 5 MB. Choose a smaller one.');
        const path = `${id}/${Date.now().toString(36)}.jpg`;
        const up = await sb.storage
          .from('avatars')
          .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (up.error) {
          if (/bucket not found/i.test(up.error.message)) throw new UserFacingError(AVATAR_OFF);
          fail(up.error, 'Could not upload the photo');
        }
        const before = must(
          await sb.from('profiles').select('avatar_url').eq('id', id).maybeSingle(),
        ) as { avatar_url: string | null } | null;
        const saved = await sb
          .from('profiles')
          .update({ avatar_url: `avatars/${path}` })
          .eq('id', id);
        if (saved.error) {
          await sb.storage.from('avatars').remove([path]);
          fail(saved.error);
        }
        const old = before?.avatar_url;
        if (old?.startsWith(`avatars/${id}/`)) {
          await sb.storage.from('avatars').remove([old.slice('avatars/'.length)]);
        }
        const me = await this.me();
        if (!me) throw new Error('Profile not found');
        return me;
      },
      async setFace(code) {
        await swapAvatar(code);
        return (await this.me())!;
      },
      async removeAvatar() {
        await swapAvatar(null);
        return (await this.me())!;
      },
      async me() {
        const id = await uid();
        const [res, band] = await Promise.all([
          sb.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle(),
          myAgeBand(),
        ]);
        const row = must(res) as ProfileRow | null;
        return row ? toProfile(row, band) : null;
      },
      async create({ username, displayName, birthYear, gender, homeArea }) {
        must(
          await sb.rpc('create_my_profile', {
            p_username: username,
            p_display_name: displayName,
            p_birth_year: birthYear,
            p_gender: gender,
            p_area: homeArea,
          }),
        );
        const me = await this.me();
        if (!me) throw new Error('Profile not found');
        return me;
      },
      async basics() {
        const row = must(
          await sb
            .from('profile_private')
            .select('birth_year, gender, home_area, under18_until')
            .eq('user_id', await uid())
            .maybeSingle(),
        ) as {
          birth_year: number | null;
          gender: Gender | null;
          home_area: string | null;
          under18_until: number | null;
        } | null;
        return row
          ? {
              birthYear: row.birth_year,
              gender: row.gender,
              homeArea: row.home_area,
              under18Until: row.under18_until,
            }
          : null;
      },
      async setBasics(b) {
        must(
          await sb.rpc('set_my_basics', {
            p_birth_year: b.birthYear,
            p_gender: b.gender,
            p_area: b.homeArea,
          }),
        );
        const me = await this.me();
        if (!me) throw new Error('Profile not found');
        return me;
      },
      async update(patch) {
        const id = await uid();
        const row = must(
          await sb
            .from('profiles')
            .update({
              ...(patch.displayName !== undefined && { display_name: patch.displayName }),
              ...(patch.heartsVisibility !== undefined && {
                hearts_visibility: patch.heartsVisibility,
              }),
              ...(patch.listingVisibility !== undefined && {
                listing_visibility: patch.listingVisibility,
              }),
              ...(patch.interests !== undefined && { interests: patch.interests }),
              ...(patch.customInterests !== undefined && {
                custom_interests: patch.customInterests,
              }),
            })
            .eq('id', id)
            .select(PROFILE_COLUMNS)
            .single(),
        ) as ProfileRow;
        return toProfile(row, await myAgeBand());
      },
      async usernameAvailable(username) {
        return must(await sb.rpc('username_available', { p_username: username })) as boolean;
      },
    },

    interests: {
      async catalogue() {
        const res = await sb
          .from('interest_catalogue')
          .select(
            'key, label, section, also, related, kinds, sure_kinds, proof, adults_only, first_order, image_path, image_credit, image_source_url',
          )
          .order('sort_order')
          .limit(1000);
        if (savedMissing(res.error)) return [];
        return (must(res) as InterestRow[]).map((r) => ({
          key: r.key,
          label: r.label,
          group: r.section,
          aka: r.also,
          related: r.related,
          kinds: r.kinds,
          sure: r.sure_kinds,
          proof: r.proof,
          ...(r.adults_only && { adultsOnly: true }),
          ...(r.first_order && { first: r.first_order }),
          ...(r.image_path && {
            image: r.image_path,
            credit: r.image_credit ?? undefined,
            source: r.image_source_url ?? undefined,
          }),
        }));
      },
    },

    hidden: {
      async list() {
        const res = await sb
          .from('not_for_me')
          .select('place_id, opportunity_id, kind, created_at, places(name), opportunities(title)')
          .order('created_at', { ascending: false })
          .limit(1000);
        if (savedMissing(res.error)) return [];
        return (must(res) as unknown as NotForMeRow[]).map((r) =>
          r.place_id
            ? { type: 'place', id: r.place_id, name: r.places?.name ?? 'A place', at: r.created_at }
            : r.opportunity_id
              ? {
                  type: 'event',
                  id: r.opportunity_id,
                  name: r.opportunities?.title ?? 'An event',
                  at: r.created_at,
                }
              : { type: 'kind', id: r.kind!, name: kindLabel(r.kind) ?? r.kind!, at: r.created_at },
        );
      },
      async set(target, on) {
        const column = { place: 'place_id', event: 'opportunity_id', kind: 'kind' }[target.type];
        const res = on
          ? await sb.from('not_for_me').insert({ [column]: target.id } as Record<string, never>)
          : await sb.from('not_for_me').delete().eq(column, target.id);
        // Hiding something twice is the same as once.
        if (res.error?.code !== '23505') must(res);
      },
    },

    places: {
      async list() {
        const [rows, open] = await Promise.all([
          placeRows(),
          coolOpenRows(),
          openPhotosReady(),
          openHoursReady(),
        ]);
        // Places with a photo first, each group still A to Z (sort is stable).
        const ours = rows
          .map((r) => withExtras(toPlace(r)))
          .sort((a, b) => Number(!a.photoUrl) - Number(!b.photoUrl));
        return withOpenPlaces(ours, open);
      },
      async get(id) {
        const [rows] = await Promise.all([placeRows(id), openPhotosReady(), openHoursReady()]);
        const ours = rows[0] ? withExtras(toPlace(rows[0])) : null;
        if (ours && !ours.openData) return ours;
        const open = await openRows((q) => q.eq('id', id).limit(1), true);
        if (ours) {
          // Kept from the open data: what we learnt since about where it is, or that it has gone.
          const now = open[0] ? openToPlace(open[0]) : null;
          return {
            ...ours,
            closed: now?.closed ?? null,
            closesOn: now?.closesOn ?? null,
            pinDoubted: now?.pinDoubted ?? false,
          };
        }
        return open[0] ? openToPlace(open[0]) : null;
      },
      async openIn(b) {
        await Promise.all([openPhotosReady(), openHoursReady()]);
        // A page is a thousand. Close in, every page of the square; far out, only what there is room for.
        const pages = b.north - b.south > 0.05 ? 1 : 8;
        const rows: OpenRow[] = [];
        for (let i = 0; i < pages; i++) {
          const page = await openRows((q) =>
            q
              .gte('lat', b.south)
              .lt('lat', b.north)
              .gte('lng', b.west)
              .lt('lng', b.east)
              .order('confidence', { ascending: false })
              .order('id')
              .range(i * 1000, i * 1000 + 999),
          );
          rows.push(...page);
          if (page.length < 1000) break;
        }
        return rows.filter(aiPlanner.stillThere).map(openToPlace);
      },
      async openOfKinds(kinds, limit = 1000) {
        await Promise.all([openPhotosReady(), openHoursReady()]);
        const rows = await openRows((q) =>
          q
            .overlaps('kinds', [...kinds])
            .order('confidence', { ascending: false })
            .order('id')
            .limit(limit),
        );
        return rows.filter(aiPlanner.stillThere).map(openToPlace);
      },
      async searchOpen(query) {
        await Promise.all([openPhotosReady(), openHoursReady()]);
        // The whole list on the device, the same one the tests read: a question to the database has a
        // limit, and it was the small places near people that fell off the end (ADR-107).
        const rows = await loadOpenPlaces();
        if (rows) return searchOpenRows(rows, query);
        const asked = activityOf(query);
        if (asked) {
          // Three small questions, so one odd pattern can never lose the other answers.
          const { niches, kinds, pattern } = activityQuery(asked.activity);
          // Surest first, and none left out: a search finds here what it finds on the map (ADR-095).
          const sure = (q: OpenQuery) => q.order('confidence', { ascending: false }).limit(400);
          const words = searchWords(query);
          const got = await Promise.all([
            niches.length ? openRows((q) => sure(q.in('niche', niches))) : [],
            kinds.length ? openRows((q) => sure(q.overlaps('kinds', kinds))) : [],
            pattern
              ? openRows((q) => sure(q.filter('search', 'match', pattern.replace(/\\b/g, '\\y'))))
              : [],
            // "Amped trampoline park" is a name as well as a thing to do.
            words.length > 1
              ? openRows((q) =>
                  sure(words.reduce((x, w) => x.ilike('search', `%${w}%`), q)).limit(NAMED),
                )
              : [],
          ]);
          const byId = new Map(got.flat().map((r) => [r.id, r]));
          return [...byId.values()].filter(aiPlanner.stillThere).map(openToPlace);
        }
        const words = searchWords(query);
        if (!words.length) return [];
        const found = await openRows((q) =>
          words
            .reduce((x, w) => x.ilike('search', `%${w}%`), q)
            .order('niche', { nullsFirst: false })
            .order('confidence', { ascending: false })
            .limit(NAMED),
        );
        return found.map(openToPlace);
      },
      async photos(placeId) {
        const { data, error } = await sb
          .from('place_images')
          .select('id, storage_path, credit, source_url, representative')
          .eq('place_id', placeId)
          .order('is_primary', { ascending: false })
          .order('display_order')
          .limit(12);
        if (error) {
          // Before migration 20261223000003 there is no gallery: show the place photo alone.
          if (/place_images/.test(error.message)) return fallbackPhotos(await this.get(placeId));
          fail(error);
        }
        const out = (
          data as {
            id: string;
            storage_path: string;
            credit: string | null;
            source_url: string | null;
            representative: boolean;
          }[]
        )
          .filter((r) => photoShown(r.storage_path, r.representative))
          .map((r) => ({
            id: r.id,
            url: `${storageBase}/place-photos/${r.storage_path}`,
            reportable: r.storage_path.startsWith('community/'),
            thumbUrl: /^(commons|community)\//.test(r.storage_path)
              ? `${storageBase}/place-photos/thumbs/${r.storage_path}`
              : null,
            credit: r.credit,
            sourceUrl: r.source_url,
            representative: r.representative,
          }));
        // Photos of the place itself first; a representative one (labelled) only when there is none.
        const real = out.filter((ph) => !ph.representative);
        if (real.length) return real;
        return out.length ? out.slice(0, 1) : fallbackPhotos(await this.get(placeId));
      },
      async googlePhoto(placeId) {
        const { data, error } = await sb.functions.invoke('place-photo', { body: { id: placeId } });
        return error ? null : (data as { photo: GooglePhoto | null }).photo;
      },
      async googleHours(placeId) {
        const { data, error } = await sb.functions.invoke('place-hours', { body: { id: placeId } });
        return error ? null : (data as { hours: GoogleHours | null }).hours;
      },
      async siteOf({ id, name }) {
        const own = (await this.get(id))?.website;
        if (own) return own;
        const key = chainKey(name);
        const said = chainName(name).replace(/[%_\\]/g, '');
        if (said.length < 3) return null;
        const { data } = await sb
          .from('open_places')
          .select('name, website')
          .ilike('name', `${said}%`)
          .not('website', 'is', null)
          .limit(60);
        const votes = new Map<string, number>();
        for (const r of (data ?? []) as { name: string; website: string }[]) {
          if (key ? chainKey(r.name) !== key : r.name.toLowerCase() !== name.toLowerCase())
            continue;
          try {
            const u = new URL(r.website);
            // A page somebody else runs for one branch is not the business's own site.
            if (!NOT_OWN.test(u.hostname)) votes.set(u.origin, (votes.get(u.origin) ?? 0) + 1);
          } catch {
            // Not an address.
          }
        }
        return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      },
      async googleSite(placeId) {
        const { data, error } = await sb.functions.invoke('place-hours', {
          body: { id: placeId, site: true },
        });
        return error ? null : ((data as { site?: string | null }).site ?? null);
      },
      async myPhotos(placeId) {
        const { data, error } = await sb.rpc('my_place_photos', { p_place: placeId });
        return new Set(error ? [] : (data as string[]));
      },
      async addPhoto(placeId, photo) {
        await uid();
        const path = `community/${crypto.randomUUID()}.jpg`;
        const box = sb.storage.from('place-photos');
        const put = async (at: string, uri: string) => {
          const bytes = await (await fetch(uri)).arrayBuffer();
          const up = await box.upload(at, bytes, { contentType: 'image/jpeg', upsert: false });
          if (up.error) fail(up.error, 'Could not add the photo. You can add 20 a day.');
        };
        await put(path, photo.full);
        try {
          await put(`thumbs/${path}`, photo.thumb);
          must(await sb.rpc('add_place_photo', { p_place: placeId, p_path: path, p_doubt: photo.doubt })); // prettier-ignore
        } catch (e) {
          await box.remove([path, `thumbs/${path}`]);
          throw e;
        }
      },
      async removePhoto(photoId) {
        const path = must(await sb.rpc('remove_place_photo', { p_image: photoId })) as string;
        await sb.storage.from('place-photos').remove([path, `thumbs/${path}`]);
      },
      async reportPhoto(photoId, reason) {
        must(await sb.rpc('report_place_photo', { p_image: photoId, p_reason: reason }));
      },
      async photosToCheck() {
        const [{ data, error }, events] = await Promise.all([
          sb.rpc('admin_photo_reports'),
          sb.rpc('admin_listing_photo_reports'),
        ]);
        if (error) return [];
        const ofEvents: PhotoToCheck[] = (
          (events.data ?? []) as {
            id: string;
            title: string;
            path: string;
            hidden: boolean;
            reasons: PhotoReportReason[];
          }[]
        ).map((r) => ({
          id: r.id,
          of: 'event',
          placeName: r.title,
          path: r.path,
          url: `${storageBase}/listing-images/${r.path}`,
          hidden: r.hidden,
          reasons: r.reasons,
        }));
        const ofPlaces = (
          data as {
            id: string;
            place_name: string;
            storage_path: string;
            hidden: boolean;
            reasons: PhotoReportReason[];
          }[]
        ).map((r) => ({
          id: r.id,
          of: 'place' as const,
          placeName: r.place_name,
          path: r.storage_path,
          url: `${storageBase}/place-photos/${r.storage_path}`,
          hidden: r.hidden,
          reasons: r.reasons,
        }));
        return [...ofEvents, ...ofPlaces];
      },
      async decidePhoto(photo, keep) {
        const event = photo.of === 'event';
        must(
          event
            ? await sb.rpc('admin_listing_photo_decide', { p_listing: photo.id, p_keep: keep })
            : await sb.rpc('admin_photo_decide', { p_image: photo.id, p_keep: keep }),
        );
        // Gone for good, not only out of sight: the picture's own address must stop working too.
        if (!keep && photo.path.startsWith('community/'))
          await sb.storage
            .from(event ? 'listing-images' : 'place-photos')
            .remove([photo.path, `thumbs/${photo.path}`]);
      },
      async myHearts() {
        const id = await uid();
        const rows = must(await sb.from('hearts').select('place_id').eq('user_id', id)) as {
          place_id: string;
        }[];
        return new Set(rows.map((r) => r.place_id));
      },
      async myVisits() {
        const id = await uid();
        const rows = must(
          await sb.from('visits').select('place_id, visited_on').eq('user_id', id),
        ) as { place_id: string; visited_on: string }[];
        return new Map(rows.map((r) => [r.place_id, r.visited_on]));
      },
      async setHeart(placeId, on) {
        const id = await uid();
        if (on) {
          must(
            await sb
              .from('hearts')
              .upsert({ user_id: id, place_id: placeId }, { ignoreDuplicates: true }),
          );
        } else {
          must(await sb.from('hearts').delete().eq('user_id', id).eq('place_id', placeId));
        }
      },
      async setVisited(placeId, on) {
        const id = await uid();
        if (on) {
          must(await sb.from('visits').upsert({ user_id: id, place_id: placeId }));
        } else {
          must(await sb.from('visits').delete().eq('user_id', id).eq('place_id', placeId));
        }
      },
      async answerVisit(input) {
        must(
          await sb.rpc('answer_visit', {
            p_question: input.question,
            p_answer: input.answer,
            p_weekend: input.weekend,
            p_place: 'placeId' in input ? input.placeId : null,
            p_google: 'googlePlaceId' in input ? input.googlePlaceId : null,
          }),
        );
      },
      async peopleSay(ids) {
        const { data: session } = await sb.auth.getSession();
        if (!session.session || !ids.length) return new Map();
        const r = await sb.rpc('people_say', {
          p_places: ids.flatMap((x) => ('placeId' in x ? [x.placeId] : [])),
          p_google: ids.flatMap((x) => ('googlePlaceId' in x ? [x.googlePlaceId] : [])),
        });
        const out = new Map<string, PeopleSay[]>();
        // Not known is a fine answer: the plan simply says nothing about it.
        for (const row of (r.data ?? []) as {
          place_key: string;
          question: PeopleSay['question'];
          weekend: boolean;
          yes: number;
          people: number;
          as_of: string;
        }[]) {
          const id = row.place_key.replace(/^(catalogue|google_places):/, '');
          const { question, weekend, yes, people, as_of: asOf } = row;
          out.set(id, [...(out.get(id) ?? []), { question, weekend, yes, people, asOf }]);
        }
        return out;
      },
      async friendHearts() {
        const id = await uid();
        const rows = must(
          await sb
            .from('hearts')
            .select(`place_id, profile:profiles!inner(${PERSON_COLUMNS})`)
            .neq('user_id', id),
        ) as unknown as { place_id: string; profile: PersonRow }[];
        const out = new Map<string, Person[]>();
        for (const r of rows) {
          const list = out.get(r.place_id) ?? [];
          list.push(toPerson(r.profile));
          out.set(r.place_id, list);
        }
        return out;
      },
      async report(placeId, reason, note) {
        const id = await uid();
        must(
          await sb
            .from('reports')
            .insert({ place_id: placeId, reporter_id: id, reason, note: note || null }),
        );
      },
      async add(p) {
        return must(
          await sb.rpc('add_place', {
            p_name: p.name,
            p_category: p.category,
            p_address: p.address,
            p_postal_code: p.postalCode,
            p_lat: p.lat,
            p_lng: p.lng,
            p_area: p.area,
            p_region: p.region,
            p_price_band: p.priceBand,
          }),
        ) as string;
      },
    },

    ratings: {
      async of(place) {
        const { data: session } = await sb.auth.getSession();
        if (!session.session) return [];
        const res = await sb.rpc('place_reviews', placeArgs(place));
        if (savedMissing(res.error)) return [];
        return (must(res) as ReviewRow[]).map(({ friend_id: friendId, ...r }) => ({
          ...r,
          friendId,
        }));
      },
      async save(place, input) {
        must(
          await sb.rpc('rate_place', {
            p_rating: input.rating,
            p_comment: input.comment,
            p_audience: input.audience,
            ...placeArgs(place),
          }),
        );
      },
      async remove(place) {
        const q = sb
          .from('place_ratings')
          .delete()
          .eq('user_id', await uid());
        must(
          await ('placeId' in place
            ? q.eq('place_id', place.placeId)
            : q.eq('google_place_id', place.googlePlaceId)),
        );
      },
      async report(id, reason) {
        must(await sb.rpc('report_rating', { p_rating: id, p_reason: reason }));
      },
      async muteAuthor(id) {
        must(await sb.rpc('mute_rating_author', { p_rating: id }));
      },
      async clearMutes() {
        return must(await sb.rpc('clear_rating_mutes')) as number;
      },
      async signals() {
        const res = await sb.rpc('place_signals');
        if (savedMissing(res.error)) return new Map();
        return new Map(
          (must(res) as (PlaceSignal & { place_key: string })[]).map((r) => [
            r.place_key,
            {
              average: r.average == null ? null : Number(r.average),
              people: r.people,
              hearts: r.hearts,
            },
          ]),
        );
      },
      async friendsLike() {
        const res = await sb.rpc('friend_ratings');
        const out = new Map<string, string[]>();
        if (savedMissing(res.error)) return out;
        for (const r of must(res) as { place_id: string; friend_id: string }[])
          out.set(r.place_id, [...(out.get(r.place_id) ?? []), r.friend_id]);
        return out;
      },
    },

    finds: {
      async send(f) {
        must(await sb.rpc('send_find', { p: { ...f, postal_code: f.postalCode } }));
      },
      async mine() {
        const res = await sb.rpc('my_finds');
        if (savedMissing(res.error)) return [];
        return (
          must(res) as {
            id: string;
            name: string;
            why: string;
            status: MyFind['status'];
            sent_on: string;
            place_id: string | null;
            opportunity_id: string | null;
          }[]
        ).map((r) => ({
          id: r.id,
          name: r.name,
          why: r.why,
          status: r.status,
          sentOn: r.sent_on,
          placeId: r.place_id,
          listingId: r.opportunity_id,
        }));
      },
      async withdraw(id) {
        must(await sb.rpc('withdraw_find', { p_id: id }));
      },
      async foundBy(t) {
        const res = await sb.rpc('found_by', {
          [t.kind === 'place' ? 'p_place' : 'p_opportunity']: t.id,
        });
        return res.error ? null : (res.data as string | null);
      },
      missing(words) {
        void sb.rpc('note_missing', { p_words: words }).then(
          () => undefined,
          () => undefined,
        );
      },
    },

    publicPlans: {
      async preview(planId, w) {
        const r = await sb.rpc('preview_public_plan', wordsArgs(planId, w));
        return must(r) as PublicPreview;
      },
      async post(planId, w) {
        const r = must(await sb.rpc('post_public_plan', wordsArgs(planId, w))) as {
          status: PublicPlanStatus;
          live_now: boolean;
        };
        return { status: r.status, liveNow: r.live_now };
      },
      async takeDown(id) {
        must(await sb.rpc('take_down_public_plan', { p_id: id }));
      },
      async mine() {
        const rows = must(await sb.rpc('my_public_plans')) as {
          id: string;
          plan_id: string | null;
          status: PublicPlanStatus;
          live_from: string;
          used: number;
          plan: SharedPlan;
        }[];
        return rows.map((r) => ({
          id: r.id,
          planId: r.plan_id,
          status: r.status,
          liveFrom: r.live_from,
          used: r.used,
          plan: r.plan,
        }));
      },
      async feed() {
        return must(await sb.rpc('public_plans_feed')) as SharedPlan[];
      },
      async get(id) {
        return (must(await sb.rpc('public_plans_feed', { p_id: id })) as SharedPlan[])[0] ?? null;
      },
      async heart(id, on) {
        must(await sb.rpc('heart_public_plan', { p_id: id, p_on: on }));
      },
      async used(id) {
        must(await sb.rpc('use_public_plan', { p_id: id }));
      },
      async report(id, reason) {
        must(await sb.rpc('report_public_plan', { p_id: id, p_reason: reason }));
      },
      async queue() {
        return must(await sb.rpc('public_plan_queue')) as PublicPlanCheck[];
      },
      async review(id, keep) {
        must(await sb.rpc('review_public_plan', { p_id: id, p_keep: keep }));
      },
    },
    async stats(key) {
      return must(await sb.rpc('app_stats', { p_key: key })) as AppStats;
    },

    radar: {
      async allowed() {
        const { data } = await sb.auth.getSession();
        const id = data.session?.user.id;
        if (!id) return false;
        const r = await sb.from('admins').select('user_id').eq('user_id', id).maybeSingle();
        return !!r.data;
      },
      async queue() {
        return (must(await sb.rpc('radar_queue')) as RadarDraft[]).map((d) => ({
          ...d,
          photo_url: d.photo_path
            ? `${storageBase}/${d.target === 'place' ? 'place-photos' : 'listing-images'}/${d.photo_path}`
            : d.place_photo
              ? `${storageBase}/place-photos/${d.place_photo}`
              : null,
        }));
      },
      async edit(id, patch) {
        must(await sb.rpc('radar_edit', { p_id: id, p_patch: patch }));
      },
      async approve(id) {
        const r = must(await sb.rpc('radar_approve', { p_id: id })) as {
          place_id: string | null;
          opportunity_id: string | null;
        };
        return r.place_id
          ? { kind: 'place', id: r.place_id }
          : { kind: 'event', id: r.opportunity_id! };
      },
      async skip(id) {
        must(await sb.rpc('radar_skip', { p_id: id }));
      },
      async rechecks() {
        return must(await sb.rpc('radar_rechecks', { p_limit: 10 })) as {
          total: number;
          items: RadarRecheck[];
        };
      },
      async recheck(item, stillTrue) {
        must(
          await sb.rpc('radar_recheck', {
            p_kind: item.kind,
            p_id: item.id,
            p_still_true: stillTrue,
          }),
        );
      },
      async overview() {
        return must(await sb.rpc('radar_overview')) as RadarOverview;
      },
      async setScout(username, on) {
        must(await sb.rpc('radar_set_scout', { p_username: username, p_on: on }));
      },
      async saveSource(source) {
        must(await sb.rpc('radar_save_source', { p: source }));
      },
    },

    drafts: {
      async list() {
        const res = await sb
          .from('plan_drafts')
          .select('id, updated_at, plan_draft_items(place_id, opportunity_id, added_at)')
          .order('updated_at', { ascending: false })
          .limit(20);
        if (savedMissing(res.error)) return [];
        return (must(res) as unknown as DraftRow[]).map((d) => ({
          id: d.id,
          updatedAt: d.updated_at,
          items: [...d.plan_draft_items]
            .sort((a, b) => a.added_at.localeCompare(b.added_at))
            .map((i) =>
              i.place_id
                ? { kind: 'place', id: i.place_id }
                : { kind: 'event', id: i.opportunity_id! },
            ),
        }));
      },
      async create(item) {
        const { id } = must(await sb.from('plan_drafts').insert({}).select('id').single()) as {
          id: string;
        };
        await backend.drafts.set(id, item, true);
        return id;
      },
      async set(draftId, item, on) {
        const column = item.kind === 'place' ? 'place_id' : 'opportunity_id';
        const res = on
          ? await sb
              .from('plan_draft_items')
              .insert({ draft_id: draftId, [column]: item.id } as unknown as Record<string, never>)
          : await sb.from('plan_draft_items').delete().eq('draft_id', draftId).eq(column, item.id);
        // Adding something twice is the same as once.
        if (res.error?.code !== '23505') must(res);
      },
      async remove(draftId) {
        must(await sb.from('plan_drafts').delete().eq('id', draftId));
      },
    },

    friends: {
      async close() {
        const r = await sb.from('close_friends').select('friend_id');
        return (must(r) as { friend_id: string }[]).map((x) => x.friend_id);
      },
      async setClose(userId, on) {
        if (on) {
          const r = await sb.from('close_friends').insert({ friend_id: userId });
          // Already on the list is what was asked for.
          if (r.error && r.error.code !== '23505') fail(r.error);
        } else must(await sb.from('close_friends').delete().eq('friend_id', userId));
      },
      async overview() {
        const me = await uid();
        // Waiting requests show only a name and picture, from a function that returns nothing else.
        const [res, waitingRes] = await Promise.all([
          sb
            .from('friendships')
            .select(
              `requester_id, addressee_id, status,
               requester:profiles!friendships_requester_id_fkey(${PERSON_COLUMNS}),
               addressee:profiles!friendships_addressee_id_fkey(${PERSON_COLUMNS})`,
            )
            .neq('status', 'blocked'),
          sb.rpc('request_people'),
        ]);
        const waiting = new Map((must(waitingRes) as PersonRow[]).map((p) => [p.id, p] as const));
        const rows = must(res) as unknown as {
          requester_id: string;
          addressee_id: string;
          status: 'pending' | 'accepted';
          requester: PersonRow | null;
          addressee: PersonRow | null;
        }[];
        const out = { friends: [] as Person[], incoming: [] as Person[], outgoing: [] as Person[] };
        for (const r of rows) {
          const mine = r.requester_id === me;
          const other =
            (mine ? r.addressee : r.requester) ??
            waiting.get(mine ? r.addressee_id : r.requester_id);
          if (!other) continue;
          const person = toPerson(other);
          if (r.status === 'accepted') out.friends.push(person);
          else if (mine) out.outgoing.push(person);
          else out.incoming.push(person);
        }
        out.friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
        return out;
      },
      async search(username) {
        const rows = must(
          await sb.rpc('search_profiles', { p_username: username }),
        ) as (PersonRow & {
          relation: Relation;
        })[];
        const r = rows[0];
        return r ? { ...toPerson(r), relation: r.relation } : null;
      },
      async request(userId) {
        return must(await sb.rpc('send_friend_request', { p_target: userId })) as Relation;
      },
      async respond(userId, accept) {
        must(await sb.rpc('respond_friend_request', { p_requester: userId, p_accept: accept }));
      },
      async remove(userId) {
        must(await sb.rpc('remove_friend', { p_other: userId }));
      },
      async block(userId) {
        must(await sb.rpc('block_user', { p_target: userId }));
      },
      async unblock(userId) {
        must(await sb.rpc('unblock_user', { p_target: userId }));
      },
      async blocked() {
        const rows = must(await sb.rpc('list_blocked')) as Omit<PersonRow, 'avatar_url'>[];
        return rows.map((r) => toPerson({ ...r, avatar_url: null }));
      },
      async report(userId, reason, note) {
        must(
          await sb.rpc('report_user', {
            p_user: userId,
            p_reason: reason,
            p_note: note?.trim() || null,
          }),
        );
      },
    },

    groups: {
      async list() {
        const me = await uid();
        const rows = must(
          await sb
            .from('groups')
            .select(
              `id, name, owner_id,
               owner:profiles!groups_owner_id_fkey(${PERSON_COLUMNS}),
               group_members(profile:profiles(${PERSON_COLUMNS}))`,
            )
            .order('created_at'),
        ) as unknown as {
          id: string;
          name: string;
          owner_id: string;
          owner: PersonRow | null;
          group_members: { profile: PersonRow | null }[];
        }[];
        return rows.map((g): Group => ({
          id: g.id,
          name: g.name,
          ownerId: g.owner_id,
          isOwner: g.owner_id === me,
          members: [
            ...(g.owner ? [toPerson(g.owner)] : []),
            ...g.group_members.flatMap((m) => (m.profile ? [toPerson(m.profile)] : [])),
          ],
        }));
      },
      async create(name, memberIds) {
        const me = await uid();
        const g = must(
          await sb.from('groups').insert({ owner_id: me, name }).select('id, name').single(),
        ) as { id: string; name: string };
        if (memberIds.length) {
          must(
            await sb
              .from('group_members')
              .insert(memberIds.map((user_id) => ({ group_id: g.id, user_id }))),
          );
        }
        return { id: g.id, name: g.name, ownerId: me, isOwner: true, members: [] };
      },
      async update(id, { name, memberIds }) {
        const me = await uid();
        must(await sb.from('groups').update({ name }).eq('id', id));
        const current = must(
          await sb.from('group_members').select('user_id').eq('group_id', id),
        ) as { user_id: string }[];
        const have = new Set(current.map((m) => m.user_id));
        const want = new Set(memberIds.filter((m) => m !== me));
        const remove = [...have].filter((m) => !want.has(m));
        const add = [...want].filter((m) => !have.has(m));
        if (remove.length) {
          must(await sb.from('group_members').delete().eq('group_id', id).in('user_id', remove));
        }
        if (add.length) {
          must(
            await sb
              .from('group_members')
              .insert(add.map((user_id) => ({ group_id: id, user_id }))),
          );
        }
      },
      async remove(id) {
        must(await sb.from('groups').delete().eq('id', id));
      },
      async leave(id) {
        const me = await uid();
        must(await sb.from('group_members').delete().eq('group_id', id).eq('user_id', me));
      },
      async listings(groupId) {
        const me = await uid();
        const rows = must(
          await sb
            .from('group_listings')
            .select(
              'opportunity_id, note, created_at, added_by, adder:profiles!group_listings_added_by_fkey(id, display_name, avatar_url)',
            )
            .eq('group_id', groupId)
            .order('created_at', { ascending: false }),
        ) as unknown as {
          opportunity_id: string;
          note: string | null;
          created_at: string;
          added_by: string | null;
          adder: { id: string; display_name: string; avatar_url: string | null } | null;
        }[];
        return rows.map((r): GroupListing => ({
          listingId: r.opportunity_id,
          addedBy: r.adder
            ? {
                id: r.adder.id,
                displayName: r.adder.display_name,
                avatarUrl: avatarUrl(r.adder.avatar_url),
              }
            : null,
          addedByMe: r.added_by === me,
          note: r.note,
          createdAt: r.created_at,
        }));
      },
      async shareListing(groupId, listingId, note) {
        const me = await uid();
        const { error } = await sb.from('group_listings').insert({
          group_id: groupId,
          opportunity_id: listingId,
          added_by: me,
          note: note?.trim() ? note.trim().slice(0, MAX_GROUP_LISTING_NOTE) : null,
        });
        // Already on the list: nothing to do.
        if (error && error.code !== '23505') fail(error);
      },
      async unshareListing(groupId, listingId) {
        must(
          await sb
            .from('group_listings')
            .delete()
            .eq('group_id', groupId)
            .eq('opportunity_id', listingId),
        );
      },
    },

    plans: {
      async list() {
        const me = await uid();
        // The kind and archive columns arrive with migration 20261223000002; ask without them until then.
        const run = (planExtras: boolean) =>
          sb
            .from('plans')
            .select(
              `id, title, share_code, starts_at, vote_deadline, status, creator_id, created_at, group_id,
               ${planExtras ? 'kind, archived_at,' : ''}
               plan_stops(name, position, place_id),
               plan_invitees(user_id),
               plan_voters(user_id, plan_responses(value, created_at))`,
            )
            .order('created_at', { ascending: false })
            .limit(100);
        let res = await run(true);
        if (res.error && /kind|archived_at/.test(res.error.message)) res = await run(false);
        const all = must(res) as unknown as {
          group_id: string | null;
          kind?: PlanKind;
          archived_at?: string | null;
          plan_invitees: { user_id: string }[];
          id: string;
          title: string;
          share_code: string;
          starts_at: string | null;
          vote_deadline: string | null;
          status: PlanListItem['status'];
          creator_id: string;
          created_at: string;
          plan_stops: { name: string; position: number; place_id: string | null }[];
          plan_voters: {
            user_id: string | null;
            plan_responses: { value: ResponseValue; created_at: string } | null;
          }[];
        }[];
        // Row security also lets friends read plans shared with friends (ADR-056); the list is
        // only plans you are in (founder request 2026-12-18): yours, invited, answered, or your group's.
        const [memberOf, owned] = await Promise.all([
          sb.from('group_members').select('group_id').eq('user_id', me),
          sb.from('groups').select('id').eq('owner_id', me),
        ]);
        const myGroups = new Set([
          ...((memberOf.data ?? []) as { group_id: string }[]).map((g) => g.group_id),
          ...((owned.data ?? []) as { id: string }[]).map((g) => g.id),
        ]);
        const rows = all.filter(
          (p) =>
            p.creator_id === me ||
            p.plan_invitees.some((i) => i.user_id === me) ||
            p.plan_voters.some((v) => v.user_id === me) ||
            (p.group_id != null && myGroups.has(p.group_id)),
        );
        const hostIds = [...new Set(rows.map((p) => p.creator_id).filter((id) => id !== me))];
        const hosts = new Map(
          (hostIds.length
            ? (((await sb.from('profiles').select(PERSON_COLUMNS).in('id', hostIds)).data ??
                []) as PersonRow[])
            : []
          ).map((r) => [r.id, toPerson(r)]),
        );
        return rows.map((p) => {
          const stops = [...p.plan_stops].sort((a, b) => a.position - b.position);
          const answers = p.plan_voters.filter((v) => v.plan_responses);
          const yes = answers.filter((v) => v.plan_responses!.value === 'yes');
          const count = (value: ResponseValue) =>
            answers.filter((v) => v.plan_responses!.value === value).length;
          const people = new Set<string>([p.creator_id]);
          for (const i of p.plan_invitees ?? []) people.add(i.user_id);
          for (const v of p.plan_voters) if (v.user_id) people.add(v.user_id);
          return {
            id: p.id,
            title: p.title,
            kind: p.kind ?? 'scheduled',
            archivedAt: p.archived_at ?? null,
            interestedCount: count('interested'),
            maybeCount: count('maybe'),
            noCount: count('no'),
            peopleCount: people.size + p.plan_voters.filter((v) => !v.user_id).length,
            shareCode: p.share_code,
            startsAt: p.starts_at,
            voteDeadline: p.vote_deadline,
            status: p.status,
            isCreator: p.creator_id === me,
            createdAt: p.created_at,
            stopCount: stops.length,
            firstStopName: stops[0]?.name ?? null,
            coverPlaceId: stops.find((x) => x.place_id)?.place_id ?? null,
            host: p.creator_id === me ? null : (hosts.get(p.creator_id) ?? null),
            yesCount: yes.length,
            myResponse: answers.find((v) => v.user_id === me)?.plan_responses?.value ?? null,
            yesTimes: yes.map((v) => v.plan_responses!.created_at).sort(),
          };
        });
      },
      async get(id) {
        const me = await uid();
        const [res, timeline] = await Promise.all([
          sb
            .from('plans')
            .select(
              `id, creator_id, guest_list_mode,
               plan_nominations(nominee_id, nominated_by, status,
                 nomination_votes(voter_id, approve)),
               group:groups(name)`,
            )
            .eq('id', id)
            .maybeSingle(),
          sb.rpc('get_plan_timeline', { p_plan: id }),
        ]);
        const p = must(res) as unknown as {
          id: string;
          creator_id: string;
          guest_list_mode: 'creator' | 'vote';
          plan_nominations: {
            nominee_id: string;
            nominated_by: string | null;
            status: NominationStatus;
            nomination_votes: { voter_id: string; approve: boolean }[];
          }[];
          group: { name: string } | null;
        } | null;
        const raw = must(timeline) as RawTimeline | null;
        if (!p || !raw) return null;
        const members = (must(await sb.rpc('plan_people', { p_plan: id })) as PersonRow[]).map(
          toPerson,
        );
        const ids = [
          ...new Set(
            p.plan_nominations.flatMap((n) => [n.nominee_id, n.nominated_by ?? '']).filter(Boolean),
          ),
        ];
        const people = new Map(
          (ids.length
            ? (must(await sb.from('profiles').select(PERSON_COLUMNS).in('id', ids)) as PersonRow[])
            : []
          ).map((r) => [r.id, toPerson(r)]),
        );
        const others = (nominee: string) => members.filter((m) => m.id !== nominee).length;
        const nominations = p.plan_nominations.flatMap((n): Nomination[] => {
          const nominee = people.get(n.nominee_id);
          if (!nominee) return [];
          const mine = n.nomination_votes.find((v) => v.voter_id === me);
          return [
            {
              nominee,
              nominatedByName: people.get(n.nominated_by ?? '')?.displayName ?? 'Former member',
              status: n.status,
              yes: n.nomination_votes.filter((v) => v.approve).length,
              no: n.nomination_votes.filter((v) => !v.approve).length,
              needed: Math.floor(others(n.nominee_id) / 2) + 1,
              myVote: mine ? mine.approve : null,
            },
          ];
        });
        const timelineView = mapTimeline(raw, photoUrl);
        return {
          ...timelineView,
          id: p.id,
          creatorId: p.creator_id,
          isCreator: p.creator_id === me,
          groupName: p.group?.name ?? null,
          guestListMode: p.guest_list_mode,
          members,
          nominations,
          collab: await planCollab(id, p.creator_id, me, timelineView.status),
        };
      },
      async create(input) {
        const kind = input.kind ?? 'scheduled';
        const choices = input.choices ?? [];
        // Checked against the same schema the database enforces, then created through the RPC
        // as the signed-in person (the create-plan edge function does the same for older apps).
        const parsed = createPlanSchema.parse({
          title: input.title,
          vote_deadline: input.voteDeadline,
          budget_max: input.budgetMax,
          group_id: input.groupId,
          invitee_ids: input.inviteeIds,
          stops: input.stops.map(stopToJson),
          guest_list_mode: input.guestListMode ?? 'creator',
          kind,
          choices: choices.map((c) => ({ label: c.label, place_id: c.placeId })),
        });
        const base = {
          p_title: parsed.title,
          p_vote_deadline: parsed.vote_deadline,
          p_budget_max: parsed.budget_max,
          p_group_id: parsed.group_id,
          p_invitee_ids: parsed.invitee_ids,
          p_stops: parsed.stops,
          p_guest_list_mode: parsed.guest_list_mode,
        };
        // A plain scheduled plan works before and after migration 20261223000002.
        const extended = kind !== 'scheduled' || choices.length > 0;
        const rows = must(
          await sb.rpc(
            'create_timeline_plan',
            extended ? { ...base, p_kind: kind, p_choices: parsed.choices } : base,
          ),
        ) as { id: string; share_code: string }[];
        const row = rows[0];
        if (!row) throw new Error('Could not create the plan');
        return { id: row.id, shareCode: row.share_code };
      },
      async ask(input) {
        const rows = must(
          await sb.rpc('send_plan_message', {
            p_body: input.body,
            p_audience: input.audience,
            p_starts_at: input.startsAt,
            p_location: input.location ? locationToJson(input.location) : null,
            p_people: input.audience === 'picked' ? (input.people ?? []) : [],
            p_group: input.audience === 'group' ? (input.groupId ?? null) : null,
          }),
        ) as { id: string; share_code: string }[];
        const row = rows[0];
        if (!row) throw new Error('Could not send it');
        return { id: row.id, shareCode: row.share_code };
      },
      async stories() {
        const me = await uid();
        const rows = must(await sb.rpc('plan_stories')) as CardRow[];
        return rows.map((r) => toCard(r, me, avatarUrl));
      },
      async answerAsk(planId, value) {
        must(await sb.rpc('answer_plan_message', { p_plan: planId, p_value: value }));
      },
      async archive(planId, archived) {
        must(await sb.rpc('archive_plan', { p_plan: planId, p_archived: archived }));
      },
      async setDeadline(planId, deadline) {
        must(await sb.rpc('set_plan_deadline', { p_plan: planId, p_deadline: deadline }));
      },
      async voteChoice(_planId, choiceId, on) {
        must(await sb.rpc('vote_plan_choice', { p_choice: choiceId, p_on: on }));
      },
      async saveGenerated(planId, plan, original) {
        const head = await sb.from('plans').select('version').eq('id', planId).maybeSingle();
        if (head.error && savedMissing(head.error)) return false;
        if (head.error?.code === '42703') return false;
        const version = must(head)?.version as number | undefined;
        if (version == null) return false;
        const items = plan.items.map((it) => ({
          name: it.name,
          place_id: it.venueKind === 'place' ? it.venueId : null,
          listing_id: it.venueKind === 'event' ? it.venueId : null,
          starts_at: itemStartsAt(plan.date, it.start),
          duration_minutes: it.durationMinutes,
          travel_minutes: it.travelToNextMinutes,
          cost_per_person: it.costPerPerson.min,
          cost_unverified: !it.costPerPerson.verified,
          alternatives: it.alternatives,
          origin: plan.generatedBy === 'model' ? 'ai' : 'ranker',
        }));
        const r = await sb.rpc('save_plan_itinerary', {
          p_plan: planId,
          p_expected_version: version,
          p_items: items,
          p_snapshot: original,
        });
        if (r.error && savedMissing(r.error)) return false;
        must(r);
        return true;
      },
      async friends() {
        const r = await sb.rpc('friends_plans', { p_limit: 30 });
        if (r.error && savedMissing(r.error)) return [];
        type Row = {
          id: string;
          title: string;
          starts_at: string | null;
          creator_id: string;
          creator_name: string;
          creator_avatar: string | null;
          stops: { name: string; place_id: string | null }[];
          participants: number;
          created_at: string;
        };
        return (must(r) as Row[]).map((p) => ({
          id: p.id,
          title: p.title,
          startsAt: p.starts_at,
          createdAt: p.created_at,
          creator: {
            id: p.creator_id,
            displayName: p.creator_name,
            avatarUrl: avatarUrl(p.creator_avatar),
          },
          stops: (p.stops ?? []).map((st) => ({ name: st.name, placeId: st.place_id })),
          participants: p.participants,
        }));
      },
      async saveItinerary(planId, expectedVersion, stops) {
        const items = stops.map((st) => ({
          name: st.location.name,
          place_id: st.location.placeId,
          listing_id: st.listingId,
          address: st.location.address,
          lat: st.location.lat,
          lng: st.location.lng,
          starts_at: st.startsAt,
          duration_minutes: st.durationMinutes,
          cost_per_person: st.costPerPerson,
          cost_unverified: st.costUnverified,
          note: st.note,
          alternatives: st.alternatives,
          origin: st.origin,
        }));
        const r = await sb.rpc('save_plan_itinerary', {
          p_plan: planId,
          p_expected_version: expectedVersion,
          p_items: items,
        });
        if (r.error && savedMissing(r.error)) throw new UserFacingError(EDIT_OFF);
        return must(r) as number;
      },
      async setRole(planId, userId, role) {
        const r = await sb.rpc('set_plan_role', { p_plan: planId, p_user: userId, p_role: role });
        if (r.error && savedMissing(r.error)) throw new UserFacingError(EDIT_OFF);
        must(r);
      },
      async setSharing(planId, sharing) {
        const patch: Record<string, unknown> = {};
        if (sharing.visibility) patch.visibility = sharing.visibility;
        if (sharing.participantsCanEdit !== undefined)
          patch.participants_can_edit = sharing.participantsCanEdit;
        if (!Object.keys(patch).length) return;
        const r = await sb.from('plans').update(patch).eq('id', planId).select('id');
        if (r.error?.code === '42703' || r.error?.code === 'PGRST204')
          throw new UserFacingError(EDIT_OFF);
        if (!must(r)?.length) throw new UserFacingError('Only the organiser can change this');
      },
      async pickChoice(_planId, choiceId) {
        must(await sb.rpc('pick_plan_choice', { p_choice: choiceId }));
      },
      async confirm(id) {
        must(await sb.rpc('confirm_plan', { p_plan: id }));
      },
      async cancel(id) {
        must(await sb.rpc('cancel_plan', { p_plan: id }));
      },
      async respond(planId, value) {
        must(
          await sb.rpc('respond_to_plan', {
            p_share_code: await shareCodeOf(planId),
            p_value: value,
          }),
        );
      },
      async suggest(planId, draft) {
        const d = draftToJson(draft);
        return must(
          await sb.rpc('suggest_plan_change', {
            p_share_code: await shareCodeOf(planId),
            p_kind: d.kind,
            p_stop: d.stop_id,
            p_proposed: d.proposed,
            p_note: d.note,
          }),
        ) as SuggestionStatus;
      },
      async voteSuggestion(_planId, suggestionId, agree) {
        return must(
          await sb.rpc('vote_plan_suggestion', { p_suggestion: suggestionId, p_agree: agree }),
        ) as SuggestionStatus;
      },
      subscribe(id, cb) {
        const channel = sb
          .channel(`plan-${id}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'plan_responses', filter: `plan_id=eq.${id}` },
            cb,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'plan_stops', filter: `plan_id=eq.${id}` },
            cb,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'plan_suggestions', filter: `plan_id=eq.${id}` },
            cb,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'plan_suggestion_votes' },
            cb,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'plan_voters', filter: `plan_id=eq.${id}` },
            cb,
          )
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'plans', filter: `id=eq.${id}` },
            cb,
          )
          .subscribe();
        return () => {
          void sb.removeChannel(channel);
        };
      },
      async nominate(planId, userId) {
        return must(
          await sb.rpc('nominate_for_plan', { p_plan: planId, p_nominee: userId }),
        ) as NominationStatus;
      },
      async voteNomination(planId, userId, approve) {
        return must(
          await sb.rpc('vote_nomination', {
            p_plan: planId,
            p_nominee: userId,
            p_approve: approve,
          }),
        ) as NominationStatus;
      },
      async idForCode(shareCode) {
        return must(await sb.rpc('plan_id_for_code', { p_share_code: shareCode })) as string | null;
      },
    },

    listings: {
      async list() {
        const rows = must(
          await sb
            .from('opportunities')
            .select(LISTING_COLUMNS)
            .in('status', ['published', 'cancelled'])
            .order('starts_at', { ascending: true, nullsFirst: false })
            .limit(1000),
        ) as unknown as ListingRow[];
        return rows.map((r) => toListing(r, listingImageUrl));
      },
      async get(id) {
        const row = must(
          await sb.from('opportunities').select(LISTING_COLUMNS).eq('id', id).maybeSingle(),
        ) as unknown as ListingRow | null;
        return row ? toListing(row, listingImageUrl) : null;
      },
      async myActivity() {
        const id = await uid();
        const rows = must(
          await sb
            .from('opportunity_participation')
            .select('opportunity_id, state, reminders, calendar_added, note, updated_at')
            .eq('user_id', id),
        ) as ParticipationRow[];
        return new Map(rows.map((r) => [r.opportunity_id, toActivity(r)]));
      },
      async setState(listingId, state) {
        const id = await uid();
        if (state === null) {
          must(
            await sb
              .from('opportunity_participation')
              .delete()
              .eq('user_id', id)
              .eq('opportunity_id', listingId),
          );
          return;
        }
        must(
          await sb
            .from('opportunity_participation')
            .upsert(
              { user_id: id, opportunity_id: listingId, state },
              { onConflict: 'user_id,opportunity_id' },
            ),
        );
      },
      async updateTracker(listingId, patch) {
        const id = await uid();
        if (patch.note && patch.note.length > MAX_TRACKER_NOTE_LENGTH)
          throw new UserFacingError(`Notes can be up to ${MAX_TRACKER_NOTE_LENGTH} characters`);
        const row: Record<string, unknown> = {};
        if (patch.reminders !== undefined) row.reminders = patch.reminders;
        if (patch.calendarAdded !== undefined) row.calendar_added = patch.calendarAdded;
        if (patch.note !== undefined) row.note = patch.note?.trim() || null;
        must(
          await sb
            .from('opportunity_participation')
            .update(row)
            .eq('user_id', id)
            .eq('opportunity_id', listingId),
        );
      },
      async openedRegistration(listingId) {
        return must(
          await sb.rpc('record_link_opened', { p_opportunity: listingId }),
        ) as ParticipationState;
      },
      async friendsInterested(listingIds) {
        const out = new Map<string, FriendSummary[]>();
        if (!listingIds.length) return out;
        const rows = must(
          await sb.rpc('friends_interested', { p_listings: listingIds.slice(0, 1000) }),
        ) as {
          opportunity_id: string;
          user_id: string;
          display_name: string;
          avatar_url: string | null;
        }[];
        for (const r of rows) {
          const list = out.get(r.opportunity_id) ?? [];
          list.push({
            id: r.user_id,
            displayName: r.display_name,
            avatarUrl: avatarUrl(r.avatar_url),
          });
          out.set(r.opportunity_id, list);
        }
        return out;
      },
      async submit(input) {
        const v = listingSubmissionSchema.parse(input);
        await uid();
        const row = must(
          await sb
            .from('opportunities')
            .insert({
              slug: submissionSlug(v.title, Math.random().toString(36).slice(2, 8)),
              title: v.title,
              type: v.type,
              category: v.category,
              description: v.description,
              organiser_name: v.organiserName,
              source_type: v.organisationId ? 'organiser' : 'community',
              organisation_id: v.organisationId ?? null,
              audience: v.audience ?? 'public',
              // The database makes friends-only listings live at once; public ones wait for review.
              status: 'pending',
              is_online: v.isOnline,
              location_name: v.locationName,
              address: v.address,
              area: v.area,
              lat: v.lat,
              lng: v.lng,
              starts_at: v.startsAt,
              ends_at: v.endsAt,
              registration_deadline: v.registrationDeadline,
              price_type: v.priceType,
              price_min: v.priceMin,
              external_registration_url: v.registrationUrl,
              source_url: v.sourceUrl,
              minimum_age: v.minimumAge,
            })
            .select('id')
            .single(),
        ) as { id: string };
        return { id: row.id };
      },
      async myPhoto(id) {
        const { data, error } = await sb.rpc('my_listing_photo', { p_listing: id });
        return error ? null : (data as 'none' | 'up' | 'waiting' | null);
      },
      async addPhoto(id, photo) {
        await uid();
        const path = `community/${crypto.randomUUID()}.jpg`;
        const box = sb.storage.from('listing-images');
        const put = async (at: string, uri: string) => {
          const bytes = await (await fetch(uri)).arrayBuffer();
          const up = await box.upload(at, bytes, { contentType: 'image/jpeg', upsert: false });
          if (up.error) fail(up.error, 'Could not add the photo. You can add 10 a day.');
        };
        let was: string | null = null;
        try {
          await put(path, photo.full);
          await put(`thumbs/${path}`, photo.thumb);
          was = must(await sb.rpc('add_listing_photo', { p_listing: id, p_path: path, p_doubt: photo.doubt })) as string | null; // prettier-ignore
        } catch (e) {
          await box.remove([path, `thumbs/${path}`]);
          throw e;
        }
        if (was) await box.remove([was, `thumbs/${was}`]);
      },
      async removePhoto(id) {
        const path = must(await sb.rpc('remove_listing_photo', { p_listing: id })) as string;
        await sb.storage.from('listing-images').remove([path, `thumbs/${path}`]);
      },
      async reportPhoto(id, reason) {
        must(await sb.rpc('report_listing_photo', { p_listing: id, p_reason: reason }));
      },
      async mySubmissions() {
        await uid();
        const rows = must(await sb.rpc('my_submissions')) as {
          id: string;
          title: string;
          type: OpportunityType;
          status: ListingStatus;
          rejection_reason: string | null;
          created_at: string;
        }[];
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          type: r.type,
          status: r.status,
          rejectionReason: r.rejection_reason,
          createdAt: r.created_at,
        }));
      },
      async withdraw(id) {
        await uid();
        const gone = must(
          await sb.from('opportunities').delete().eq('id', id).eq('status', 'pending').select('id'),
        ) as { id: string }[];
        if (gone.length === 0)
          throw new UserFacingError('Only listings still waiting for review can be withdrawn');
      },
      async report(listingId, reason, note) {
        await uid();
        must(
          await sb.rpc('report_listing', {
            p_opportunity: listingId,
            p_reason: reason,
            p_note: note ?? null,
          }),
        );
      },
    },

    organisations: {
      async get(id) {
        const r = must(
          await sb.from('organisations').select(ORG_COLUMNS).eq('id', id).maybeSingle(),
        ) as unknown as OrgRow | null;
        return r ? toOrganisation(r, listingImageUrl) : null;
      },
      async directory() {
        const rows = must(await sb.rpc('organisation_directory')) as (OrgRow & {
          region: string | null;
          featured_rank: number | null;
          verified: boolean;
          open_count: number;
        })[];
        return rows.map((r) => ({
          ...toOrganisation({ ...r, verified_at: r.verified ? 'yes' : null }, listingImageUrl),
          region: r.region,
          openCount: r.open_count,
          featuredRank: r.featured_rank,
        }));
      },
      async unlockPosting(organisationId, passkey) {
        await uid();
        return must(
          await sb.rpc('unlock_organisation_posting', {
            p_org: organisationId,
            p_passkey: passkey,
          }),
        ) as boolean;
      },
      async links(organisationId) {
        const rows = must(
          await sb
            .from('opportunity_organisations')
            .select('opportunity_id, relation, confirmed_at')
            .eq('organisation_id', organisationId),
        ) as {
          opportunity_id: string;
          relation: OrganisationRelation;
          confirmed_at: string | null;
        }[];
        return rows.map((r) => ({
          listingId: r.opportunity_id,
          relation: r.relation,
          confirmed: !!r.confirmed_at,
        }));
      },
      async forListing(listingId) {
        const rows = must(
          await sb
            .from('opportunity_organisations')
            .select(
              'relation, confirmed_at, organisation:organisations(id, slug, name, kind, verified_at, is_sample)',
            )
            .eq('opportunity_id', listingId),
        ) as unknown as {
          relation: OrganisationRelation;
          confirmed_at: string | null;
          organisation: {
            id: string;
            slug: string;
            name: string;
            kind: OrganisationKind;
            verified_at: string | null;
            is_sample: boolean;
          } | null;
        }[];
        return rows
          .filter((r) => r.organisation)
          .map((r) => ({
            organisation: {
              id: r.organisation!.id,
              slug: r.organisation!.slug,
              name: r.organisation!.name,
              kind: r.organisation!.kind,
              verified: !!r.organisation!.verified_at,
              isSample: r.organisation!.is_sample,
            },
            relation: r.relation,
            confirmed: !!r.confirmed_at,
          }))
          .sort(
            (a, b) =>
              ORGANISATION_RELATIONS.indexOf(a.relation) -
              ORGANISATION_RELATIONS.indexOf(b.relation),
          );
      },
      async mine() {
        await uid();
        return must(await sb.rpc('my_organisations')) as MyOrganisation[];
      },
      async request(input) {
        const v = organisationRequestSchema.parse(input);
        await uid();
        const id = must(await sb.rpc('request_organisation', { p: v })) as string;
        return { id };
      },
    },

    projects: {
      async cards() {
        const [details, roles] = await Promise.all([
          sb
            .from('project_details')
            .select('opportunity_id, mission, stage, accepting')
            .limit(1000),
          sb
            .from('project_roles')
            .select('opportunity_id, title, slots, is_open, sort')
            .order('sort')
            .limit(5000),
        ]);
        const out = new Map<string, ProjectCardInfo>();
        for (const d of must(details) as {
          opportunity_id: string;
          mission: string | null;
          stage: ProjectStage;
          accepting: boolean;
        }[]) {
          out.set(d.opportunity_id, {
            mission: d.mission,
            stage: d.stage,
            recruiting: d.accepting && d.stage !== 'finished',
            roles: [],
          });
        }
        for (const r of must(roles) as {
          opportunity_id: string;
          title: string;
          slots: number;
          is_open: boolean;
        }[]) {
          const c = out.get(r.opportunity_id);
          if (c && r.is_open) c.roles.push({ title: r.title, openings: r.slots });
        }
        for (const c of out.values()) if (!c.roles.length) c.recruiting = false;
        return out;
      },
      async get(id) {
        const { data: sess } = await sb.auth.getSession();
        const signedIn = !!sess.session;
        const [details, roles, updates] = await Promise.all([
          sb
            .from('project_details')
            .select('mission, stage, accepting, how_to_apply')
            .eq('opportunity_id', id)
            .maybeSingle(),
          sb
            .from('project_roles')
            .select('id, title, description, skills, commitment, slots, is_open')
            .eq('opportunity_id', id)
            .order('sort'),
          sb
            .from('project_updates')
            .select('id, body, created_at')
            .eq('opportunity_id', id)
            .order('created_at', { ascending: false })
            .limit(50),
        ]);
        const d = must(details) as {
          mission: string | null;
          stage: ProjectStage;
          accepting: boolean;
          how_to_apply: string | null;
        } | null;
        if (!d) return null;
        let canManage = false;
        let applyBlock: ApplyBlock | null = 'sign_in';
        let nextSteps: string | null = null;
        if (signedIn) {
          const [m, b, n] = await Promise.all([
            sb.rpc('can_manage_project', { p_id: id }),
            sb.rpc('project_apply_block', { p_opportunity: id }),
            sb.rpc('project_next_steps', { p_opportunity: id }),
          ]);
          canManage = must(m) as boolean;
          applyBlock = must(b) as ApplyBlock | null;
          nextSteps = must(n) as string | null;
        }
        return {
          mission: d.mission,
          stage: d.stage,
          accepting: d.accepting,
          howToApply: d.how_to_apply,
          roles: (
            must(roles) as {
              id: string;
              title: string;
              description: string | null;
              skills: string[];
              commitment: string | null;
              slots: number;
              is_open: boolean;
            }[]
          ).map((r): ProjectRole => ({
            id: r.id,
            title: r.title,
            description: r.description,
            skills: r.skills,
            commitment: r.commitment,
            slots: r.slots,
            isOpen: r.is_open,
          })),
          updates: (must(updates) as { id: string; body: string; created_at: string }[]).map(
            (u) => ({ id: u.id, body: u.body, createdAt: u.created_at }),
          ),
          canManage,
          applyBlock,
          nextSteps,
        };
      },
      async submit(input) {
        const v = projectSubmissionSchema.parse(input);
        await uid();
        const id = must(
          await sb.rpc('submit_project', {
            p: { ...v, slug: submissionSlug(v.title, Math.random().toString(36).slice(2, 8)) },
          }),
        ) as string;
        return { id };
      },
      async mine() {
        await uid();
        const rows = must(await sb.rpc('my_projects')) as {
          id: string;
          title: string;
          status: ListingStatus;
          pending_applications: number;
          created_at: string;
        }[];
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          pendingApplications: Number(r.pending_applications),
          createdAt: r.created_at,
        }));
      },
      async apply(projectId, input) {
        const v = applicationSchema.parse(input);
        await uid();
        must(
          await sb.rpc('apply_to_project', {
            p_opportunity: projectId,
            p_role: v.roleId,
            p_message: v.message,
          }),
        );
      },
      async withdrawApplication(applicationId) {
        await uid();
        must(await sb.rpc('withdraw_application', { p_id: applicationId }));
      },
      async myApplications() {
        await uid();
        const rows = must(await sb.rpc('my_project_applications')) as {
          id: string;
          opportunity_id: string;
          title: string;
          role_title: string | null;
          message: string;
          status: ApplicationStatus;
          next_steps: string | null;
          created_at: string;
          decided_at: string | null;
        }[];
        return rows.map((r) => ({
          id: r.id,
          projectId: r.opportunity_id,
          projectTitle: r.title,
          roleTitle: r.role_title,
          message: r.message,
          status: r.status,
          nextSteps: r.next_steps,
          createdAt: r.created_at,
          decidedAt: r.decided_at,
        }));
      },
      async applicants(projectId) {
        await uid();
        const rows = must(await sb.rpc('project_applicants', { p_opportunity: projectId })) as {
          id: string;
          role_id: string | null;
          role_title: string | null;
          message: string;
          status: Applicant['status'];
          created_at: string;
          display_name: string;
          username: string;
          is_under_18: boolean;
        }[];
        return rows.map((r) => ({
          id: r.id,
          roleId: r.role_id,
          roleTitle: r.role_title,
          message: r.message,
          status: r.status,
          createdAt: r.created_at,
          displayName: r.display_name,
          username: r.username,
          isUnder18: r.is_under_18,
        }));
      },
      async decide(applicationId, decision) {
        await uid();
        must(await sb.rpc('decide_application', { p_id: applicationId, p_decision: decision }));
      },
      async setRoleOpen(roleId, open) {
        await uid();
        const rows = must(
          await sb.from('project_roles').update({ is_open: open }).eq('id', roleId).select('id'),
        ) as { id: string }[];
        if (rows.length === 0) throw new UserFacingError('Only the project team can change roles');
      },
      async updateDetails(projectId, patch) {
        await uid();
        const row: Record<string, unknown> = {};
        if (patch.stage !== undefined) row.stage = patch.stage;
        if (patch.accepting !== undefined) row.accepting = patch.accepting;
        if (patch.nextSteps !== undefined) {
          const t = patch.nextSteps.trim();
          if (t.length < 10 || t.length > 500)
            throw new UserFacingError('Next steps should be 10 to 500 characters');
          row.next_steps = t;
        }
        const rows = must(
          await sb
            .from('project_details')
            .update(row)
            .eq('opportunity_id', projectId)
            .select('opportunity_id'),
        ) as unknown[];
        if (rows.length === 0) throw new UserFacingError('Only the project team can change this');
      },
      async postUpdate(projectId, body) {
        const v = projectUpdateSchema.parse({ body });
        await uid();
        must(await sb.from('project_updates').insert({ opportunity_id: projectId, body: v.body }));
      },
      async deleteUpdate(updateId) {
        await uid();
        const rows = must(
          await sb.from('project_updates').delete().eq('id', updateId).select('id'),
        ) as unknown[];
        if (rows.length === 0)
          throw new UserFacingError('Only the project team can remove updates');
      },
    },

    locations: {
      async search(query) {
        const q = query.trim();
        if (q.length < 2) return [];
        try {
          const r = await invoke<{ results: LocationHit[] }>('search-location', { query: q });
          return r.results;
        } catch {
          // Not set up yet (no OneMap account) or a hiccup: fall back to the bundled landmarks.
          return searchLandmarks(q);
        }
      },
      async at(lat, lng) {
        try {
          const r = await invoke<{ results: LocationHit[] }>('search-location', { lat, lng });
          if (r.results[0]) return r.results[0];
        } catch {
          // The pin still works without a street name.
        }
        return { name: pinName(lat, lng), address: '', lat, lng, postalCode: null };
      },
    },

    chats: {
      async list() {
        const me = await uid();
        const rows = must(await sb.rpc('list_conversations')) as {
          id: string;
          kind: 'dm' | 'group';
          group_id: string | null;
          title: string;
          other_id: string | null;
          other_username: string | null;
          last_body: string | null;
          last_at: string | null;
          last_sender_id: string | null;
          last_sender_name: string | null;
          unread: number;
          plan_id?: string | null;
        }[];
        return rows.map((r): Conversation => ({
          id: r.id,
          kind: r.kind,
          groupId: r.group_id,
          planId: r.plan_id ?? null,
          title: r.title,
          otherId: r.other_id,
          otherUsername: r.other_username,
          lastBody: r.last_body,
          lastAt: r.last_at,
          lastSenderName: r.last_sender_name,
          lastFromMe: r.last_sender_id === me,
          unread: Number(r.unread),
        }));
      },
      async openDm(userId) {
        return must(await sb.rpc('open_dm', { p_other: userId })) as string;
      },
      async openGroup(groupId) {
        return must(await sb.rpc('open_group_chat', { p_group: groupId })) as string;
      },
      async openPlan(planId) {
        return must(await sb.rpc('open_plan_chat', { p_plan: planId })) as string;
      },
      async messages(conversationId) {
        const me = await uid();
        const rows = must(
          await sb
            .from('messages')
            .select(
              'id, conversation_id, sender_id, body, created_at, plan_id, sender:profiles(display_name, avatar_url)',
            )
            .eq('conversation_id', conversationId)
            .order('created_at', { ascending: false })
            .limit(200),
        ) as unknown as {
          id: string;
          conversation_id: string;
          sender_id: string | null;
          body: string;
          created_at: string;
          plan_id: string | null;
          sender: { display_name: string; avatar_url: string | null } | null;
        }[];
        // Friends of a friend in a plan's chat cannot open each other's profile, only be named here.
        const unnamed = rows.some((r) => r.sender_id && !r.sender);
        const named = new Map(
          unnamed
            ? (
                must(await sb.rpc('chat_people', { p_conversation: conversationId })) as {
                  id: string;
                  display_name: string;
                  avatar_url: string | null;
                }[]
              ).map((x) => [x.id, x] as const)
            : [],
        );
        const who = (r: (typeof rows)[number]) => r.sender ?? named.get(r.sender_id ?? '') ?? null;
        return rows.reverse().map((r): Message => ({
          id: r.id,
          conversationId: r.conversation_id,
          senderId: r.sender_id,
          senderName: who(r)?.display_name ?? 'Former member',
          senderAvatar: avatarUrl(who(r)?.avatar_url ?? null),
          planId: r.plan_id,
          body: r.body,
          createdAt: r.created_at,
          isMine: r.sender_id === me,
        }));
      },
      async send(conversationId, body) {
        const me = await uid();
        const res = await sb
          .from('messages')
          .insert({ conversation_id: conversationId, sender_id: me, body: body.trim() });
        if (res.error?.code === '54000') {
          throw new UserFacingError('Slow down a little: too many messages in a minute');
        }
        if (res.error?.code === '42501')
          throw new UserFacingError('You can no longer message here');
        if (res.error) fail(res.error);
        void sb.rpc('mark_conversation_read', { p_conversation: conversationId });
      },
      async plans(conversationId) {
        const me = await uid();
        const rows = must(
          await sb.rpc('chat_plans', { p_conversation: conversationId }),
        ) as CardRow[];
        return rows.map((r) => toCard(r, me, avatarUrl));
      },
      async sendPlan(conversationId, planId) {
        must(await sb.rpc('send_plan_to_chat', { p_conversation: conversationId, p_plan: planId }));
        void sb.rpc('mark_conversation_read', { p_conversation: conversationId });
      },
      async answerPlan(conversationId, planId, value) {
        must(
          await sb.rpc('answer_chat_plan', {
            p_conversation: conversationId,
            p_plan: planId,
            p_value: value,
          }),
        );
      },
      async unsend(messageId) {
        must(await sb.from('messages').delete().eq('id', messageId));
      },
      async report(messageId, reason) {
        must(await sb.rpc('report_message', { p_message: messageId, p_reason: reason }));
      },
      async markRead(conversationId) {
        must(await sb.rpc('mark_conversation_read', { p_conversation: conversationId }));
      },
      subscribe(conversationId, cb) {
        const channel = sb
          .channel(`chat-${conversationId ?? 'all'}-${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            conversationId
              ? {
                  event: '*',
                  schema: 'public',
                  table: 'messages',
                  filter: `conversation_id=eq.${conversationId}`,
                }
              : { event: '*', schema: 'public', table: 'messages' },
            cb,
          )
          .subscribe();
        return () => {
          void sb.removeChannel(channel);
        };
      },
    },

    saved: {
      async shared() {
        const res = await sb.rpc('shared_saved_places', { p_limit: 300 });
        if (savedMissing(res.error)) {
          const [friends, mine] = await Promise.all([
            backend.places.friendHearts(),
            backend.places.myHearts(),
          ]);
          return sharedFromHearts(friends, mine);
        }
        return (
          must(res) as {
            place_id: string;
            saver_ids: string[] | null;
            friend_count: number;
            mine: boolean;
          }[]
        ).map((r) => ({
          placeId: r.place_id,
          saverIds: r.saver_ids ?? [],
          friendCount: r.friend_count,
          mine: r.mine,
        }));
      },
      async friendCounts() {
        const res = await sb.rpc('friend_saved_counts');
        if (savedMissing(res.error)) {
          const [friends, mine] = await Promise.all([
            backend.places.friendHearts(),
            backend.places.myHearts(),
          ]);
          return countsFromHearts(friends, mine);
        }
        return (must(res) as { user_id: string; saved: number; in_common: number }[]).map((r) => ({
          userId: r.user_id,
          saved: r.saved,
          inCommon: r.in_common,
        }));
      },
      async ofFriend(userId) {
        const rows = must(
          await sb
            .from('hearts')
            .select('place_id, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
        ) as { place_id: string }[];
        return rows.map((r) => r.place_id);
      },
      async audience() {
        const id = await uid();
        const res = await sb.from('hearts_audience').select('friend_id').eq('owner_id', id);
        if (savedMissing(res.error)) return [];
        return (must(res) as { friend_id: string }[]).map((r) => r.friend_id);
      },
      async setAudience(friendIds) {
        const id = await uid();
        const now = await backend.saved.audience();
        const add = friendIds.filter((f) => !now.includes(f));
        const drop = now.filter((f) => !friendIds.includes(f));
        if (drop.length)
          must(await sb.from('hearts_audience').delete().eq('owner_id', id).in('friend_id', drop));
        if (add.length) {
          const res = await sb
            .from('hearts_audience')
            .insert(add.map((friend_id) => ({ owner_id: id, friend_id })));
          if (savedMissing(res.error)) throw new UserFacingError(SAVED_OFF);
          must(res);
        }
      },
      async collections() {
        const id = await uid();
        const res = await sb
          .from('collections')
          .select(
            `id, owner_id, name, description, visibility, cover_place_id, updated_at,
             owner:profiles!collections_owner_id_fkey(${PERSON_COLUMNS}),
             collection_places(place_id, created_at),
             collection_members(user_id, permission, profile:profiles!collection_members_user_id_fkey(${PERSON_COLUMNS}))`,
          )
          .order('updated_at', { ascending: false });
        if (savedMissing(res.error)) return null;
        type Row = {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          visibility: CollectionVisibility;
          cover_place_id: string | null;
          updated_at: string;
          owner: PersonRow | null;
          collection_places: { place_id: string; created_at: string }[];
          collection_members: {
            user_id: string;
            permission: CollectionPermission;
            profile: PersonRow | null;
          }[];
        };
        return (must(res) as unknown as Row[]).map((r) => {
          const mineToo = r.collection_members.find((m) => m.user_id === id);
          return {
            id: r.id,
            ownerId: r.owner_id,
            owner: r.owner_id === id || !r.owner ? null : toPerson(r.owner),
            name: r.name,
            description: r.description,
            visibility: r.visibility,
            coverPlaceId: r.cover_place_id,
            placeIds: [...r.collection_places]
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .map((x) => x.place_id),
            members: r.collection_members.flatMap((m) =>
              m.profile ? [{ person: toPerson(m.profile), permission: m.permission }] : [],
            ),
            role: r.owner_id === id ? 'owner' : (mineToo?.permission ?? 'view'),
            updatedAt: r.updated_at,
          } satisfies Collection;
        });
      },
      async createCollection(input, placeIds = []) {
        const id = await uid();
        const res = await sb
          .from('collections')
          .insert({
            owner_id: id,
            name: cleanCollectionName(input.name),
            description: cleanCollectionDescription(input.description),
            visibility: input.visibility,
            cover_place_id: placeIds[0] ?? null,
          })
          .select('id')
          .single();
        if (savedMissing(res.error)) throw new UserFacingError(SAVED_OFF);
        const made = must(res) as { id: string };
        if (placeIds.length)
          must(
            await sb
              .from('collection_places')
              .insert(
                placeIds.map((place_id) => ({ collection_id: made.id, place_id, added_by: id })),
              ),
          );
        return made.id;
      },
      async updateCollection(cid, patch) {
        must(
          await sb
            .from('collections')
            .update({
              ...(patch.name !== undefined && { name: cleanCollectionName(patch.name) }),
              ...(patch.description !== undefined && {
                description: cleanCollectionDescription(patch.description),
              }),
              ...(patch.visibility !== undefined && { visibility: patch.visibility }),
              ...(patch.coverPlaceId !== undefined && { cover_place_id: patch.coverPlaceId }),
            })
            .eq('id', cid),
        );
      },
      async deleteCollection(cid) {
        must(await sb.from('collections').delete().eq('id', cid));
      },
      async setCollectionPlace(cid, placeId, on) {
        const id = await uid();
        if (on) {
          const res = await sb
            .from('collection_places')
            .insert({ collection_id: cid, place_id: placeId, added_by: id });
          if (res.error?.code === '23505') return;
          must(res);
        } else
          must(
            await sb
              .from('collection_places')
              .delete()
              .eq('collection_id', cid)
              .eq('place_id', placeId),
          );
      },
      async setCollectionMembers(cid, members) {
        const now = must(
          await sb
            .from('collection_members')
            .select('user_id, permission')
            .eq('collection_id', cid),
        ) as { user_id: string; permission: CollectionPermission }[];
        const want = new Map(members.map((m) => [m.userId, m.permission]));
        const drop = now.filter((m) => !want.has(m.user_id)).map((m) => m.user_id);
        if (drop.length)
          must(
            await sb
              .from('collection_members')
              .delete()
              .eq('collection_id', cid)
              .in('user_id', drop),
          );
        for (const m of now)
          if (want.has(m.user_id) && want.get(m.user_id) !== m.permission)
            must(
              await sb
                .from('collection_members')
                .update({ permission: want.get(m.user_id) })
                .eq('collection_id', cid)
                .eq('user_id', m.user_id),
            );
        const add = members.filter((m) => !now.some((n) => n.user_id === m.userId));
        if (add.length)
          must(
            await sb.from('collection_members').insert(
              add.map((m) => ({
                collection_id: cid,
                user_id: m.userId,
                permission: m.permission,
              })),
            ),
          );
      },
      async leaveCollection(cid) {
        const id = await uid();
        must(
          await sb.from('collection_members').delete().eq('collection_id', cid).eq('user_id', id),
        );
      },
    },

    notes: {
      async mine() {
        const id = await uid();
        const res = await sb
          .from('status_notes')
          .select(NOTE_COLUMNS)
          .eq('user_id', id)
          .maybeSingle();
        if (notesMissing(res.error)) return null;
        const row = must(res) as NoteRow | null;
        return row ? mapNote(row) : null;
      },
      async friends() {
        const id = await uid();
        const res = await sb
          .from('status_notes')
          .select(NOTE_COLUMNS)
          .neq('user_id', id)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false });
        if (notesMissing(res.error)) return [];
        return (must(res) as NoteRow[]).map(mapNote);
      },
      async post(input) {
        const id = await uid();
        const body = noteBodySchema.parse(input.body);
        const res = await sb
          .from('status_notes')
          .upsert(
            { user_id: id, kind: input.kind, body, place_id: input.placeId ?? null },
            { onConflict: 'user_id' },
          );
        if (notesMissing(res.error)) throw new UserFacingError(NOTES_OFF);
        must(res);
      },
      async clear() {
        const id = await uid();
        const res = await sb.from('status_notes').delete().eq('user_id', id);
        if (!notesMissing(res.error)) must(res);
      },
    },

    aiPlanner: {
      async generate(input) {
        // Guests too, within their own limits (ADR-089). Past those, the plan is made on the device
        // from open data, which costs nobody anything.
        const { data, error } = await sb.functions.invoke('plan-generate', { body: input });
        if (!error) {
          const r = data as AiPlanResponse;
          return r.kind === 'plan' ? { ...r, source: 'server' } : r;
        }
        if (!notDeployed(error) && !(await guestSpent(error)))
          throw await functionError(error, 'Could not make a plan.');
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
            demo: false,
          }),
          input,
          false,
        );
      },
      async options(input) {
        const { data, error } = await sb.functions.invoke('plan-options', { body: input });
        if (!error) return data as aiPlanner.OptionsResult;
        if (!notDeployed(error) && !(await guestSpent(error)))
          throw await functionError(error, 'Could not look that up.');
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
            demo: false,
          }),
          input,
        );
      },
      async vibes(lines) {
        const none = lines.map(() => null);
        const { data, error } = await sb.functions.invoke('sidequest', { body: { lines } });
        return error ? none : (data as { reads: (string[] | null)[] }).reads;
      },
      async edit(draft, edit) {
        if (draft.source === 'server') {
          const { data, error } = await sb.functions.invoke('plan-edit', {
            body: { requirements: draft.requirements, plan: draft.plan, edit },
          });
          if (!error) return { ...(data as Omit<AiDraft, 'source'>), source: 'server' };
          if (!notDeployed(error) && !(await guestSpent(error)))
            throw await functionError(error, 'Could not change the plan.');
        }
        return editOnDevice(draft, edit, async () =>
          deviceDeps({
            places: await backend.places.list(),
            open: await loadOpenPlaces(),
            hidden: await hiddenNow(),
            search: (q) => backend.locations.search(q),
            demo: false,
          }),
        );
      },
      async saveSources(planId, items) {
        const r = await sb.rpc('set_plan_stop_sources', {
          p_plan: planId,
          p_items: items.map((i) => ({
            provider: i.provider,
            provider_place_id: i.providerPlaceId,
            stop_kind: i.stopKind,
            provenance: i.provenance,
            minutes: i.minutes,
            listing_id: i.listingId,
          })),
        });
        // Migration 20261225000001 not applied yet: the plan itself is saved; sources wait.
        if (r.error?.code === 'PGRST202' || r.error?.code === '42883') return false;
        must(r);
        return true;
      },
      async routes(date, points, own) {
        if (points.length < 2) return [];
        const { data, error } = await sb.functions.invoke('plan-route', {
          body: { date, points, ...(own ? { private: true } : {}) },
        });
        return error ? [] : (data as { legs: aiPlanner.Leg[] }).legs;
      },
      async fan(date, to, from) {
        if (!from.length) return [];
        const { data, error } = await sb.functions.invoke('plan-route', {
          body: { date, points: [to, ...from], private: true, fan: true },
        });
        return error ? [] : (data as { legs: aiPlanner.Leg[] }).legs;
      },
      async ways(date, from, to) {
        const { data, error } = await sb.functions.invoke('plan-route', {
          body: { date, points: [from, to], private: true, ways: true },
        });
        return error ? [] : (data as { legs: aiPlanner.Leg[] }).legs;
      },
      async films(date) {
        const { data, error } = await sb.functions.invoke('whats-on', { body: { date } });
        return error ? null : (data as { films: aiPlanner.FilmsNow | null }).films;
      },
      async pageFacts(ref) {
        const { data, error } = await sb.functions.invoke('plan-details', { body: ref });
        return error ? null : (data as aiPlanner.PageFacts);
      },
      async feedback(action, tags) {
        if (tags.length) await sb.from('planner_feedback').insert({ action, tags });
      },
      async meetingArea() {
        const r = await sb.from('meeting_areas').select('area').maybeSingle();
        return (must(r) as { area: string } | null)?.area ?? null;
      },
      async setMeetingArea(area) {
        const { data } = await sb.auth.getUser();
        const id = data.user?.id;
        if (!id) return;
        const r = area
          ? await sb
              .from('meeting_areas')
              .upsert({ user_id: id, area, updated_at: new Date().toISOString() })
          : await sb.from('meeting_areas').delete().eq('user_id', id);
        if (r.error) throw r.error;
      },
    },

    planner: {
      async generate(input) {
        const { data: session } = await sb.auth.getSession();
        if (session.session) {
          const { data, error } = await sb.functions.invoke('generate-plan', { body: input });
          if (!error) {
            const r = data as { plan: GeneratedPlan | null; rejected?: Record<string, number> };
            return r.plan
              ? { plan: r.plan, rejected: null, source: 'server' }
              : { plan: null, rejected: r.rejected ?? {}, source: 'server' };
          }
          // Not deployed yet (404) or unreachable: the same ranker runs on the device.
          // Anything else (a refusal, the daily limit) is the server's answer.
          if (error instanceof FunctionsHttpError && error.context.status !== 404) {
            const payload = (await error.context.json().catch(() => null)) as {
              error?: string;
            } | null;
            throw new UserFacingError(payload?.error ?? 'Could not make a plan. Try again.');
          }
        }
        return localPlan(backend, input, !!session.session);
      },
    },
    explore: {
      async feed(f, page) {
        if (!exploreRpc) {
          const { data } = await sb.auth.getSession();
          return clientExploreFeed(backend, f, page, !!data.session);
        }
        const res = await sb.rpc('explore_feed', {
          p_type: f.type,
          p_topics: [...f.topics],
          p_weather: f.weather,
          p_budget: f.budget,
          p_query: f.query,
          p_friends: f.friends,
          p_for_you: f.forYou,
          p_offset: page.offset,
          p_limit: page.limit,
        });
        if (savedMissing(res.error)) {
          // Migration 20261224000002 not applied yet: build the feed here.
          exploreRpc = false;
          return backend.explore.feed(f, page);
        }
        const out = must(res) as {
          total: number;
          today: string;
          counts: Record<string, number>;
          items: { kind: 'place' | 'event'; id: string; section: 'main' | 'tbc' }[];
        };
        const placeIds = out.items.filter((i) => i.kind === 'place').map((i) => i.id);
        const eventIds = out.items.filter((i) => i.kind === 'event').map((i) => i.id);
        const [placeList, eventRows] = await Promise.all([
          placeIds.length ? placeRows(undefined, placeIds) : Promise.resolve([]),
          eventIds.length
            ? sb.from('opportunities').select(LISTING_COLUMNS).in('id', eventIds)
            : Promise.resolve({ data: [], error: null }),
        ]);
        const places = new Map(placeList.map((r) => [r.id, toPlace(r)]));
        const events = new Map(
          (must(eventRows as never) as ListingRow[]).map((r) => [
            r.id,
            toListing(r, listingImageUrl),
          ]),
        );
        const items: ExploreItem[] = [];
        for (const i of out.items) {
          if (i.kind === 'place') {
            const place = places.get(i.id);
            if (place) items.push({ kind: 'place', place, section: i.section });
          } else {
            const listing = events.get(i.id);
            if (listing) items.push({ kind: 'event', listing, section: i.section });
          }
        }
        return { items, total: out.total, counts: out.counts, today: out.today };
      },
      async facts() {
        const res = await sb
          .from('discovery_facts')
          .select(
            'place_id, opportunity_id, common, opened_on, why, source_url, hidden_gem, checked_on',
          )
          .limit(2000);
        if (savedMissing(res.error)) return new Map();
        return new Map(
          (must(res) as FactRow[]).map((r) => [
            r.place_id ? `place:${r.place_id}` : `event:${r.opportunity_id}`,
            {
              common: r.common,
              openedOn: r.opened_on,
              why: r.why,
              whySource: r.source_url,
              hiddenGem: r.hidden_gem,
              checkedOn: r.checked_on,
            },
          ]),
        );
      },
      async trending() {
        const res = await sb.rpc('trending_ids', { p_limit: 12 });
        // Before the founder pastes migration 20261224000006 the function is missing: no row.
        if (res.error && (res.error.code === 'PGRST202' || res.error.code === '42883')) return [];
        return (must(res) as { kind: 'place' | 'event'; id: string }[]).map((r) => ({
          kind: r.kind,
          id: r.id,
        }));
      },
      async communityEvents() {
        const res = await sb
          .from('community_events')
          .select('id, title, starts_at, venue, url, is_sample')
          .gte('starts_at', new Date().toISOString())
          .order('starts_at')
          .limit(12);
        if (savedMissing(res.error)) return [];
        return (
          must(res) as {
            id: string;
            title: string;
            starts_at: string | null;
            venue: string | null;
            url: string | null;
            is_sample: boolean;
          }[]
        )
          .filter((r) => !r.is_sample || FEATURES.sampleCommunityEvents)
          .map((r) => ({
            id: r.id,
            title: r.title,
            startsAt: r.starts_at,
            venue: r.venue,
            url: r.url,
            isSample: r.is_sample,
          }));
      },
    },

    contact: {
      async send(m) {
        must(
          await sb.rpc('send_contact_message', {
            p_about: m.about,
            p_body: m.body,
            p_reply_to: m.replyTo,
            p_link: m.link,
          }),
        );
      },
      async waiting() {
        const { data, error } = await sb.rpc('admin_contact_messages');
        if (error) return [];
        return (
          data as {
            id: string;
            about: ContactAbout;
            body: string;
            reply_to: string;
            link: string | null;
            created_at: string;
          }[]
        ).map((r) => ({
          id: r.id,
          about: r.about,
          body: r.body,
          replyTo: r.reply_to,
          link: r.link,
          createdAt: r.created_at,
        }));
      },
      async done(id) {
        must(await sb.rpc('admin_contact_done', { p_id: id }));
      },
    },

    metrics: {
      async noteActive() {
        await sb.rpc('note_active').then(
          () => undefined,
          () => undefined,
        );
      },
      async countVisit(what, first) {
        await sb.rpc('count_visit', { p_what: what, p_first: first }).then(
          () => undefined,
          () => undefined,
        );
      },
      async countListing(listingId, what) {
        await sb.rpc('count_listing', { p_id: listingId, p_what: what }).then(
          () => undefined,
          () => undefined,
        );
      },
    },

    privacy: {
      async exportMyData() {
        return must(await sb.rpc('export_my_data')) as unknown;
      },
    },

    public: {
      async getPlan(shareCode, guestToken) {
        const raw = await invoke<RawTimeline | null>('get-plan-public', {
          share_code: shareCode,
          guest_token: guestToken ?? undefined,
        });
        return raw ? { ...mapTimeline(raw, photoUrl), myName: raw.my_name } : null;
      },
      async act({ shareCode, guestToken, displayName, action }) {
        const r = await invoke<{ status: string }>('cast-vote', {
          share_code: shareCode,
          guest_token: guestToken ?? undefined,
          display_name: displayName,
          action:
            action.type === 'suggest'
              ? { type: 'suggest', suggestion: draftToJson(action.suggestion) }
              : action.type === 'vote_suggestion'
                ? {
                    type: 'vote_suggestion',
                    suggestion_id: action.suggestionId,
                    agree: action.agree,
                  }
                : action,
        });
        return r.status;
      },
      async claimGuest(guestToken) {
        return invoke<{ plans: number; hearts: number }>('claim-guest', {
          guest_token: guestToken,
        });
      },
    },
  };
  return backend;
}

/** _plan_json's shape (get_plan_public through the edge function, or get_plan_timeline). */
export type RawTimeline = {
  share_code: string;
  title: string;
  /** Missing before migration 20261223000002. */
  kind?: PlanKind;
  archived_at?: string | null;
  choices?: {
    id: string;
    position: number;
    label: string;
    place_id: string | null;
    votes: number;
    voter_names: string[];
    mine: boolean;
  }[];
  starts_at: string | null;
  vote_deadline: string | null;
  created_at: string;
  status: PlanTimeline['status'];
  budget_max: PriceBand | null;
  creator_name: string;
  stops: (RawLocation & {
    id: string;
    position: number;
    starts_at: string | null;
    note: string | null;
    category: PlaceCategory | null;
    nearest_mrt: string | null;
    mrt_name: string | null;
    walk_minutes: number | null;
    photo_path: string | null;
  })[];
  responses: {
    name: string;
    value: ResponseValue;
    at: string;
    is_guest: boolean;
    is_me: boolean | null;
  }[];
  suggestions: {
    id: string;
    kind: SuggestionKind;
    stop_id: string | null;
    proposed: RawChange | null;
    note: string | null;
    status: SuggestionStatus;
    created_at: string;
    author_name: string;
    is_mine: boolean | null;
    agree: number;
    disagree: number;
    my_vote: boolean | null;
  }[];
  my_name: string | null;
  my_response: ResponseValue | null;
};

type RawLocation = {
  place_id?: string | null;
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
};
type RawChange = {
  starts_at?: string | null;
  location?: RawLocation;
  note?: string | null;
  position?: number;
};

const locationToJson = (l: StopLocation): RawLocation => ({
  place_id: l.placeId,
  name: l.name,
  address: l.address,
  lat: l.lat,
  lng: l.lng,
});
const locationFromJson = (l: RawLocation): StopLocation => ({
  placeId: l.place_id ?? null,
  name: l.name,
  address: l.address ?? null,
  lat: l.lat ?? null,
  lng: l.lng ?? null,
});

export function stopToJson(d: StopDraft) {
  return { starts_at: d.startsAt, location: locationToJson(d.location), note: d.note };
}

function changeToJson(c: StopChange & { position?: number }): RawChange {
  const out: RawChange = {};
  if ('startsAt' in c) out.starts_at = c.startsAt ?? null;
  if (c.location) out.location = locationToJson(c.location);
  if ('note' in c) out.note = c.note ?? null;
  if (c.position !== undefined) out.position = c.position;
  return out;
}
function changeFromJson(c: RawChange): StopChange & { position?: number } {
  const out: StopChange & { position?: number } = {};
  if ('starts_at' in c) out.startsAt = c.starts_at ?? null;
  if (c.location) out.location = locationFromJson(c.location);
  if ('note' in c) out.note = c.note ?? null;
  if (c.position !== undefined) out.position = c.position;
  return out;
}

export function draftToJson(d: SuggestionDraft) {
  return {
    kind: d.kind,
    stop_id: d.kind === 'add' ? null : d.stopId,
    proposed: d.kind === 'remove' ? null : changeToJson(d.proposed),
    note: d.note ?? null,
  };
}

export function mapTimeline(
  raw: RawTimeline,
  photoUrl: (path: string | null) => string | null,
): PlanTimeline {
  return {
    shareCode: raw.share_code,
    title: raw.title,
    kind: raw.kind ?? 'scheduled',
    archivedAt: raw.archived_at ?? null,
    choices: (raw.choices ?? []).map((c) => ({
      id: c.id,
      position: c.position,
      label: c.label,
      placeId: c.place_id,
      votes: Number(c.votes),
      voterNames: c.voter_names,
      mine: c.mine,
    })),
    startsAt: raw.starts_at,
    voteDeadline: raw.vote_deadline,
    createdAt: raw.created_at,
    status: raw.status,
    budgetMax: raw.budget_max,
    creatorName: raw.creator_name,
    stops: raw.stops.map((x) => ({
      id: x.id,
      position: x.position,
      startsAt: x.starts_at,
      location: locationFromJson(x),
      note: x.note,
      meta: x.category
        ? {
            category: x.category,
            nearestMrtCode: x.nearest_mrt,
            nearestMrtName: x.mrt_name,
            walkMinutes: x.walk_minutes,
            photoUrl: photoUrl(x.photo_path),
          }
        : null,
    })),
    responses: raw.responses.map((r) => ({
      name: r.name,
      value: r.value,
      at: r.at,
      isMe: !!r.is_me,
      isGuest: r.is_guest,
    })),
    myResponse: raw.my_response,
    suggestions: raw.suggestions.map((sg) => ({
      id: sg.id,
      kind: sg.kind,
      stopId: sg.stop_id,
      proposed: sg.proposed ? changeFromJson(sg.proposed) : null,
      note: sg.note,
      status: sg.status,
      authorName: sg.author_name,
      isMine: !!sg.is_mine,
      agree: sg.agree,
      disagree: sg.disagree,
      myVote: sg.my_vote,
      createdAt: sg.created_at,
    })),
  };
}
