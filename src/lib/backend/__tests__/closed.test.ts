import { openToPlace, type OpenRow } from '../openPlaces';

const row: OpenRow = { id: 'x', name: 'TEST Kopi', category: 'cafe', kinds: ['cafe'], address: '1 Test Road', lat: 1.3, lng: 103.85, website: null, confidence: 0.99, checked_on: null, niche: null }; // prettier-ignore

test('one that may have closed is never dealt, and says how we know', () => {
  expect(openToPlace(row)).toMatchObject({ unsure: false, closed: null });
  expect(openToPlace({ ...row, closed: 'maybe', closed_why: 'own_list' })).toMatchObject({
    unsure: true,
    closed: { sure: false, why: 'own_list' },
  });
  expect(openToPlace({ ...row, closes_on: '2020-01-01' }).closed).toEqual({
    sure: true,
    why: 'building',
  });
  expect(openToPlace({ ...row, closes_on: '2099-01-01' })).toMatchObject({
    closed: null,
    closesOn: '2099-01-01',
  });
});
