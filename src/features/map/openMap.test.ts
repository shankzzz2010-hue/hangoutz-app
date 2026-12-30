import { directionsUrl, embedUrl, headingTo, tripUrl } from './openMap';

const a = { lat: 1.3, lng: 103.8 };
const b = { lat: 1.31, lng: 103.81 };
const c = { lat: 1.32, lng: 103.82 };

test('a place is asked for by name and address', () => {
  expect(embedUrl({ name: 'Subway', address: '339 Anchorvale Road' })).toContain(
    encodeURIComponent('Subway, 339 Anchorvale Road, Singapore'),
  );
});

test('directions keep the order of the day and how people travel', () => {
  expect(tripUrl({ points: [a, b, c], by: 'walk' })).toBe(
    'https://www.google.com/maps?saddr=1.3%2C103.8&daddr=1.31%2C103.81+to:1.32%2C103.82&dirflg=w&output=embed',
  );
  expect(tripUrl({ points: [a], by: 'walk' })).toContain('?q=1.3%2C103.8');
});

test('what someone types stays one value', () => {
  expect(directionsUrl('Bugis & co', ['X'], 'public')).toContain(
    'saddr=Bugis%20%26%20co&daddr=X&dirflg=r',
  );
});

test('the street is seen facing the place', () => {
  expect(headingTo(a, { lat: 1.31, lng: 103.8 })).toBe(0);
  expect(headingTo(a, { lat: 1.3, lng: 103.81 })).toBe(90);
  expect(headingTo(a, { lat: 1.3, lng: 103.79 })).toBe(270);
});
