import { describe, expect, it } from 'vitest';

import { parseCsv, parsePlacesCsv, placeToCsvRow, PLACE_CSV_COLUMNS, toCsv } from './csv.ts';
import {
  haversineMetres,
  isInSingapore,
  nearestStation,
  offsetMetres,
  walkMinutes,
} from './geo.ts';
import { formatHours, isOpenAt, opensLate, singaporeClock } from './hours.ts';
import { MRT_STATIONS } from './mrtStations.ts';
import { SAMPLE_PLACES } from './samplePlaces.ts';
import {
  castVoteSchema,
  createPlanSchema,
  planActionSchema,
  generateGuestToken,
  generateShareCode,
  guestTokenSchema,
  placeRowSchema,
  SHARE_CODE_RE,
  usernameSchema,
} from './schemas.ts';

const rng = (a: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(a);

describe('geo', () => {
  it('measures Jurong East to Clementi MRT at roughly 3.1 km', () => {
    const je = MRT_STATIONS.find((s) => s.code === 'EW24')!;
    const cl = MRT_STATIONS.find((s) => s.code === 'EW23')!;
    const d = haversineMetres(je, cl);
    expect(d).toBeGreaterThan(2900);
    expect(d).toBeLessThan(3400);
  });

  it('rounds walk minutes up at 80 m per minute', () => {
    expect(walkMinutes(80)).toBe(1);
    expect(walkMinutes(81)).toBe(2);
    expect(walkMinutes(0)).toBe(1);
  });

  it('finds the nearest station', () => {
    const je = MRT_STATIONS.find((s) => s.code === 'EW24')!;
    const n = nearestStation(offsetMetres(je, 100, 100), MRT_STATIONS)!;
    expect(n.station.code).toBe('EW24');
    expect(n.walkMinutes).toBe(2);
    expect(nearestStation(je, [])).toBeNull();
  });

  it('rejects coordinates outside Singapore (including swapped lat/lng)', () => {
    expect(isInSingapore({ lat: 1.33, lng: 103.74 })).toBe(true);
    expect(isInSingapore({ lat: 103.74, lng: 1.33 })).toBe(false);
  });
});

describe('MRT seed', () => {
  it('has every station once, inside Singapore, with valid codes', () => {
    expect(MRT_STATIONS.length).toBe(147);
    expect(new Set(MRT_STATIONS.map((s) => s.code)).size).toBe(MRT_STATIONS.length);
    for (const s of MRT_STATIONS) {
      expect(isInSingapore(s)).toBe(true);
      expect(s.code).toMatch(/^[A-Z]{2}\d{1,2}$/);
    }
  });

  it('uses EW24 for Jurong East (the spec example)', () => {
    const je = MRT_STATIONS.find((s) => s.name === 'Jurong East')!;
    expect(je.code).toBe('EW24');
    expect(je.lines).toEqual(['EW', 'NS']);
  });
});

describe('sample places', () => {
  it('are clearly marked, hidden and valid rows', () => {
    expect(SAMPLE_PLACES.length).toBe(30);
    for (const p of SAMPLE_PLACES) {
      expect(p.name.startsWith('SAMPLE · ')).toBe(true);
      expect(p.status).toBe('hidden');
      expect(placeRowSchema.safeParse(p).success).toBe(true);
    }
    expect(new Set(SAMPLE_PLACES.map((p) => p.slug)).size).toBe(30);
  });
});

describe('hours', () => {
  const sgt = (iso: string) => new Date(`${iso}+08:00`);
  const supper = { fri: [['18:00', '02:00']], sat: [['18:00', '02:00']] } as const;

  it('reads the Singapore clock regardless of the device time zone', () => {
    expect(singaporeClock(new Date('2026-12-06T16:30:00Z'))).toEqual({ day: 1, minutes: 30 });
  });

  it('handles ranges past midnight', () => {
    expect(isOpenAt(supper, sgt('2026-12-04T23:00:00'))).toBe(true); // Fri 23:00
    expect(isOpenAt(supper, sgt('2026-12-05T01:30:00'))).toBe(true); // Sat 01:30, from Fri
    expect(isOpenAt(supper, sgt('2026-12-05T03:00:00'))).toBe(false);
  });

  it('treats missing days as unknown and empty days as closed', () => {
    expect(isOpenAt(null, new Date())).toBeNull();
    expect(isOpenAt({ mon: [] }, sgt('2026-12-07T12:00:00'))).toBe(false); // Monday
    expect(isOpenAt({ wed: [['09:00', '17:00']] }, sgt('2026-12-07T12:00:00'))).toBeNull();
  });

  it('detects open-late places and formats hours', () => {
    expect(opensLate(supper)).toBe(true);
    expect(opensLate({ mon: [['08:00', '18:00']] })).toBe(false);
    expect(formatHours({ sun: [], mon: [['08:00', '18:00']] })).toEqual([
      { day: 'Mon', text: '08:00–18:00' },
      { day: 'Sun', text: 'Closed' },
    ]);
  });
});

describe('schemas', () => {
  it('normalises and validates usernames', () => {
    expect(usernameSchema.parse('  Aisha_R ')).toBe('aisha_r');
    expect(usernameSchema.safeParse('ab').success).toBe(false);
    expect(usernameSchema.safeParse('has space').success).toBe(false);
  });

  it('generates share codes and guest tokens that pass their own schemas', () => {
    for (let i = 0; i < 200; i++) expect(generateShareCode(rng)).toMatch(SHARE_CODE_RE);
    expect(guestTokenSchema.safeParse(generateGuestToken(rng)).success).toBe(true);
  });

  it('validates a timeline plan', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const ok = createPlanSchema.safeParse({
      title: 'Saturday hangout',
      budget_max: 2,
      stops: [
        { starts_at: '2026-12-12T19:00:00+08:00', location: { place_id: id, name: 'Kopi' } },
        {
          location: { name: 'Jurong Lake Gardens', lat: 1.3405, lng: 103.729 },
          note: 'Bring water',
        },
      ],
    });
    expect(ok.success).toBe(true);
    expect(createPlanSchema.safeParse({ title: 'x', budget_max: null, stops: [] }).success).toBe(
      false,
    );
    expect(
      createPlanSchema.safeParse({
        title: 'x',
        budget_max: null,
        stops: [{ location: { name: 'Tokyo', lat: 35.6, lng: 139.7 } }],
      }).success,
    ).toBe(false);
    expect(
      createPlanSchema.safeParse({
        title: 'x',
        budget_max: null,
        stops: [{ location: { name: 'Half', lat: 1.3 } }],
      }).success,
    ).toBe(false);
  });

  it('validates plan actions', () => {
    const base = { share_code: 'Ab3dE5gH', display_name: 'Wei Ling' };
    const stop = '00000000-0000-4000-8000-000000000009';
    const ok = (action: unknown) => planActionSchema.safeParse({ ...base, action }).success;
    expect(ok({ type: 'respond', value: 'yes' })).toBe(true);
    expect(ok({ type: 'respond', value: 'maybe' })).toBe(true);
    expect(ok({ type: 'respond', value: 'sometime' })).toBe(false);
    expect(
      ok({
        type: 'suggest',
        suggestion: { kind: 'edit', stop_id: stop, proposed: { note: 'hi' } },
      }),
    ).toBe(true);
    expect(ok({ type: 'suggest', suggestion: { kind: 'edit', stop_id: stop, proposed: {} } })).toBe(
      false,
    );
    expect(ok({ type: 'suggest', suggestion: { kind: 'remove', stop_id: stop } })).toBe(true);
    expect(ok({ type: 'vote_suggestion', suggestion_id: stop, agree: false })).toBe(true);
  });

  it('validates votes', () => {
    const base = { share_code: 'Ab3dE5gH', display_name: 'Wei Ling' };
    const vote = { place_id: '00000000-0000-4000-8000-000000000001', value: 1 };
    expect(castVoteSchema.safeParse({ ...base, votes: [vote] }).success).toBe(true);
    expect(castVoteSchema.safeParse({ ...base, votes: [{ ...vote, value: 2 }] }).success).toBe(
      false,
    );
    expect(castVoteSchema.safeParse({ ...base, votes: [] }).success).toBe(false);
    expect(castVoteSchema.safeParse({ ...base, share_code: 'short', votes: [vote] }).success).toBe(
      false,
    );
  });
});

describe('csv', () => {
  it('round-trips quotes, commas and newlines', () => {
    const rows = [['a', 'b,c', 'say "hi"', 'two\nlines']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it('parses the seeded places.csv format back into valid rows', () => {
    const text = toCsv([
      PLACE_CSV_COLUMNS as unknown as string[],
      ...SAMPLE_PLACES.map((p) => placeToCsvRow(p)),
    ]);
    const { rows, errors } = parsePlacesCsv(text);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(30);
    expect(rows[0]!.row.tags).toEqual(SAMPLE_PLACES[0]!.tags);
    expect(rows[0]!.row.opening_hours).toEqual(SAMPLE_PLACES[0]!.opening_hours);
  });

  it('reports row-level errors with line numbers', () => {
    const { rows, errors } = parsePlacesCsv(
      'name,slug,category,description,address,area\nGood Cafe,good-cafe,cafe,Our own description.,1 Road Street,Clementi\nBad,Bad Slug,cafe,x,y,z\n',
    );
    expect(rows).toHaveLength(1);
    expect(errors[0]!.line).toBe(3);
  });

  it('lists missing required columns', () => {
    expect(parsePlacesCsv('name\nX\n').errors[0]!.message).toMatch(/Missing column/);
  });
});
