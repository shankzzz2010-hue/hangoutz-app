import { describe, expect, it } from 'vitest';

import { geocode, mrtFor, onemapToken, locationAt, searchLocations } from './onemap.ts';

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('onemap', () => {
  it('geocodes and finds the nearest MRT with walk minutes', async () => {
    const calls: string[] = [];
    const r = await geocode('Clementi Mall', 'tok', (url, init) => {
      calls.push(url);
      expect((init?.headers as Record<string, string>).Authorization).toBe('tok');
      // Clementi Mall sits next to EW23 Clementi.
      return reply(200, {
        results: [
          {
            LATITUDE: '1.3149',
            LONGITUDE: '103.7643',
            ADDRESS: '3155 COMMONWEALTH AVENUE WEST',
            POSTAL: '129588',
          },
        ],
      });
    });
    expect(calls[0]).toContain('searchVal=Clementi+Mall');
    expect(r).toMatchObject({ postalCode: '129588', nearestMrt: 'EW23' });
    expect(r!.walkMinutes).toBeGreaterThanOrEqual(1);
    expect(r!.walkMinutes).toBeLessThanOrEqual(3);
  });

  it('returns null when nothing matches or the point is outside Singapore', async () => {
    expect(await geocode('nowhere', 't', () => reply(200, { results: [] }))).toBeNull();
    expect(
      await geocode('x', 't', () =>
        reply(200, {
          results: [{ LATITUDE: '51.5', LONGITUDE: '-0.12', ADDRESS: 'London', POSTAL: 'NIL' }],
        }),
      ),
    ).toBeNull();
  });

  it('surfaces login failures', async () => {
    await expect(
      onemapToken('a@b.c', 'bad', () => reply(401, { error: 'Invalid credentials' })),
    ).rejects.toThrow('Invalid credentials');
    expect(await onemapToken('a@b.c', 'ok', () => reply(200, { access_token: 'abc' }))).toBe('abc');
  });

  it('computes the MRT for hand-typed coordinates', () => {
    expect(mrtFor(1.3333, 103.7422)?.nearestMrt).toBe('EW24');
  });

  it('returns several tidy, de-duplicated locations for a partial query', async () => {
    const hit = (b: string, a: string, lat: string, lng: string, p = '648886') => ({
      BUILDING: b,
      SEARCHVAL: b,
      ADDRESS: a,
      LATITUDE: lat,
      LONGITUDE: lng,
      POSTAL: p,
    });
    const r = await searchLocations('jurong po', 'tok', () =>
      reply(200, {
        results: [
          hit('JURONG POINT', '1 JURONG WEST CENTRAL 2 JURONG POINT', '1.3398', '103.7066'),
          hit('JURONG POINT', '63 JURONG WEST CENTRAL 3 JURONG POINT', '1.3402', '103.7070'),
          hit('NIL', 'SOMEWHERE FAR', '35.6', '139.7'),
          hit('BOON LAY MRT STATION', 'BOON LAY MRT STATION', '1.3387', '103.7058', 'NIL'),
        ],
      }),
    );
    expect(r.map((x) => x.name)).toEqual(['Jurong Point', 'Boon Lay MRT Station']);
    expect(r[0]).toMatchObject({ postalCode: '648886', lat: 1.3398 });
    expect(r[1]!.postalCode).toBeNull();
  });
});

describe('locationAt (a dropped pin)', () => {
  const answer = (rows: unknown[]) =>
    (async () => new Response(JSON.stringify({ GeocodeInfo: rows }))) as unknown as typeof fetch;

  it('names the pin after the nearest building and keeps the pin where it was put', async () => {
    const hit = await locationAt(
      1.3151,
      103.7651,
      't',
      answer([
        {
          BUILDINGNAME: 'FAR MALL',
          BLOCK: '9',
          ROAD: 'FAR ROAD',
          POSTALCODE: '111111',
          LATITUDE: '1.3160',
          LONGITUDE: '103.7660',
        },
        {
          BUILDINGNAME: 'NEAR MALL',
          BLOCK: '3',
          ROAD: 'NEAR AVENUE',
          POSTALCODE: '222222',
          LATITUDE: '1.3151',
          LONGITUDE: '103.7652',
        },
      ]),
    );
    expect(hit).toMatchObject({ name: 'Near Mall', lat: 1.3151, lng: 103.7651 });
    expect(hit.address).toBe('3 Near Avenue, Singapore 222222');
  });

  it('uses the road where there is no building, and says so honestly when there is nothing', async () => {
    const road = await locationAt(
      1.3151,
      103.7651,
      't',
      answer([
        {
          BUILDINGNAME: 'null',
          ROAD: 'QUIET LANE',
          POSTALCODE: 'NIL',
          LATITUDE: '1.3151',
          LONGITUDE: '103.7651',
        },
      ]),
    );
    expect(road).toMatchObject({ name: 'Quiet Lane', postalCode: null });
    const sea = await locationAt(1.3151, 103.7651, 't', answer([]));
    expect(sea.name).toMatch(/^Dropped pin near .+ MRT$/);
    expect(sea.address).toBe('');
  });
});
