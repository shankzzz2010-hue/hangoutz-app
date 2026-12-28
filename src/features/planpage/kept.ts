import { aiPlanner } from '@kaki/shared';
import { create } from 'zustand';

import type { AiDraft } from '@/lib/backend';
import { tabStore } from '@/features/auth/guestMode';
import { kv } from '@/lib/storage';

import { labelFor } from './draftPage';
import type { Row } from './draftStore';

/**
 * Plans the AI made that nobody has shared, confirmed or deleted yet (ADR-078). They used to vanish
 * the moment you left the page.
 *
 * Kept on this device only, and only what may be kept: the rows as typed, the day, and for each stop
 * our own copy of the place, or Google's id and our own words for it. Never a Google name, address or
 * rating, never where anyone sets off from, never who else was typed in. Opened again, Google's
 * places are asked for afresh.
 */
export type KeptStop = aiPlanner.SharedDay['stops'][number] & { label: string };
export type KeptPlan = {
  id: string;
  savedAt: string;
  title: string;
  date: string;
  steps: Row[];
  startTime: string | null;
  endTime: string | null;
  budget: number | null;
  budgetFrom?: number | null;
  /** When the first stop starts, so the day opens again at the same hour. */
  begins: string | null;
  /** Empty until places were picked. */
  stops: KeptStop[];
  /** Until then: the ids liked for each activity, in its order. An id says nothing by itself. */
  likes?: string[][];
};
export const MAX_KEPT = 10;
/** A plan for a day long gone is no use to anyone. */
const STALE_DAYS = 7;

export function keptStops(d: AiDraft): KeptStop[] {
  return d.plan.stops.map((s) => {
    const { candidate: c } = s;
    const kind =
      s.kind === 'movie'
        ? 'movie'
        : s.kind === 'meal'
          ? ((['breakfast', 'lunch', 'dinner'] as const).find((m) => d.requirements.slots.some((x) => x.id === s.slotId && x.mealType === m)) ?? 'food') // prettier-ignore
          : 'activity';
    const minutes = Math.min(720, Math.max(15, s.durationMinutes));
    if (c.provider === 'google_places')
      return { kind, minutes, google: c.providerId, label: labelFor(s, d.requirements) };
    // Scores and the note's answers are worked out again; who hearted it is not ours to keep here.
    const { scores: _s, met: _m, say: _p, amenities: _a, reviews: _r, ...rest } = c;
    const own = { ...rest, rating: null };
    return { kind, minutes, candidate: own, label: c.name };
  });
}

/** Everything of a plan that may be kept, from what was asked and what came back. */
export const keep = (
  id: string,
  d: AiDraft,
  asked: Pick<KeptPlan, 'steps' | 'startTime' | 'endTime' | 'budget' | 'budgetFrom'>,
  picked: boolean,
): KeptPlan => ({
  id,
  savedAt: new Date().toISOString(),
  title: titleOf(d),
  date: d.plan.date,
  steps: asked.steps,
  startTime: asked.startTime,
  endTime: asked.endTime,
  budget: asked.budget,
  budgetFrom: asked.budgetFrom ?? null,
  begins: d.plan.stops[0]?.start ?? null,
  stops: picked ? keptStops(d) : [],
});

const titleOf = (d: AiDraft) => aiPlanner.dayTitle(d.requirements, d.plan.stops);

export function tidy(list: readonly KeptPlan[], today: string): KeptPlan[] {
  const oldest = aiPlanner.addDays(today, -STALE_DAYS);
  return [...list]
    .filter((k) => k.date >= oldest)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_KEPT);
}

type State = {
  /** Whose these are: each account on a shared computer sees only its own. */
  key: string | null;
  list: KeptPlan[];
  load: (key: string) => Promise<void>;
  put: (k: KeptPlan) => void;
  drop: (id: string) => void;
};
/** A guest's plans live in the tab and go with it (ADR-089); an account's stay on the device. */
export const GUEST_KEY = 'hangoutz.unfinished.v1.guest';
const write = (key: string | null, list: KeptPlan[]) => {
  if (key === GUEST_KEY) {
    try {
      tabStore()?.setItem(key, JSON.stringify(list));
    } catch {
      // Full or refused: they last until the page is reloaded.
    }
  } else if (key) void kv.set(key, JSON.stringify(list)).catch(() => undefined);
};
const read = async (key: string) => (key === GUEST_KEY ? tabStore()?.getItem(key) : await kv.get(key)); // prettier-ignore

/** Read from the tab, not from memory: signing in may have reloaded the page. */
const guestsPlans = (): KeptPlan[] => {
  try {
    const raw = JSON.parse(tabStore()?.getItem(GUEST_KEY) ?? '[]') as KeptPlan[];
    return tidy(Array.isArray(raw) ? raw : [], aiPlanner.sgDateOf(new Date()));
  } catch {
    return [];
  }
};

export const useKeptStore = create<State>((set, get) => ({
  key: null,
  list: [],
  load: async (key) => {
    if (get().key === key) return;
    // They made an account: what they planned as a guest comes with them.
    const came = key === GUEST_KEY ? [] : guestsPlans();
    if (came.length) write(GUEST_KEY, []);
    set({ key, list: came });
    try {
      const raw = JSON.parse((await read(key)) ?? '[]') as KeptPlan[];
      const list = tidy(Array.isArray(raw) ? raw : [], aiPlanner.sgDateOf(new Date()));
      // Something may have been kept while this was read.
      set((s) => (s.key === key ? { list: [...s.list, ...list.filter((x) => !s.list.some((y) => y.id === x.id))] } : s)); // prettier-ignore
      if (came.length && get().key === key) write(key, get().list);
    } catch {
      // Private browsing, or something else wrote there: start empty.
    }
  },
  put: (k) => {
    const list = tidy(
      [k, ...get().list.filter((x) => x.id !== k.id)],
      aiPlanner.sgDateOf(new Date()),
    );
    set({ list });
    write(get().key, list);
  },
  drop: (id) => {
    const list = get().list.filter((x) => x.id !== id);
    set({ list });
    write(get().key, list);
  },
}));

/** The day again, in its order, for the planner to time and look up. */
export function asSharedDay(k: KeptPlan): aiPlanner.SharedDay {
  return {
    // `begins` says it to the minute.
    timeOfDay: 'any',
    stops: k.stops.map(({ label: _l, ...s }) => s),
  };
}
