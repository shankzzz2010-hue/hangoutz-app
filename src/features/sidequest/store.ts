import type { aiPlanner } from '@kaki/shared';
import { create } from 'zustand';

export type Quest = {
  /** A feeling, a vibe or something broad. Empty: anything at all. */
  vibe: string;
  read: aiPlanner.VibeRead | null;
};
/** One place chosen, with the sidequest it answers. */
export type Pick = { quest: number; key: string; candidate: aiPlanner.Candidate };

type Asked = {
  quests: Quest[];
  /** "Don't consider my interests." */
  blind: boolean;
  /** "Near me": only what is close by. The spot itself stays in `useNearMe`. */
  nearMe: boolean;
  /** Which sidequest is being chosen for; null while they are still typing. */
  at: number | null;
  picks: Pick[];
};
type State = Asked & { set: (patch: Partial<Asked>) => void; clear: () => void };

const BLANK: Asked = {
  quests: [{ vibe: '', read: null }],
  blind: false,
  nearMe: false,
  at: null,
  picks: [],
};
/** In memory only: how somebody feels today is never written anywhere. */
export const useSidequest = create<State>((set) => ({
  ...BLANK,
  set: (patch) => set(patch),
  clear: () => set(BLANK),
}));
