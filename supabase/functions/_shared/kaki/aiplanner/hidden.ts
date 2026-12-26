// GENERATED from packages/shared/src/aiplanner/hidden.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * "Not for me" in the planner (ADR-065): a place someone hid, or any place of a kind they hid, is
 * never suggested to them again. Naming the place, or asking for that kind, is asking for it.
 */
import { distanceKm } from './time.ts';
import type { Candidate, Slot } from './types.ts';
import { phraseIn } from './what.ts';

export type HiddenPlace = {
  /** `catalogue:<id>` or `event:<id>`. */
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  /** Set when the whole kind was hidden: how that kind is called, such as "Library". */
  kind?: string;
};

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function isHidden(c: Candidate, slot: Slot, hidden: readonly HiddenPlace[]): boolean {
  if (!hidden.length || slot.venue) return false;
  const asked = [slot.title, slot.query, slot.dish].filter(Boolean).join(' ');
  return hidden.some((h) => {
    const same =
      h.id === c.id ||
      h.id === c.catalogueId ||
      (plain(h.name) === plain(c.name) &&
        h.lat != null &&
        h.lng != null &&
        distanceKm({ lat: h.lat, lng: h.lng }, c) < 0.3);
    return (
      same && !(h.kind && h.kind.split(/ (?:&|and|or) |, |\//).some((k) => phraseIn(k, asked)))
    );
  });
}
