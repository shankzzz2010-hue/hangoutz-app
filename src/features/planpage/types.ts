import type { aiPlanner } from '@kaki/shared';

/** A stop as the plan page draws it, whether the plan is a draft or saved. */
export type PageStop = {
  id: string;
  name: string;
  /** "Korean lunch", "Movie", "Park". */
  type: string;
  category: aiPlanner.CandidateCategory;
  /** HH:MM, Singapore. */
  start: string;
  minutes: number;
  line: string | null;
  address: string | null;
  cost: string | null;
  photoUrl: string | null;
  photoRepresentative: boolean;
  /** "Google Maps", wherever Google's data shows. */
  credit: string | null;
  lat: number | null;
  lng: number | null;
};

type Pt = { lat: number; lng: number };
/** The journey into a stop (or home): one slim line, and the full directions behind it. */
export type PageLeg = {
  toId: string;
  text: string;
  leg: aiPlanner.Leg | null;
  ends: { from: Pt; to: Pt } | null;
};

export type PagePerson = { id: string; name: string; avatarUrl: string | null };
