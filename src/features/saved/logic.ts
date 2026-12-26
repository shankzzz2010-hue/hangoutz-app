/**
 * Saved places, worked out on the device (ADR-050). The database does the same with
 * shared_saved_places() and friend_saved_counts(); these are used by the demo and as a fallback
 * while migration 20261223000001 is not yet applied.
 */
import type { FriendSavedCount, Person, SharedPlace } from '@/lib/backend/types';

/** Places friends saved, yours-in-common first, then by how many friends, then newest. */
export function sharedFromHearts(
  friendHearts: ReadonlyMap<string, readonly Pick<Person, 'id'>[]>,
  mine: ReadonlySet<string>,
): SharedPlace[] {
  const out: SharedPlace[] = [];
  for (const [placeId, people] of friendHearts) {
    if (people.length === 0) continue;
    out.push({
      placeId,
      saverIds: people.map((p) => p.id),
      friendCount: people.length,
      mine: mine.has(placeId),
    });
  }
  return out.sort((a, b) => Number(b.mine) - Number(a.mine) || b.friendCount - a.friendCount);
}

/** Per friend: how many places they saved and how many of those you saved too. */
export function countsFromHearts(
  friendHearts: ReadonlyMap<string, readonly Pick<Person, 'id'>[]>,
  mine: ReadonlySet<string>,
): FriendSavedCount[] {
  const by = new Map<string, FriendSavedCount>();
  for (const [placeId, people] of friendHearts)
    for (const p of people) {
      const c = by.get(p.id) ?? { userId: p.id, saved: 0, inCommon: 0 };
      c.saved += 1;
      if (mine.has(placeId)) c.inCommon += 1;
      by.set(p.id, c);
    }
  return [...by.values()];
}

/** Clean a collection name or description the way the database does (it trims and checks). */
export function cleanCollectionName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  if (n.length < 1 || n.length > 60) throw new Error('A collection name is 1 to 60 characters');
  return n;
}
export function cleanCollectionDescription(d: string | null | undefined): string | null {
  const t = (d ?? '').trim();
  if (t.length > 200) throw new Error('A description is at most 200 characters');
  return t || null;
}
