import { expect, it } from 'vitest';

import { skyOf, weekForecast } from './forecast.ts';

const regions = (text: string, central = text) => ({
  east: { text },
  west: { text },
  central: { text: central },
});
const body = (path: string) =>
  path.includes('four-day')
    ? {
        data: {
          records: [
            {
              forecasts: [
                { timestamp: '2026-12-27T00:00:00+08:00', temperature: { low: 23, high: 31 }, forecast: { text: 'Thundery Showers', summary: 'Afternoon thundery showers' } }, // prettier-ignore
                { timestamp: '2026-12-28T00:00:00+08:00', temperature: { low: 24, high: 33 }, forecast: { text: 'Fair (Day)' } }, // prettier-ignore
              ],
            },
          ],
        },
      }
    : {
        data: {
          records: [
            {
              general: {
                temperature: { low: 24, high: 33 },
                forecast: { text: 'Thundery Showers' },
              },
              periods: [
                { timePeriod: { start: '2026-12-26T06:00:00+08:00', end: '2026-12-26T12:00:00+08:00' }, regions: regions('Cloudy') }, // prettier-ignore
                { timePeriod: { start: '2026-12-26T12:00:00+08:00', end: '2026-12-26T18:00:00+08:00' }, regions: regions('Cloudy', 'Thundery Showers') }, // prettier-ignore
                { timePeriod: { start: '2026-12-26T18:00:00+08:00', end: '2026-12-27T06:00:00+08:00' }, regions: regions('Partly Cloudy (Night)') }, // prettier-ignore
              ],
            },
          ],
        },
      };
const reply = (url: string) => Promise.resolve(new Response(JSON.stringify(body(url))));

it('gives today by its parts, then the next days', async () => {
  const w = await weekForecast(new Date('2026-12-26T14:00:00+08:00'), reply);
  expect(w.map((d) => d.date)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28']);
  // The morning is over, and one wet region is enough to say so.
  expect(w[0]!.parts.map((p) => [p.name, p.sky])).toEqual([
    ['Afternoon', 'storm'],
    ['Night', 'part'],
  ]);
  expect(w[1]).toMatchObject({ sky: 'storm', wet: true, low: 23, high: 31 });
  expect(w[2]).toMatchObject({ sky: 'sun', wet: false });
});

it('says nothing when the service is down', async () => {
  expect(await weekForecast(new Date(), () => Promise.reject(new Error('offline')))).toEqual([]);
});

it('reads the wording NEA uses', () => {
  expect(['Heavy Thundery Showers', 'Light Rain', 'Cloudy', 'Partly Cloudy (Day)', 'Fair & Warm', 'Hazy'].map(skyOf)).toEqual(['storm', 'rain', 'cloud', 'part', 'sun', 'cloud']); // prettier-ignore
});
