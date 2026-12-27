import { aiPlanner } from '@kaki/shared';
import { create } from 'zustand';

import type { AiDraft } from '@/lib/backend';

/** How many versions of a day are kept to flip between. */
export const KEPT_VERSIONS = 3;

export type Row = { what: string; where: string; note?: string };
export type Other = {
  name: string;
  area: string;
  /** Set for a friend with an account: what they like comes from the hearts they share with you. */
  id?: string;
};
type Asked = {
  /** The rows exactly as typed, so "Change what I asked" finds them still there. */
  steps: Row[];
  /** Null until they pick one: then the words decide, else the next sensible day. */
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  budget: number | null;
  /** The bottom of the range; with no top it is "$100 and up". */
  budgetFrom: number | null;
  from: string;
  /** They typed it (or tapped "Near me"), so their saved town never overwrites it. */
  fromTouched: boolean;
  groupId: string | null;
  /** Friends typed in for this plan, with a town or station each. Never saved. */
  others: Other[];
};
type State = Asked & {
  versions: AiDraft[];
  at: number;
  /** The versions before each change, for Undo. Cleared when another version is shown. */
  undo: AiDraft[];
  /** Stops to keep when trying another version. */
  lock: string[];
  /** Every place shown for this request, oldest first. */
  seen: string[];
  /** Every swipe so far, oldest first; the films named for movie stops; and what was looked up. */
  swipes: aiPlanner.Swipe[];
  films: Record<string, string>;
  looked: string[];
  /** Which activity is being picked; past the last one is choosing the best of each (ADR-078). */
  step: number;
  /** The one they settled on for a stop, from the ones they liked. */
  best: Record<string, string>;
  /** Stops they named exactly, or chose before: nothing to pick. */
  settled: string[];
  /** The order they moved the activities into; empty is as typed. */
  order: string[];
  /** This plan's place in the unfinished ones (kept.ts). */
  keptId: string | null;
  /** These swipes already shaped the person's next suggestions. */
  taught: boolean;
  swipe: (swipes: aiPlanner.Swipe[]) => void;
  film: (stopId: string, film: string | null) => void;
  look: (key: string) => void;
  goTo: (step: number) => void;
  choose: (stopId: string, candidateId: string) => void;
  settle: (stopIds: string[]) => void;
  arrange: (stopIds: string[]) => void;
  teach: () => void;
  /** The same day with more cards, or the picks put in: nothing to undo. */
  refresh: (draft: AiDraft) => void;
  ask: (patch: Partial<Asked>) => void;
  /** A new answer to a new request. */
  begin: (draft: AiDraft, keptId?: string) => void;
  /** Another unfinished plan, exactly as it was left a moment ago. False when it is not in memory. */
  resume: (keptId: string) => boolean;
  /** The day on screen, changed. */
  change: (draft: AiDraft) => void;
  /** A different day, next to the ones before it. */
  another: (draft: AiDraft) => void;
  flip: (at: number) => void;
  back: () => void;
  toggleLock: (stopId: string) => void;
  clear: () => void;
};

const placesIn = (d: AiDraft) => d.plan.stops.map((s) => s.candidate.id);
const addSeen = (seen: string[], d: AiDraft) => {
  const now = placesIn(d);
  return [...seen.filter((x) => !now.includes(x)), ...now].slice(-200);
};
const BLANK: Asked = {
  steps: [{ what: '', where: '' }],
  date: null,
  startTime: null,
  endTime: null,
  budget: null,
  budgetFrom: null,
  from: '',
  fromTouched: false,
  groupId: null,
  others: [],
};
const NOTHING = {
  versions: [],
  at: 0,
  undo: [],
  lock: [],
  seen: [],
  swipes: [],
  films: {},
  looked: [],
  taught: false,
  step: 0,
  best: {},
  settled: [],
  order: [],
  keptId: null,
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Plans set aside for a newer one, whole, until the page is closed. */
const aside = new Map<string, Partial<State>>();
const setAside = (s: State) => {
  if (!s.keptId || !s.versions.length) return;
  aside.set(s.keptId, Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as Partial<State>); // prettier-ignore
  for (const old of [...aside.keys()].slice(0, -5)) aside.delete(old);
};

/**
 * The plan being made, in memory only: it can hold Google's own content and a start point, so it
 * is never written whole to the device or the database. What may be kept of an unfinished plan is in
 * kept.ts; saving stores what may be stored (toSavedPlan).
 */
export const useDraft = create<State>((set, get) => ({
  ...BLANK,
  ...NOTHING,
  ask: (patch) => set(patch),
  swipe: (swipes) => set({ swipes, taught: false }),
  film: (stopId, film) =>
    set((s) => {
      const { [stopId]: _was, ...rest } = s.films;
      return { films: film ? { ...rest, [stopId]: film } : rest };
    }),
  look: (key) => set((s) => ({ looked: [...s.looked, key] })),
  arrange: (order) => set({ order }),
  teach: () => set({ taught: true }),
  goTo: (step) => set({ step }),
  choose: (stopId, candidateId) => set((s) => ({ best: { ...s.best, [stopId]: candidateId } })),
  settle: (settled) => set({ settled }),
  refresh: (draft) =>
    set((s) => ({ versions: s.versions.map((v, i) => (i === s.at ? draft : v)) })),
  begin: (draft, keptId = newId()) =>
    set((s) => {
      setAside(s);
      return { ...NOTHING, versions: [draft], seen: placesIn(draft), keptId };
    }),
  resume: (keptId) => {
    if (get().keptId === keptId && get().versions.length) return true;
    const was = aside.get(keptId);
    if (!was) return false;
    setAside(get());
    set(was);
    return true;
  },
  change: (draft) =>
    set((s) => ({
      versions: s.versions.map((v, i) => (i === s.at ? draft : v)),
      undo: [...s.undo, s.versions[s.at]!].slice(-10),
      lock: s.lock.filter((id) => draft.plan.stops.some((x) => x.id === id)),
      seen: addSeen(s.seen, draft),
    })),
  another: (draft) =>
    set((s) => {
      const versions = [...s.versions, draft].slice(-KEPT_VERSIONS);
      return { versions, at: versions.length - 1, undo: [], seen: addSeen(s.seen, draft) };
    }),
  flip: (at) => set((s) => (s.versions[at] ? { at, undo: [] } : s)),
  back: () =>
    set((s) => {
      const was = s.undo.at(-1);
      if (!was) return s;
      return {
        versions: s.versions.map((v, i) => (i === s.at ? was : v)),
        undo: s.undo.slice(0, -1),
      };
    }),
  toggleLock: (id) =>
    set((s) => ({
      lock: s.lock.includes(id) ? s.lock.filter((x) => x !== id) : [...s.lock, id],
    })),
  clear: () =>
    set((s) => {
      if (s.keptId) aside.delete(s.keptId);
      return { ...BLANK, ...NOTHING };
    }),
}));

/** The rows with something in them, as the planner takes them. */
export const askedSteps = (rows: readonly Row[]): aiPlanner.Step[] =>
  rows
    .map((r) => ({
      what: r.what.trim(),
      where:
        aiPlanner.isNearTheRest(r.where) || aiPlanner.isNearMe(r.where)
          ? null
          : r.where.trim() || null,
      ...(r.note?.trim() ? { note: r.note.trim() } : {}),
    }))
    .filter((r) => r.what.length > 1);
/**
 * Enough to work out a trip from: a town, a station, an address or a whole postal code. A code that is
 * still being typed is not. Whatever it is stays in memory for this plan (ADR-082).
 */
export const isTown = (s: string) => s.trim().length > 1 && !/^\s*\d{1,5}\s*$/.test(s);
/** What to look up: the code when there is one, since it names one building. */
export const lookUp = (s: string) => /(?<!\d)\d{6}(?!\d)/.exec(s)?.[0] ?? s.trim();
