import { create } from 'zustand';

/**
 * Looking round without an account (ADR-089). Everything a guest does lives in this browser tab:
 * unfinished plans, and the interests they try out. Closing it ends all of it.
 */
const KEY = 'hangoutz.guest.v1';
type Tastes = { interests: string[]; customInterests: string[] };
type State = Tastes & {
  on: boolean;
  /** Past what the server gives a guest in a day: plans now use what this device can reach. */
  spent: boolean;
  /** Read once, after the page has loaded: the server cannot know. */
  start: () => void;
  enter: () => void;
  leave: () => void;
  setTastes: (t: Tastes) => void;
};

/** The tab's own memory. Phones have none, and there it lasts until the app is closed. */
export const tabStore = () => {
  try {
    return typeof window === 'undefined' ? null : (window.sessionStorage ?? null);
  } catch {
    return null; // Private browsing with storage off.
  }
};
const save = (s: Tastes | null) => {
  try {
    if (s)
      tabStore()?.setItem(KEY, JSON.stringify({ interests: s.interests, customInterests: s.customInterests })); // prettier-ignore
    else tabStore()?.removeItem(KEY);
  } catch {
    // Full or refused: it still works until the page is reloaded.
  }
};
const words = (x: unknown) =>
  Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string').slice(0, 400) : [];

export const useGuest = create<State>((set, get) => ({
  on: false,
  spent: false,
  interests: [],
  customInterests: [],
  start: () => {
    try {
      const raw = tabStore()?.getItem(KEY);
      if (!raw) return;
      const was = JSON.parse(raw) as Partial<Tastes>;
      set({ on: true, interests: words(was.interests), customInterests: words(was.customInterests) }); // prettier-ignore
    } catch {
      // Not ours: they are simply not a guest yet.
    }
  },
  enter: () => {
    set({ on: true });
    save(get());
  },
  leave: () => {
    set({ on: false, interests: [], customInterests: [] });
    save(null);
  },
  setTastes: (t) => {
    set(t);
    save(t);
  },
}));
