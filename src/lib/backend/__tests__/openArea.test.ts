import { aiPlanner } from '@kaki/shared';

import { mapQuery } from '@/features/map/openMap';

import { openToPlace, whereabouts } from '../openPlaces';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };

it('never says only "Singapore" for where an open place is', () => {
  const file = JSON.parse(readFileSync('public/open-places.json', 'utf8')) as aiPlanner.OpenPlacesFile; // prettier-ignore
  const all = aiPlanner.rowsFromFile(file).map(openToPlace);
  expect(all.length).toBeGreaterThan(12_000);
  expect(all.filter((p) => p.nearestMrtName).length).toBeGreaterThan(11_000);
  expect(all.filter((p) => p.area === 'Singapore' || /^singapore[\s,]*\d*$/i.test(p.address)).map((p) => p.name)).toEqual([]); // prettier-ignore
});
it('keeps a real address as it is, and says "near" when there is none', () => {
  const bugis = { lat: 1.3005, lng: 103.8559 };
  expect(whereabouts('200 Victoria Street', 'Rochor', bugis)).toBe('200 Victoria Street');
  expect(whereabouts(null, 'Rochor', bugis)).toBe('Near Bugis MRT, Rochor');
  expect(whereabouts('Singapore 188021', 'Rochor', bugis)).toBe('Near Bugis MRT, Rochor, Singapore 188021'); // prettier-ignore
});
it('asks Google Maps for the pin, not for our own words, when there is no address', () => {
  const at = { name: 'Alley Cafe', lat: 1.3, lng: 103.8 };
  for (const address of [null, 'Singapore', 'Near Bugis MRT, Rochor'])
    expect(mapQuery({ ...at, address })).toBe('1.3,103.8 (Alley Cafe)');
  expect(mapQuery({ ...at, address: '200 Victoria Street' })).toContain('200 Victoria Street');
});
