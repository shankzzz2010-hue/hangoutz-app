import { describe, expect, it } from 'vitest';

import { photoCredit, photoFits, type PhotoFile } from './photoMatch';

const at = (name: string) => ({ name, lat: 1.3351, lng: 103.7351 });
const file = (title: string, over: Partial<PhotoFile> = {}): PhotoFile => ({
  title,
  width: 4000,
  height: 3000,
  mime: 'image/jpeg',
  licence: 'CC BY-SA 4.0',
  author: 'Somebody',
  text: 'A place in Singapore',
  takenOn: '2024-05-16',
  lat: null,
  lng: null,
  ...over,
});

describe('photoFits', () => {
  it.each([
    ['Snow City', 'Snow City Singapore, 02.jpg'],
    ['Maxwell Food Centre', 'Maxwell Food Centre, exterior view (12345).jpg'],
    ['Villa Verde Park', 'Villa Verde Park.jpg'],
    ['Interlace Homes', 'The Interlace Homes, Singapore.JPG'],
  ])('%s takes %s', (name, title) => {
    expect(photoFits(at(name), file(title))).toBe(true);
  });

  it.each([
    ['Maxwell Food Centre', 'Chinese new years good luck procession in Maxwell food centre.jpg'],
    ['Maxwell Food Centre', 'Maxwell Food Centre lion dance.jpg'],
    ['Choa Chu Kang Stadium', 'Paul Tambyah at a rally in Choa Chu Kang Stadium.jpg'],
    ['Sultan Mosque', 'Exterior of Sultan Ahmed I Mosque in Istanbul, Turkey 002.jpg'],
    ['West Coast Park', 'West Coast National Park, South Africa69.jpg'],
    ['East Coast Park', 'East Coast Park Precinct.jpg'],
    ['Woodlands Stadium', 'Woodlands Stadium OSM Capture.png'],
    ['Padang', 'Padang, Singapore.jpg'],
    ['Bukit Timah Nature Reserve', 'Bukit Timah Nature Reserve snake.jpg'],
  ])('%s refuses %s', (name, title) => {
    expect(photoFits(at(name), file(title))).toBe(false);
  });

  it('refuses the same name far away, and no proof that it is Singapore', () => {
    const p = at('Coronation Park');
    expect(photoFits(p, file('Coronation Park.jpg', { lat: 28.72, lng: 77.19 }))).toBe(false);
    expect(photoFits(p, file('Coronation Park.jpg', { lat: 1.3352, lng: 103.7352 }))).toBe(true);
    expect(photoFits(p, file('Coronation Park.jpg', { text: 'A park in Delhi' }))).toBe(false);
  });

  it('refuses small, tall, old, unlicensed and uncredited ones', () => {
    const p = at('Snow City');
    for (const over of [
      { width: 640, height: 480 },
      { width: 3000, height: 4000 },
      { takenOn: '1998-01-01' },
      { licence: 'CC BY-NC 2.0' },
      { licence: 'GFDL' },
      { author: ' ' },
      { mime: 'image/png' },
    ])
      expect(photoFits(p, file('Snow City Singapore.jpg', over))).toBe(false);
  });

  it('writes the credit', () => {
    expect(photoCredit('Terence Ong .', 'CC BY 2.5')).toBe(
      'Terence Ong, CC BY 2.5, via Wikimedia Commons',
    );
  });
});

it('never gives a stall with a name we cannot read the photo of its mall', () => {
  const file = {
    title: 'Marina Square.jpg',
    width: 2000,
    height: 1200,
    mime: 'image/jpeg',
    licence: 'CC0',
    author: '',
    text: '',
    takenOn: '2020',
    lat: 1.2912,
    lng: 103.857,
  };
  const at = { lat: 1.2912, lng: 103.857 };
  expect(photoFits({ name: 'Marina Square', ...at }, file)).toBe(true);
  expect(photoFits({ name: '火锅@Marina Square', ...at }, file)).toBe(false);
});
