import { NO_ASK, type aiPlanner, type Ask } from '@kaki/shared';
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
  /** Which sidequest is being chosen for; null while they are still typing. */
  at: number | null;
  picks: Pick[];
  /** How long they have. Empty: they did not say, and nothing is left out for it. */
  long: string;
  /** The switches, and what they said after the vibe. */
  tune: Ask;
  said: string[];
  /** Choosing from the places, or one outing decided for them. */
  mode: 'outings' | 'pick';
};
type State = Asked & { set: (patch: Partial<Asked>) => void; clear: () => void };

const BLANK: Asked = {
  quests: [{ vibe: '', read: null }],
  blind: false,
  at: null,
  picks: [],
  long: '',
  tune: NO_ASK,
  said: [],
  mode: 'pick',
};
/** In memory only: how somebody feels today is never written anywhere. */
export const useSidequest = create<State>((set) => ({
  ...BLANK,
  set: (patch) => set(patch),
  clear: () => set(BLANK),
}));
