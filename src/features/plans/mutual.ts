import type { Group, Person, Place } from '@/lib/backend';

export type MutualPlace = { place: Place; friends: Person[] };
export type GroupMutual = {
  group: Group;
  places: { place: Place; people: Person[]; me: boolean }[];
};

/**
 * Places you and at least one friend hearted, most shared first. Only hearts you can already
 * see (friends who share their hearts) count, so this never reveals anything new.
 */
export function mutualPlaces(
  places: readonly Place[],
  myHearts: ReadonlySet<string>,
  friendHearts: ReadonlyMap<string, Person[]>,
): MutualPlace[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const out: MutualPlace[] = [];
  for (const [placeId, friends] of friendHearts) {
    const place = byId.get(placeId);
    if (place && friends.length && myHearts.has(placeId)) out.push({ place, friends });
  }
  return out.sort(
    (a, b) => b.friends.length - a.friends.length || a.place.name.localeCompare(b.place.name),
  );
}

/**
 * For each group: places at least two people in it hearted (you count as one), from the hearts
 * you can see. A group is a crew that already goes out together, so these are its next plans.
 */
export function groupMutuals(
  groups: readonly Group[],
  places: readonly Place[],
  myHearts: ReadonlySet<string>,
  friendHearts: ReadonlyMap<string, Person[]>,
): GroupMutual[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  return groups
    .map((group) => {
      const members = new Set(group.members.map((m) => m.id));
      const list: GroupMutual['places'] = [];
      const ids = new Set([...myHearts, ...friendHearts.keys()]);
      for (const placeId of ids) {
        const place = byId.get(placeId);
        if (!place) continue;
        const people = (friendHearts.get(placeId) ?? []).filter((p) => members.has(p.id));
        const me = myHearts.has(placeId);
        if (people.length + (me ? 1 : 0) >= 2) list.push({ place, people, me });
      }
      list.sort(
        (a, b) =>
          b.people.length + Number(b.me) - (a.people.length + Number(a.me)) ||
          a.place.name.localeCompare(b.place.name),
      );
      return { group, places: list };
    })
    .filter((g) => g.places.length > 0);
}
