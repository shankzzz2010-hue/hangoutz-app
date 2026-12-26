import { bestMatches, photosFirst, todaysRow } from './clusters';

const p = (name: string, photoUrl: string | null = null) => ({ id: name, name, photoUrl });

describe('place order', () => {
  const list = [
    p('17 Upper Boon Keng Market'),
    p('Zoo', 'z.jpg'),
    p('Amoy Street'),
    p('Airport', 'a.jpg'),
  ];

  it('shows pictures first and unit numbers last', () => {
    expect(photosFirst(list).map((x) => x.name)).toEqual([
      'Airport',
      'Zoo',
      'Amoy Street',
      '17 Upper Boon Keng Market',
    ]);
  });

  it('turns the pictures over from day to day, never the split', () => {
    const many = [...'abcdefgh'].map((c) => p(c, `${c}.jpg`)).concat(p('plain'));
    const days = ['Mon', 'Tue', 'Wed', 'Thu'].map((d) => todaysRow(many, d).map((x) => x.name));
    expect(new Set(days.map((d) => d.join())).size).toBeGreaterThan(1);
    days.forEach((d) => expect(d[8]).toBe('plain'));
    expect(todaysRow(many, 'Mon').map((x) => x.name)).toEqual(days[0]);
  });

  it('puts the place itself above shops in it', () => {
    const r = bestMatches(
      [p('Cafe at Jewel', 'x.jpg'), p('Jewel Coffee', 'y.jpg'), p('Jewel')],
      'jewel',
    );
    expect(r.map((x) => x.name)).toEqual(['Jewel', 'Jewel Coffee', 'Cafe at Jewel']);
  });
});
