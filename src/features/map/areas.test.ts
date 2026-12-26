import { SAMPLE_LISTINGS, SAMPLE_PLACES } from '@kaki/shared';

import { labelPoint, planningAreaAt, planningAreas } from './areas';

/**
 * Listings and places name a neighbourhood; the map draws official planning areas. A
 * neighbourhood can be a subzone of a planning area with another name, so this table says which
 * planning areas each one may fall in (URA Master Plan 2019 subzones).
 */
const ALLOWED: Record<string, string[]> = {
  'Ang Mo Kio': ['Ang Mo Kio'],
  Bishan: ['Bishan'],
  'Boon Lay': ['Jurong West', 'Boon Lay'],
  'Bras Basah': ['Museum', 'Rochor'],
  'Bukit Batok': ['Bukit Batok'],
  'Bukit Panjang': ['Bukit Panjang'],
  'Buona Vista': ['Queenstown'],
  'Choa Chu Kang': ['Choa Chu Kang'],
  Clementi: ['Clementi'],
  Dover: ['Queenstown'],
  'East Coast': ['Marine Parade', 'Bedok'],
  'Jalan Besar': ['Rochor', 'Kallang'],
  'Joo Chiat': ['Geylang', 'Marine Parade'],
  'Jurong East': ['Jurong East'],
  'Jurong West': ['Jurong West'],
  'one-north': ['Queenstown'],
  Pioneer: ['Jurong West', 'Pioneer'],
  Punggol: ['Punggol'],
  'Tiong Bahru': ['Bukit Merah'],
  'Toa Payoh': ['Toa Payoh'],
  'West Coast': ['Clementi', 'Queenstown'],
};

describe('planning areas', () => {
  it('has all 55 areas', () => {
    expect(planningAreas()).toHaveLength(55);
  });

  it('finds well-known spots', () => {
    expect(planningAreaAt(1.2834, 103.8607)?.name).toBe('Downtown Core'); // Marina Bay
    expect(planningAreaAt(1.3521, 103.9448)?.name).toBe('Tampines');
    expect(planningAreaAt(1.25, 103.95)).toBeNull(); // at sea
  });

  it('puts every label inside its own area', () => {
    for (const a of planningAreas()) {
      if (a.rings.length > 1) continue; // island groups: the label just needs to be near
      const p = labelPoint(a);
      expect(planningAreaAt(p.lat, p.lng)?.name).toBe(a.name);
    }
  });

  it.each(SAMPLE_LISTINGS.filter((l) => l.lat !== null && l.lng !== null).map((l) => [l.slug, l]))(
    'sample listing %s is in the area it names',
    (_slug, l) => {
      const at = planningAreaAt(l.lat!, l.lng!)?.name;
      expect(ALLOWED[l.area!]).toContain(at);
    },
  );

  it.each(SAMPLE_PLACES.map((p) => [p.slug, p]))(
    'sample place %s is in the area it names',
    (_slug, p) => {
      expect(ALLOWED[p.area]).toContain(planningAreaAt(p.lat, p.lng)?.name);
    },
  );
});
