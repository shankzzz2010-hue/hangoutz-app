/**
 * Server state (TanStack Query) on top of `backend`. Screens use these hooks, never the
 * backend directly, so caching, optimistic updates and invalidation live in one place.
 */
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { aiPlanner, interestCatalogue, setInterestCatalogue } from '@kaki/shared';
import type {
  ApplicationInput,
  ListingReportReason,
  ListingSubmission,
  OrganisationRequest,
  ProjectStage,
  ProjectSubmission,
  RadarDraft,
  RadarRecheck,
  ResponseValue,
  PublicReportReason,
} from '@kaki/shared';

import {
  backend,
  type ChosenState,
  type HiddenTarget,
  type DraftItem,
  type NewFind,
  type RatingInput,
  type HiddenThing,
  type Listing,
  type ListingActivity,
  type MessageReportReason,
  type EditableStop,
  type NewAsk,
  type NewPlan,
  type PlanDetail,
  type PlanRole,
  type PlanVisibility,
  type SuggestionDraft,
  type Person,
  type Place,
  type PlaceRef,
  type PhotoReportReason,
  type PhotoToCheck,
  type ReportReason,
  PublicWords,
} from './backend';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: Platform.OS === 'web',
    },
  },
});

export const keys = {
  profile: ['profile'] as const,
  places: ['places'] as const,
  place: (id: string) => ['place', id] as const,
  hearts: ['hearts'] as const,
  visits: ['visits'] as const,
  friendHearts: ['friendHearts'] as const,
  friends: ['friends'] as const,
  closeFriends: ['closeFriends'] as const,
  stories: ['stories'] as const,
  chatPlans: (id: string) => ['chat-plans', id] as const,
  blocked: ['blocked'] as const,
  groups: ['groups'] as const,
  plans: ['plans'] as const,
  plan: (id: string) => ['plan', id] as const,
  publicPlan: (code: string) => ['publicPlan', code] as const,
  chats: ['chats'] as const,
  messages: (id: string) => ['messages', id] as const,
  listings: ['listings'] as const,
  listing: (id: string) => ['listing', id] as const,
  activity: ['activity'] as const,
  friendsInterested: ['friendsInterested'] as const,
  groupListings: (groupId: string) => ['groupListings', groupId] as const,
  submissions: ['submissions'] as const,
  project: (id: string) => ['project', id] as const,
  myProjects: ['myProjects'] as const,
  myApplications: ['myApplications'] as const,
  applicants: (id: string) => ['applicants', id] as const,
  organisation: (id: string) => ['organisation', id] as const,
  myOrganisations: ['myOrganisations'] as const,
  organisationDirectory: ['organisationDirectory'] as const,
  organisationLinks: (id: string) => ['organisation', id, 'links'] as const,
  listingOrganisations: (id: string) => ['listingOrganisations', id] as const,
  myNote: ['notes', 'mine'] as const,
  friendNotes: ['notes', 'friends'] as const,
  saved: ['saved'] as const,
  sharedSaved: ['saved', 'shared'] as const,
  friendSavedCounts: ['saved', 'counts'] as const,
  friendSaved: (id: string) => ['saved', 'friend', id] as const,
  heartsAudience: ['saved', 'audience'] as const,
  collections: ['saved', 'collections'] as const,
  interests: ['interests'] as const,
  basics: ['basics'] as const,
  hidden: ['hidden'] as const,
  facts: ['explore', 'facts'] as const,
  trending: ['explore', 'trending'] as const,
  signals: ['ratings', 'signals'] as const,
  friendsLike: ['ratings', 'friends'] as const,
  reviews: (key: string) => ['ratings', 'of', key] as const,
  drafts: ['drafts'] as const,
  finds: ['finds'] as const,
  radar: ['radar'] as const,
  publicPlans: ['public-plans'] as const,
  foundBy: (t: DraftItem) => ['finds', 'by', t.kind, t.id] as const,
};

// Listings & the personal tracker -------------------------------------------------------------

// Signed-in state for queries, set by AuthProvider. Personal data (hearts, saves, friends,
// groups) only loads for a signed-in person, so public pages work for visitors.
let signedIn = false;
const signedInListeners = new Set<() => void>();
export function setSignedIn(value: boolean): void {
  if (value === signedIn) return;
  signedIn = value;
  signedInListeners.forEach((l) => l());
}
export function useSignedIn(): boolean {
  return useSyncExternalStore(
    (l) => {
      signedInListeners.add(l);
      return () => signedInListeners.delete(l);
    },
    () => signedIn,
    () => false,
  );
}

export function useListings() {
  return useQuery({
    queryKey: keys.listings,
    queryFn: backend.listings.list,
    staleTime: 5 * 60_000,
  });
}

export function useListing(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.listing(id),
    queryFn: () => backend.listings.get(id),
    // Open instantly from the feed; the fetch refreshes it.
    placeholderData: () => qc.getQueryData<Listing[]>(keys.listings)?.find((l) => l.id === id),
  });
}

export function useMyActivity() {
  return useQuery({
    queryKey: keys.activity,
    queryFn: backend.listings.myActivity,
    enabled: useSignedIn(),
  });
}

/**
 * Optimistic tracker changes (save, status, reminders, calendar, note). The cache is rolled
 * back if the server refuses, and the error rethrown for the screen to show.
 */
export function useTracker() {
  const qc = useQueryClient();
  async function optimistic(
    listingId: string,
    change: (prev: ListingActivity | undefined) => ListingActivity | null,
    save: () => Promise<unknown>,
  ) {
    await qc.cancelQueries({ queryKey: keys.activity });
    const before = qc.getQueryData<Map<string, ListingActivity>>(keys.activity);
    const next = new Map(before ?? []);
    const updated = change(next.get(listingId));
    if (updated) next.set(listingId, updated);
    else next.delete(listingId);
    qc.setQueryData(keys.activity, next);
    try {
      await save();
    } catch (e) {
      qc.setQueryData(keys.activity, before);
      throw e;
    } finally {
      void qc.invalidateQueries({ queryKey: keys.activity });
    }
  }
  const blank = (listingId: string, state: ListingActivity['state']): ListingActivity => ({
    listingId,
    state,
    reminders: true,
    calendarAdded: false,
    note: null,
    updatedAt: new Date().toISOString(),
  });
  return {
    setState: (listingId: string, state: ChosenState | null) =>
      optimistic(
        listingId,
        (prev) => (state === null ? null : { ...(prev ?? blank(listingId, state)), state }),
        () => backend.listings.setState(listingId, state),
      ),
    update: (
      listingId: string,
      patch: Partial<Pick<ListingActivity, 'reminders' | 'calendarAdded' | 'note'>>,
    ) =>
      optimistic(
        listingId,
        (prev) => (prev ? { ...prev, ...patch } : null),
        () => backend.listings.updateTracker(listingId, patch),
      ),
    /** Records the tap; the state shown is whatever the server says (never "registered"). */
    openedRegistration: async (listingId: string) => {
      const state = await backend.listings.openedRegistration(listingId);
      await qc.invalidateQueries({ queryKey: keys.activity });
      return state;
    },
  };
}

/**
 * Friends who saved or are interested in each published listing (only friends who share it,
 * ADR-033). One request for the whole list; empty when signed out.
 */
export function useFriendsInterested() {
  const listings = useListings();
  const ids = (listings.data ?? []).map((l) => l.id);
  return useQuery({
    queryKey: [...keys.friendsInterested, ids.length],
    queryFn: () => backend.listings.friendsInterested(ids),
    enabled: useSignedIn() && ids.length > 0,
    staleTime: 60_000,
  });
}

// Places & hearts ---------------------------------------------------------------------------

export function usePlaces() {
  return useQuery({ queryKey: keys.places, queryFn: backend.places.list, staleTime: 5 * 60_000 });
}

export function usePlace(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.place(id),
    queryFn: () => backend.places.get(id),
    initialData: () => qc.getQueryData<Place[]>(keys.places)?.find((p) => p.id === id),
  });
}

/** Every photo of a place, primary first. Cached for the session: photos change rarely. */
export function usePlacePhotos(id: string) {
  return useQuery({
    queryKey: ['place-photos', id],
    queryFn: () => backend.places.photos(id),
    staleTime: 30 * 60_000,
  });
}

/** Asked once when the page opens, and forgotten when it closes: Google's photos are not kept. */
export function useGooglePhoto(id: string, wanted: boolean) {
  return useQuery({
    queryKey: ['google-photo', id],
    queryFn: () => backend.places.googlePhoto(id),
    enabled: wanted,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Asked once when the page opens, and forgotten when it closes: Google's hours are not kept. */
export function useGoogleHours(id: string, wanted: boolean) {
  return useQuery({
    queryKey: ['google-hours', id],
    queryFn: () => backend.places.googleHours(id),
    enabled: wanted,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function usePlacePhotoActions(placeId: string) {
  const qc = useQueryClient();
  const signedIn = useSignedIn();
  const mine = useQuery({
    queryKey: ['place-photos', placeId, 'mine'],
    queryFn: () => backend.places.myPhotos(placeId),
    enabled: signedIn,
  });
  // The place's own card may gain or lose its picture too.
  const done = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['place-photos', placeId] }),
      qc.invalidateQueries({ queryKey: keys.places }),
    ]);
  return {
    mine: mine.data ?? NO_IDS,
    add: (photo: { full: string; thumb: string; doubt: boolean }) =>
      backend.places.addPhoto(placeId, photo).then(done),
    remove: (id: string) => backend.places.removePhoto(id).then(done),
    report: (id: string, reason: PhotoReportReason) =>
      backend.places.reportPhoto(id, reason).then(done),
  };
}
const NO_IDS: ReadonlySet<string> = new Set();

/** The picture of an event you posted; or, for anyone else's, only reporting it. */
export function useListingPhoto(id: string) {
  const qc = useQueryClient();
  const signedIn = useSignedIn();
  const key = ['listing-photo', id];
  const mine = useQuery({
    queryKey: key,
    queryFn: () => backend.listings.myPhoto(id),
    enabled: signedIn,
  });
  const done = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: key }),
      qc.invalidateQueries({ queryKey: keys.listing(id) }),
      qc.invalidateQueries({ queryKey: keys.listings }),
    ]);
  return {
    mine: mine.data ?? null,
    add: (photo: { full: string; thumb: string; doubt: boolean }) =>
      backend.listings.addPhoto(id, photo).then(done),
    remove: () => backend.listings.removePhoto(id).then(done),
    report: (reason: PhotoReportReason) => backend.listings.reportPhoto(id, reason).then(done),
  };
}

/** Admins: photos to look at. */
export function usePhotoQueue() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['photo-queue'], queryFn: () => backend.places.photosToCheck() });
  return {
    data: q.data,
    decide: async (photo: PhotoToCheck, keep: boolean) => {
      await backend.places.decidePhoto(photo, keep);
      await qc.invalidateQueries({ queryKey: ['photo-queue'] });
    },
  };
}

export function useMyHearts() {
  return useQuery({
    queryKey: keys.hearts,
    queryFn: backend.places.myHearts,
    enabled: useSignedIn(),
  });
}

// The interest list, private details and "Not for me" (v4 release 3, ADR-065) -----------------------

/** Reads today's list once an hour and hands it to the shared helpers. The bundled copy fills in. */
export function useInterestCatalogue() {
  return useQuery({
    queryKey: keys.interests,
    queryFn: async () => {
      setInterestCatalogue(await backend.interests.catalogue());
      return interestCatalogue();
    },
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

export function useMyBasics() {
  return useQuery({
    queryKey: keys.basics,
    queryFn: backend.profiles.basics,
    enabled: useSignedIn(),
  });
}

/** What this person never wants to see again, as "place:id", "event:id" and "kind:key". */
export function useHidden() {
  const q = useQuery({
    queryKey: keys.hidden,
    queryFn: backend.hidden.list,
    enabled: useSignedIn(),
  });
  const list = q.data;
  const set = useMemo(() => new Set((list ?? []).map((h) => `${h.type}:${h.id}`)), [list]);
  return { ...q, set };
}

/** Hides or brings back at once; undone if the server refuses. */
export function useSetHidden() {
  const qc = useQueryClient();
  return async (target: HiddenTarget, name: string, on: boolean) => {
    await qc.cancelQueries({ queryKey: keys.hidden });
    const before = qc.getQueryData<HiddenThing[]>(keys.hidden);
    const rest = (before ?? []).filter((h) => h.type !== target.type || h.id !== target.id);
    qc.setQueryData(
      keys.hidden,
      on ? [{ ...target, name, at: new Date().toISOString() }, ...rest] : rest,
    );
    try {
      await backend.hidden.set(target, on);
    } catch (e) {
      qc.setQueryData(keys.hidden, before);
      throw e;
    }
  };
}

export function useMyVisits() {
  return useQuery({
    queryKey: keys.visits,
    queryFn: backend.places.myVisits,
    enabled: useSignedIn(),
  });
}

export function useFriendHearts() {
  return useQuery({
    queryKey: keys.friendHearts,
    queryFn: backend.places.friendHearts,
    enabled: useSignedIn(),
  });
}

/**
 * Optimistic heart toggle. Returns a promise so HeartButton can roll its own state back too;
 * the cache is restored here if the server says no.
 */
export function useToggleHeart() {
  const qc = useQueryClient();
  return async (placeId: string, on: boolean) => {
    await qc.cancelQueries({ queryKey: keys.hearts });
    const before = qc.getQueryData<Set<string>>(keys.hearts);
    const next = new Set(before ?? []);
    if (on) next.add(placeId);
    else next.delete(placeId);
    qc.setQueryData(keys.hearts, next);
    try {
      await backend.places.setHeart(placeId, on);
      void qc.invalidateQueries({ queryKey: keys.saved });
    } catch (e) {
      qc.setQueryData(keys.hearts, before);
      throw e;
    }
  };
}

// Saved places, social (ADR-050) ----------------------------------------------------------------

export function useSharedSaved() {
  return useQuery({ queryKey: keys.sharedSaved, queryFn: backend.saved.shared });
}

export function useFriendSavedCounts() {
  return useQuery({ queryKey: keys.friendSavedCounts, queryFn: backend.saved.friendCounts });
}

export function useFriendSaved(userId: string | null) {
  return useQuery({
    queryKey: keys.friendSaved(userId ?? ''),
    queryFn: () => backend.saved.ofFriend(userId ?? ''),
    enabled: !!userId,
  });
}

export function useHeartsAudience() {
  return useQuery({ queryKey: keys.heartsAudience, queryFn: backend.saved.audience });
}

/** Collections you own, are a member of, or that friends share with all friends. Null: not on yet. */
export function useCollections() {
  return useQuery({
    queryKey: keys.collections,
    queryFn: backend.saved.collections,
    enabled: useSignedIn(),
  });
}

/** Collection changes; each refreshes the collections list when it lands. */
export function useCollectionActions() {
  const qc = useQueryClient();
  const after =
    <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
    async (...a: A) => {
      try {
        return await fn(...a);
      } finally {
        void qc.invalidateQueries({ queryKey: keys.collections });
      }
    };
  return {
    create: after(backend.saved.createCollection),
    update: after(backend.saved.updateCollection),
    remove: after(backend.saved.deleteCollection),
    setPlace: after(backend.saved.setCollectionPlace),
    setMembers: after(backend.saved.setCollectionMembers),
    leave: after(backend.saved.leaveCollection),
    setAudience: async (ids: string[]) => {
      await backend.saved.setAudience(ids);
      void qc.invalidateQueries({ queryKey: keys.heartsAudience });
    },
  };
}

export function useToggleVisit() {
  const qc = useQueryClient();
  return async (placeId: string, on: boolean) => {
    const before = qc.getQueryData<Map<string, string>>(keys.visits);
    const next = new Map(before ?? []);
    if (on) next.set(placeId, new Date().toISOString().slice(0, 10));
    else next.delete(placeId);
    qc.setQueryData(keys.visits, next);
    try {
      await backend.places.setVisited(placeId, on);
    } catch (e) {
      qc.setQueryData(keys.visits, before);
      throw e;
    }
  };
}

// Explore, ratings and drafts (v4 release 4, ADR-066) ----------------------------------------------

/** What Explore needs besides places and events: checked facts, what is popular, and averages. */
export function useExploreFacts() {
  const facts = useQuery({ queryKey: keys.facts, queryFn: backend.explore.facts, staleTime: 300_000 }); // prettier-ignore
  const trending = useQuery({ queryKey: keys.trending, queryFn: backend.explore.trending, staleTime: 300_000 }); // prettier-ignore
  const signals = useQuery({ queryKey: keys.signals, queryFn: backend.ratings.signals, staleTime: 300_000 }); // prettier-ignore
  const friendsLike = useQuery({
    queryKey: keys.friendsLike,
    queryFn: backend.ratings.friendsLike,
    enabled: useSignedIn(),
    staleTime: 60_000,
  });
  return { facts, trending, signals, friendsLike };
}

const refKey = (p: PlaceRef) => ('placeId' in p ? p.placeId : p.googlePlaceId);

export function useReviews(place: PlaceRef) {
  return useQuery({
    queryKey: keys.reviews(refKey(place)),
    queryFn: () => backend.ratings.of(place),
    enabled: useSignedIn(),
  });
}

export function useRatingActions(place: PlaceRef) {
  const qc = useQueryClient();
  const then = <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => {
    return async (...a: A) => {
      const r = await fn(...a);
      await qc.invalidateQueries({ queryKey: ['ratings'] });
      return r;
    };
  };
  return {
    save: then((input: RatingInput) => backend.ratings.save(place, input)),
    remove: then(() => backend.ratings.remove(place)),
    report: then(backend.ratings.report),
    muteAuthor: then(backend.ratings.muteAuthor),
  };
}

/** Brings back every comment author this person hid; says how many. */
export function useClearMutes() {
  const qc = useQueryClient();
  return async () => {
    const n = await backend.ratings.clearMutes();
    await qc.invalidateQueries({ queryKey: ['ratings'] });
    return n;
  };
}

export function useRadarAllowed(enabled = true) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: [...keys.radar, 'allowed'],
    queryFn: backend.radar.allowed,
    enabled: enabled && signedIn,
    staleTime: Infinity,
  });
}

/** The weekly review. Every action refreshes what is left and how the week is going. */
export function useRadar(enabled: boolean) {
  const qc = useQueryClient();
  const get = <T>(name: string, queryFn: () => Promise<T>) => ({
    queryKey: [...keys.radar, name],
    queryFn,
    enabled,
  });
  const queue = useQuery(get('queue', backend.radar.queue));
  const overview = useQuery(get('overview', backend.radar.overview));
  const rechecks = useQuery(get('rechecks', backend.radar.rechecks));
  const then = async <R>(p: Promise<R>, ...also: readonly (readonly string[])[]) => {
    const r = await p;
    await Promise.all(
      [...['queue', 'overview', 'rechecks'].map((k) => [...keys.radar, k]), ...also].map(
        (queryKey) => qc.invalidateQueries({ queryKey }),
      ),
    );
    return r;
  };
  const live = [keys.places, keys.listings, keys.facts];
  const r = backend.radar;
  return {
    queue,
    overview,
    rechecks,
    edit: (id: string, patch: Partial<RadarDraft>) => then(r.edit(id, patch)),
    approve: (id: string) => then(r.approve(id), ...live),
    skip: (id: string) => then(r.skip(id)),
    recheck: (x: Pick<RadarRecheck, 'kind' | 'id'>, ok: boolean) => then(r.recheck(x, ok), ...live),
    setScout: (u: string, on: boolean) => then(r.setScout(u, on)),
    saveSource: (s: Parameters<typeof r.saveSource>[0]) => then(r.saveSource(s)),
  };
}

/** Plans people shared, newest first. */
export function usePublicPlans() {
  return useQuery({
    queryKey: [...keys.publicPlans, 'feed'],
    queryFn: backend.publicPlans.feed,
    enabled: useSignedIn(),
  });
}
export function useSharedPlan(id: string) {
  return useQuery({
    queryKey: [...keys.publicPlans, 'one', id],
    queryFn: () => backend.publicPlans.get(id),
    enabled: useSignedIn(),
  });
}
export function useMyPublicPlans(enabled = true) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: [...keys.publicPlans, 'mine'],
    queryFn: backend.publicPlans.mine,
    enabled: enabled && signedIn,
  });
}
const NO_WORDS: PublicWords = { title: '', note: '', vibe: null };
export function usePublicPreview(planId: string) {
  return useQuery({
    queryKey: [...keys.publicPlans, 'preview', planId],
    queryFn: () => backend.publicPlans.preview(planId, NO_WORDS),
    retry: false,
    staleTime: 0,
  });
}
export function usePublicPlanQueue(enabled: boolean) {
  return useQuery({
    queryKey: [...keys.publicPlans, 'queue'],
    queryFn: backend.publicPlans.queue,
    enabled,
  });
}
export function usePublicPlanActions() {
  const qc = useQueryClient();
  const p = backend.publicPlans;
  const then = async <R>(x: Promise<R>) => {
    const r = await x;
    await qc.invalidateQueries({ queryKey: keys.publicPlans });
    return r;
  };
  return {
    check: p.preview,
    post: (planId: string, w: PublicWords) => then(p.post(planId, w)),
    takeDown: (id: string) => then(p.takeDown(id)),
    heart: (id: string, on: boolean) => then(p.heart(id, on)),
    used: (id: string) => then(p.used(id)),
    report: (id: string, why: PublicReportReason) => then(p.report(id, why)),
    review: (id: string, keep: boolean) => then(p.review(id, keep)),
  };
}

export function useMyFinds() {
  return useQuery({ queryKey: keys.finds, queryFn: backend.finds.mine, enabled: useSignedIn() });
}

export function useFindActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: keys.finds });
  return {
    send: (f: NewFind) => backend.finds.send(f).then(done),
    withdraw: (id: string) => backend.finds.withdraw(id).then(done),
  };
}

export function useFoundBy(target: DraftItem) {
  return useQuery({
    queryKey: keys.foundBy(target),
    queryFn: () => backend.finds.foundBy(target),
    staleTime: 60 * 60_000,
  });
}

export function useDrafts() {
  return useQuery({ queryKey: keys.drafts, queryFn: backend.drafts.list, enabled: useSignedIn() });
}

export function useDraftActions() {
  const qc = useQueryClient();
  const then = async <R>(p: Promise<R>) => {
    try {
      return await p;
    } finally {
      await qc.invalidateQueries({ queryKey: keys.drafts });
    }
  };
  return {
    create: (item: DraftItem) => then(backend.drafts.create(item)),
    set: (id: string, item: DraftItem, on: boolean) => then(backend.drafts.set(id, item, on)),
    remove: (id: string) => then(backend.drafts.remove(id)),
  };
}

export function useReportPlace() {
  return useMutation({
    mutationFn: (v: { placeId: string; reason: ReportReason; note?: string }) =>
      backend.places.report(v.placeId, v.reason, v.note),
  });
}

// Profile -------------------------------------------------------------------------------------

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: backend.profiles.update,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.profile }),
  });
}

/** Upload or remove your profile picture; friends' lists pick up the new one too. */
export function useAvatarActions() {
  const qc = useQueryClient();
  const done = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.profile }),
      qc.invalidateQueries({ queryKey: keys.friends }),
    ]);
  return {
    set: async (localUri: string) => {
      const p = await backend.profiles.setAvatar(localUri);
      await done();
      return p;
    },
    setFace: async (code: string) => {
      const p = await backend.profiles.setFace(code);
      await done();
      return p;
    },
    remove: async () => {
      const p = await backend.profiles.removeAvatar();
      await done();
      return p;
    },
  };
}

export function useFriendPlans() {
  return useQuery({ queryKey: ['plans', 'friends'], queryFn: () => backend.plans.friends() });
}

// Status notes (24-hour notes friends see) ------------------------------------------------------

export function useMyNote() {
  return useQuery({ queryKey: keys.myNote, queryFn: backend.notes.mine });
}

export function useFriendNotes() {
  return useQuery({
    queryKey: keys.friendNotes,
    queryFn: backend.notes.friends,
    refetchInterval: 5 * 60_000,
  });
}

export function useNoteActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['notes'] });
  const post = useMutation({ mutationFn: backend.notes.post, onSuccess: done });
  const clear = useMutation({ mutationFn: backend.notes.clear, onSuccess: done });
  return { post, clear };
}

// Friends & groups ----------------------------------------------------------------------------

export function useFriends() {
  return useQuery({
    queryKey: keys.friends,
    queryFn: backend.friends.overview,
    enabled: useSignedIn(),
  });
}

/** Ids on your close friends list: yours alone. */
export function useCloseFriends() {
  return useQuery({
    queryKey: keys.closeFriends,
    queryFn: backend.friends.close,
    enabled: useSignedIn(),
  });
}

/** Ticks at once, and goes back if it could not be saved. */
export function useSetCloseFriend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => backend.friends.setClose(v.id, v.on),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.closeFriends });
      const before = qc.getQueryData<string[]>(keys.closeFriends);
      qc.setQueryData<string[]>(keys.closeFriends, (old = []) =>
        v.on ? [...old.filter((x) => x !== v.id), v.id] : old.filter((x) => x !== v.id),
      );
      return { before };
    },
    onError: (_e, _v, c) => qc.setQueryData(keys.closeFriends, c?.before),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.closeFriends }),
  });
}

export function useBlocked() {
  return useQuery({ queryKey: keys.blocked, queryFn: backend.friends.blocked });
}

/** Any friendship change can change whose hearts you see: refresh all of it. */
function useInvalidateSocial() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.friends }),
      qc.invalidateQueries({ queryKey: keys.friendHearts }),
      qc.invalidateQueries({ queryKey: keys.blocked }),
      qc.invalidateQueries({ queryKey: keys.closeFriends }),
      qc.invalidateQueries({ queryKey: keys.stories }),
      qc.invalidateQueries({ queryKey: keys.groups }),
      qc.invalidateQueries({ queryKey: keys.friendsInterested }),
      qc.invalidateQueries({ queryKey: keys.saved }),
    ]);
}

export function useFriendActions() {
  const invalidate = useInvalidateSocial();
  const wrap =
    <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
    async (...a: A) => {
      const r = await fn(...a);
      await invalidate();
      return r;
    };
  return {
    request: wrap(backend.friends.request),
    respond: wrap(backend.friends.respond),
    remove: wrap(backend.friends.remove),
    block: wrap(backend.friends.block),
    unblock: wrap(backend.friends.unblock),
    report: backend.friends.report,
  };
}

/** Real journeys between a plan's stops, for its map and timeline. */
export function useRoutes(
  date: string,
  points: { id: string; lat: number; lng: number; leaveAt: string }[],
) {
  const body = points.map(({ id, lat, lng, leaveAt }) => ({ id, lat, lng, leaveAt }));
  return useQuery({
    queryKey: ['plan-routes', date, JSON.stringify(body)],
    queryFn: () => backend.aiPlanner.routes(date, body),
    enabled: body.length > 1,
    staleTime: 3_600_000,
    retry: false,
  });
}

/** The official forecast for a day, or null when none reaches it (free, nothing sent). */
/** Today and the next four days, from Singapore's weather service. Nothing is sent but the request. */
export function useWeek() {
  return useQuery({
    queryKey: ['week-forecast'],
    queryFn: () => aiPlanner.weekForecast(new Date()),
    staleTime: 1_800_000,
    refetchInterval: 1_800_000,
    retry: 1,
  });
}

export function useForecast(date: string | null) {
  return useQuery({
    queryKey: ['forecast', date],
    queryFn: () => aiPlanner.officialForecast(date!, new Date()),
    enabled: !!date,
    staleTime: 1_800_000,
    retry: false,
  });
}

/** What people who have been say about these places. Empty until three agree. */
export function usePeopleSay(ids: PlaceRef[]) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: ['people-say', JSON.stringify(ids)],
    queryFn: () => backend.places.peopleSay(ids),
    enabled: ids.length > 0 && signedIn,
    staleTime: 600_000,
    retry: false,
  });
}

/** Reads a stop's own website, only when asked. */
export const usePageFacts = () => useMutation({ mutationFn: backend.aiPlanner.pageFacts });

export function useMeetingArea() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['meeting-area'],
    queryFn: backend.aiPlanner.meetingArea,
    enabled: useSignedIn(),
  });
  const set = useMutation({
    mutationFn: (area: string | null) => backend.aiPlanner.setMeetingArea(area),
    onSuccess: (_, area) => qc.setQueryData(['meeting-area'], area),
  });
  return { area: query.data ?? null, set };
}

export function useGroups() {
  return useQuery({ queryKey: keys.groups, queryFn: backend.groups.list, enabled: useSignedIn() });
}

export function useGroupListings(groupId: string) {
  return useQuery({
    queryKey: keys.groupListings(groupId),
    queryFn: () => backend.groups.listings(groupId),
    enabled: !!groupId,
  });
}

/** Listings you submitted for review, and submitting / withdrawing them. */
export function useMySubmissions(enabled = true) {
  return useQuery({
    queryKey: keys.submissions,
    queryFn: () => backend.listings.mySubmissions(),
    enabled,
  });
}

export function useSubmissionActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: keys.submissions });
  return {
    submit: async (input: ListingSubmission) => {
      const r = await backend.listings.submit(input);
      await done();
      return r;
    },
    withdraw: async (id: string) => {
      await backend.listings.withdraw(id);
      qc.removeQueries({ queryKey: keys.listing(id) });
      await done();
    },
  };
}

export function useReportListing() {
  return useMutation({
    mutationFn: (v: { listingId: string; reason: ListingReportReason; note?: string | null }) =>
      backend.listings.report(v.listingId, v.reason, v.note),
  });
}

// Organisations -------------------------------------------------------------------------------

export function useOrganisation(id: string) {
  return useQuery({
    queryKey: keys.organisation(id),
    queryFn: () => backend.organisations.get(id),
    enabled: !!id,
  });
}

/** Every published organisation with open-listing counts (Explore and the Community Club directory). */
export function useOrganisationDirectory() {
  return useQuery({
    queryKey: keys.organisationDirectory,
    queryFn: () => backend.organisations.directory(),
  });
}

/** How an organisation is linked to listings (ADR-039). */
export function useOrganisationLinks(id: string) {
  return useQuery({
    queryKey: keys.organisationLinks(id),
    queryFn: () => backend.organisations.links(id),
    enabled: !!id,
  });
}

/** The organisations named on a listing, strongest involvement first. */
export function useListingOrganisations(listingId: string) {
  return useQuery({
    queryKey: keys.listingOrganisations(listingId),
    queryFn: () => backend.organisations.forListing(listingId),
    enabled: !!listingId,
  });
}

export function useMyOrganisations(enabled = true) {
  return useQuery({
    queryKey: keys.myOrganisations,
    queryFn: () => backend.organisations.mine(),
    enabled,
  });
}

export function useRequestOrganisation() {
  const qc = useQueryClient();
  return async (input: OrganisationRequest) => {
    const r = await backend.organisations.request(input);
    await qc.invalidateQueries({ queryKey: keys.myOrganisations });
    return r;
  };
}

export function useShareToGroup() {
  const qc = useQueryClient();
  return {
    share: async (groupId: string, listingId: string, note?: string | null) => {
      await backend.groups.shareListing(groupId, listingId, note);
      await qc.invalidateQueries({ queryKey: keys.groupListings(groupId) });
    },
    unshare: async (groupId: string, listingId: string) => {
      await backend.groups.unshareListing(groupId, listingId);
      await qc.invalidateQueries({ queryKey: keys.groupListings(groupId) });
    },
  };
}

export function useGroupActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: keys.groups });
  return {
    create: async (name: string, memberIds: string[]) => {
      const g = await backend.groups.create(name, memberIds);
      await done();
      return g;
    },
    update: async (id: string, input: { name: string; memberIds: string[] }) => {
      await backend.groups.update(id, input);
      await done();
    },
    remove: async (id: string) => {
      await backend.groups.remove(id);
      await done();
    },
    leave: async (id: string) => {
      await backend.groups.leave(id);
      await done();
    },
  };
}

// Plans ---------------------------------------------------------------------------------------

export function usePlans() {
  return useQuery({ queryKey: keys.plans, queryFn: backend.plans.list, enabled: useSignedIn() });
}

/** Open plans from friends (and yours) for the row of rings. */
export function usePlanStories() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.stories,
    queryFn: () => backend.plans.stories(),
    enabled: signedIn,
    refetchInterval: 60_000,
  });
}

/** The plans in one chat, whole. */
export function useChatPlans(chatId: string, enabled: boolean, count: number) {
  return useQuery({
    queryKey: [...keys.chatPlans(chatId), count],
    queryFn: () => backend.chats.plans(chatId),
    enabled,
  });
}

/** Plan detail with a live subscription: answers, suggestions and edits refresh it. */
export function usePlan(id: string) {
  const qc = useQueryClient();
  useEffect(() => {
    return backend.plans.subscribe(id, () => {
      void qc.invalidateQueries({ queryKey: keys.plan(id) });
      void qc.invalidateQueries({ queryKey: keys.plans });
    });
  }, [id, qc]);
  return useQuery({ queryKey: keys.plan(id), queryFn: () => backend.plans.get(id) });
}

export function usePlanActions() {
  const qc = useQueryClient();
  const refresh = (id?: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.plans }),
      qc.invalidateQueries({ queryKey: keys.stories }),
      qc.invalidateQueries({ queryKey: ['chat-plans'] }),
      id ? qc.invalidateQueries({ queryKey: keys.plan(id) }) : Promise.resolve(),
    ]);
  return {
    create: async (input: NewPlan) => {
      const r = await backend.plans.create(input);
      await refresh();
      return r;
    },
    ask: async (input: NewAsk) => {
      const r = await backend.plans.ask(input);
      await refresh();
      void qc.invalidateQueries({ queryKey: keys.chats });
      return r;
    },
    answerAsk: async (id: string, value: 'yes' | 'maybe' | null) => {
      await backend.plans.answerAsk(id, value);
      await refresh(id);
      void qc.invalidateQueries({ queryKey: keys.chats });
    },
    confirm: async (id: string) => {
      await backend.plans.confirm(id);
      await refresh(id);
    },
    cancel: async (id: string) => {
      await backend.plans.cancel(id);
      await refresh(id);
    },
    // Optimistic: the answer shows at once and rolls back if the server refuses it.
    respond: async (id: string, value: ResponseValue) => {
      const key = keys.plan(id);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<PlanDetail | null>(key);
      if (before) qc.setQueryData<PlanDetail | null>(key, { ...before, myResponse: value });
      try {
        await backend.plans.respond(id, value);
      } catch (e) {
        qc.setQueryData(key, before);
        throw e;
      }
      await refresh(id);
    },
    saveItinerary: async (id: string, version: number, stops: EditableStop[]) => {
      try {
        return await backend.plans.saveItinerary(id, version, stops);
      } finally {
        await refresh(id);
      }
    },
    setRole: async (id: string, userId: string, role: Exclude<PlanRole, 'creator'>) => {
      await backend.plans.setRole(id, userId, role);
      await refresh(id);
    },
    setSharing: async (
      id: string,
      sharing: { visibility?: PlanVisibility; participantsCanEdit?: boolean },
    ) => {
      await backend.plans.setSharing(id, sharing);
      await refresh(id);
    },
    archive: async (id: string, archived: boolean) => {
      await backend.plans.archive(id, archived);
      await refresh(id);
    },
    setDeadline: async (id: string, deadline: string | null) => {
      await backend.plans.setDeadline(id, deadline);
      await refresh(id);
    },
    voteChoice: async (id: string, choiceId: string, on: boolean) => {
      await backend.plans.voteChoice(id, choiceId, on);
      await refresh(id);
    },
    pickChoice: async (id: string, choiceId: string) => {
      await backend.plans.pickChoice(id, choiceId);
      await refresh(id);
    },
    suggest: async (id: string, draft: SuggestionDraft) => {
      const r = await backend.plans.suggest(id, draft);
      await refresh(id);
      return r;
    },
    voteSuggestion: async (id: string, suggestionId: string, agree: boolean) => {
      const r = await backend.plans.voteSuggestion(id, suggestionId, agree);
      await refresh(id);
      return r;
    },
    nominate: async (id: string, userId: string) => {
      const r = await backend.plans.nominate(id, userId);
      await refresh(id);
      return r;
    },
    voteNomination: async (id: string, userId: string, approve: boolean) => {
      const r = await backend.plans.voteNomination(id, userId, approve);
      await refresh(id);
      return r;
    },
  };
}

// Chats ---------------------------------------------------------------------------------------

/** Conversation list, refreshed live when any message you can see arrives. */
export function useChats(wanted = true) {
  const enabled = useSignedIn() && wanted;
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    return backend.chats.subscribe(null, () => {
      void qc.invalidateQueries({ queryKey: keys.chats });
    });
  }, [enabled, qc]);
  return useQuery({ queryKey: keys.chats, queryFn: backend.chats.list, enabled });
}

export function useUnreadCount() {
  const chats = useChats();
  return (chats.data ?? []).reduce((n, c) => n + c.unread, 0);
}

export function useMessages(id: string) {
  const qc = useQueryClient();
  useEffect(
    () =>
      backend.chats.subscribe(id, () => {
        void qc.invalidateQueries({ queryKey: keys.messages(id) });
        void backend.chats.markRead(id).then(() => qc.invalidateQueries({ queryKey: keys.chats }));
      }),
    [id, qc],
  );
  return useQuery({ queryKey: keys.messages(id), queryFn: () => backend.chats.messages(id) });
}

export function useChatActions() {
  const qc = useQueryClient();
  const refresh = (id: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.messages(id) }),
      qc.invalidateQueries({ queryKey: keys.chats }),
    ]);
  return {
    openDm: async (userId: string) => {
      const id = await backend.chats.openDm(userId);
      void qc.invalidateQueries({ queryKey: keys.chats });
      return id;
    },
    openPlan: async (planId: string) => {
      const id = await backend.chats.openPlan(planId);
      void qc.invalidateQueries({ queryKey: keys.chats });
      return id;
    },
    openGroup: async (groupId: string) => {
      const id = await backend.chats.openGroup(groupId);
      void qc.invalidateQueries({ queryKey: keys.chats });
      return id;
    },
    send: async (id: string, body: string) => {
      await backend.chats.send(id, body);
      await refresh(id);
    },
    sendPlan: async (id: string, planId: string) => {
      await backend.chats.sendPlan(id, planId);
      await Promise.all([refresh(id), qc.invalidateQueries({ queryKey: keys.chatPlans(id) })]);
    },
    answerPlan: async (id: string, planId: string, value: 'yes' | 'maybe' | null) => {
      await backend.chats.answerPlan(id, planId, value);
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.chatPlans(id) }),
        qc.invalidateQueries({ queryKey: keys.stories }),
        qc.invalidateQueries({ queryKey: keys.plans }),
        qc.invalidateQueries({ queryKey: keys.plan(planId) }),
      ]);
    },
    unsend: async (id: string, messageId: string) => {
      await backend.chats.unsend(messageId);
      await refresh(id);
    },
    report: (messageId: string, reason: MessageReportReason) =>
      backend.chats.report(messageId, reason),
    markRead: async (id: string) => {
      await backend.chats.markRead(id);
      await qc.invalidateQueries({ queryKey: keys.chats });
    },
  };
}

// Public vote page ----------------------------------------------------------------------------

export function usePublicPlan(code: string, guestToken: string | null, enabled = true) {
  return useQuery({
    queryKey: [...keys.publicPlan(code), guestToken],
    queryFn: () => backend.public.getPlan(code, guestToken),
    enabled,
    // Guests have no realtime channel: poll gently while the page is open.
    refetchInterval: 10_000,
  });
}

/** Friends who hearted a place, from the shared friend-hearts map. */
export function friendsFor(map: Map<string, Person[]> | undefined, placeId: string): Person[] {
  return map?.get(placeId) ?? [];
}

// Community projects (Phase 6) ------------------------------------------------------------------

export function useProject(id: string, enabled = true) {
  return useQuery({
    queryKey: keys.project(id),
    queryFn: () => backend.projects.get(id),
    enabled: enabled && !!id,
  });
}

export function useProjectCards() {
  return useQuery({ queryKey: ['projectCards'], queryFn: () => backend.projects.cards() });
}

export function useMyProjects(enabled = true) {
  return useQuery({ queryKey: keys.myProjects, queryFn: () => backend.projects.mine(), enabled });
}

export function useMyApplications(enabled = true) {
  return useQuery({
    queryKey: keys.myApplications,
    queryFn: () => backend.projects.myApplications(),
    enabled,
  });
}

export function useApplicants(projectId: string, enabled = true) {
  return useQuery({
    queryKey: keys.applicants(projectId),
    queryFn: () => backend.projects.applicants(projectId),
    enabled: enabled && !!projectId,
  });
}

/** Every project write, each refreshing what it changes. */
export function useProjectActions() {
  const qc = useQueryClient();
  const refresh = (projectId?: string) =>
    Promise.all([
      projectId ? qc.invalidateQueries({ queryKey: keys.project(projectId) }) : null,
      projectId ? qc.invalidateQueries({ queryKey: keys.applicants(projectId) }) : null,
      qc.invalidateQueries({ queryKey: keys.myProjects }),
      qc.invalidateQueries({ queryKey: keys.myApplications }),
      qc.invalidateQueries({ queryKey: ['projectCards'] }),
    ]);
  return {
    submit: async (input: ProjectSubmission) => {
      const r = await backend.projects.submit(input);
      await Promise.all([refresh(), qc.invalidateQueries({ queryKey: keys.submissions })]);
      return r;
    },
    apply: async (projectId: string, input: ApplicationInput) => {
      await backend.projects.apply(projectId, input);
      await Promise.all([refresh(projectId), qc.invalidateQueries({ queryKey: keys.activity })]);
    },
    withdraw: async (applicationId: string, projectId: string) => {
      await backend.projects.withdrawApplication(applicationId);
      await refresh(projectId);
    },
    decide: async (projectId: string, applicationId: string, d: 'accepted' | 'declined') => {
      await backend.projects.decide(applicationId, d);
      await refresh(projectId);
    },
    setRoleOpen: async (projectId: string, roleId: string, open: boolean) => {
      await backend.projects.setRoleOpen(roleId, open);
      await refresh(projectId);
    },
    updateDetails: async (
      projectId: string,
      patch: Partial<{ stage: ProjectStage; accepting: boolean; nextSteps: string }>,
    ) => {
      await backend.projects.updateDetails(projectId, patch);
      await refresh(projectId);
    },
    postUpdate: async (projectId: string, body: string) => {
      await backend.projects.postUpdate(projectId, body);
      await refresh(projectId);
    },
    deleteUpdate: async (projectId: string, updateId: string) => {
      await backend.projects.deleteUpdate(updateId);
      await refresh(projectId);
    },
  };
}
