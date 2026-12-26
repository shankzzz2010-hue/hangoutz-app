import type { Group, Person, Place } from '@/lib/backend';

import { groupMutuals, mutualPlaces } from './mutual';

const place = (id: string) => ({ id, name: id.toUpperCase() }) as unknown as Place;
const person = (id: string): Person => ({ id, username: id, displayName: id });
const [aisha, ben, dan] = [person('aisha'), person('ben'), person('dan')];
const places = ['a', 'b', 'c', 'd'].map(place);

describe('mutual hearts', () => {
  const mine = new Set(['a', 'b']);
  const friends = new Map<string, Person[]>([
    ['a', [aisha, ben]],
    ['b', [dan]],
    ['c', [aisha, ben]],
    ['d', [dan]],
  ]);

  it('lists places you and a friend hearted, most shared first', () => {
    expect(mutualPlaces(places, mine, friends).map((m) => m.place.id)).toEqual(['a', 'b']);
  });

  it('gives a group the places two or more of its people hearted, you included', () => {
    const crew = { id: 'g', name: 'Crew', ownerId: 'me', isOwner: true, members: [aisha, ben] };
    const [g] = groupMutuals([crew as Group], places, mine, friends);
    // a: you, Aisha and Ben. c: Aisha and Ben (not you). b: only you and Dan, who is not in it.
    expect(g!.places.map((p) => [p.place.id, p.people.length, p.me])).toEqual([
      ['a', 2, true],
      ['c', 2, false],
    ]);
  });

  it('drops groups with nothing in common', () => {
    const solo = { id: 'g2', name: 'Solo', ownerId: 'me', isOwner: true, members: [dan] };
    expect(groupMutuals([solo as Group], places, new Set(), friends)).toEqual([]);
  });
});
