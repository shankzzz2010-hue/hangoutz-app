import { describe, expect, it } from 'vitest';

import { listingFreshness, whenLabel } from './opportunities.ts';
import { discoveryParts } from './discover.ts';
import {
  parseIcs,
  parseJsonLd,
  parseRss,
  radarBlocks,
  radarPriceBand,
  radarScore,
  readSource,
  type RadarDraft,
} from './radar.ts';

const draft = (d: Partial<RadarDraft> = {}): RadarDraft => ({
  id: '1', origin: 'research', target: 'place', name: 'Print Room', why: 'Print your own poster here.',
  description: 'A print studio.', category: 'workshop', kind: 'workshop', place_id: null, place_name: null,
  place_photo: null, location_name: null, address: '1 Test St', postal_code: null, area: 'Queenstown',
  region: 'central', lat: 1.3, lng: 103.8, starts_on: null, ends_on: null, opened_on: null, when_text: null,
  price_type: 'paid', price_min: 20, price_max: 30, price_text: null, minimum_age: null, hidden_gem: false,
  source_url: 'https://example.com/print', source_name: 'Print Room', checked_on: '2026-12-25', photo_path: null,
  photo_credit: null, photo_source_url: null, scout: false, credit_name: null, ...d,
}); // prettier-ignore

describe('calendar files', () => {
  it('reads folded lines, zones, whole days and escapes', () => {
    const [a, b] = parseIcs(
      [
        'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:one', 'SUMMARY:Night walk\\, with', '  a guide',
        'DTSTART:20270108T170000Z', 'DTEND:20270108T190000Z', 'LOCATION:Fort Canning', 'URL:https://example.com/walk',
        'END:VEVENT', 'BEGIN:VEVENT', 'UID:two', 'SUMMARY:Book fair', 'DTSTART;VALUE=DATE:20270110',
        'DTEND;VALUE=DATE:20270113', 'END:VEVENT', 'BEGIN:VEVENT', 'SUMMARY:Off', 'STATUS:CANCELLED',
        'DTSTART:20270110', 'END:VEVENT', 'END:VCALENDAR',
      ].join('\r\n'), // prettier-ignore
    );
    // 17:00 UTC is 1am the next day in Singapore.
    expect(a).toMatchObject({ key: 'one', name: 'Night walk, with a guide', starts_on: '2027-01-09', ends_on: null, url: 'https://example.com/walk' }); // prettier-ignore
    expect(b).toMatchObject({ name: 'Book fair', starts_on: '2027-01-10', ends_on: '2027-01-12' });
    expect(parseIcs('BEGIN:VEVENT\nSUMMARY:Off\nSTATUS:CANCELLED\nDTSTART:20270110\nEND:VEVENT')).toEqual([]); // prettier-ignore
  });
});

describe('RSS and Atom', () => {
  it('takes the title and link, and never calls a post date an event date', () => {
    const rss = '<rss><item><title><![CDATA[New show &amp; tell]]></title><link>https://example.com/a</link><pubDate>Fri, 25 Dec 2026 00:00:00 GMT</pubDate><description>Their words</description></item></rss>'; // prettier-ignore
    expect(parseRss(rss, 'https://example.com')).toEqual([
      expect.objectContaining({ name: 'New show & tell', url: 'https://example.com/a', starts_on: null }), // prettier-ignore
    ]);
    expect(JSON.stringify(parseRss(rss, 'https://example.com'))).not.toContain('Their words');
    expect(parseRss('<feed><entry><title>Hi there</title><link href="/b"/></entry></feed>', 'https://example.com/')[0]!.url).toBe('https://example.com/b'); // prettier-ignore
    expect(parseRss('<item><title>x</title><link>javascript:alert(1)</link></item>', 'https://example.com')).toEqual([]); // prettier-ignore
  });
});

describe('events a page describes', () => {
  const page = (j: unknown) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`;
  it('reads name, days, place and price', () => {
    const got = parseJsonLd(
      page({ '@graph': [{ '@type': 'ExhibitionEvent', name: 'Paper &amp; Ink', startDate: '2027-01-05', endDate: '2027-02-01T18:00:00+08:00', location: { name: 'STPI' }, url: '/ink', offers: [{ price: '12', priceCurrency: 'SGD' }, { price: 8 }] }] }), // prettier-ignore
      'https://example.com/whats-on',
    );
    expect(got).toEqual([
      { key: 'https://example.com/ink|Paper & Ink|2027-01-05', name: 'Paper & Ink', starts_on: '2027-01-05', ends_on: '2027-02-01', location: 'STPI', url: 'https://example.com/ink', price_type: 'paid', price_min: 8, price_max: 12 }, // prettier-ignore
    ]);
  });
  it('says nothing about a price it was not given, and survives rubbish', () => {
    expect(parseJsonLd(page({ '@type': 'Event', name: 'Talk', startDate: '2027-01-05', offers: { price: '20', priceCurrency: 'USD' } }), 'https://example.com')[0]).toMatchObject({ price_type: null, price_min: null }); // prettier-ignore
    expect(parseJsonLd(page({ '@type': 'Event', name: 'Talk', startDate: '2027-01-05', offers: { price: 0 } }), 'https://example.com')[0]!.price_type).toBe('free'); // prettier-ignore
    expect(parseJsonLd('<script type="application/ld+json">{oops</script>', 'https://example.com')).toEqual([]); // prettier-ignore
    expect(parseJsonLd(page({ '@type': 'Article', name: 'x', startDate: '2027-01-05' }), 'https://example.com')).toEqual([]); // prettier-ignore
  });
});

describe('reading a source', () => {
  const deps = (files: Record<string, { status?: number; body: string }>) => {
    const asked: string[] = [];
    return {
      asked,
      now: new Date('2026-12-25T00:00:00Z'),
      resolve: async () => ['93.184.216.34'],
      fetchFn: (async (u: string) => {
        asked.push(u);
        const f = files[u];
        return new Response(f?.body ?? '', { status: f?.status ?? (f ? 200 : 404) });
      }) as unknown as typeof fetch,
    };
  };
  const ics = 'BEGIN:VEVENT\nUID:a\nSUMMARY:Soon\nDTSTART:20270110\nEND:VEVENT\nBEGIN:VEVENT\nUID:b\nSUMMARY:Over\nDTSTART:20261201\nEND:VEVENT'; // prettier-ignore
  it('keeps what is not over', async () => {
    const r = await readSource({ url: 'https://example.com/cal.ics', how: 'ics' }, deps({ 'https://example.com/cal.ics': { body: ics } })); // prettier-ignore
    expect(r.found.map((f) => f.name)).toEqual(['Soon']);
  });
  it('leaves a site alone when robots.txt says so, or cannot be read', async () => {
    const no = deps({ 'https://example.com/robots.txt': { body: 'User-agent: *\nDisallow: /' }, 'https://example.com/cal.ics': { body: ics } }); // prettier-ignore
    expect(await readSource({ url: 'https://example.com/cal.ics', how: 'ics' }, no)).toEqual({ status: 'Left alone: robots.txt', found: [] }); // prettier-ignore
    expect(no.asked).toEqual(['https://example.com/robots.txt']);
    const broken = deps({ 'https://example.com/robots.txt': { status: 503, body: '' } });
    expect((await readSource({ url: 'https://example.com/cal.ics', how: 'ics' }, broken)).found).toEqual([]); // prettier-ignore
  });
  it('never reads a manual source or an unsafe address', async () => {
    const d = deps({});
    await readSource({ url: 'https://example.com/', how: 'manual' }, d);
    await readSource({ url: 'http://example.com/', how: 'rss' }, d);
    await readSource({ url: 'https://127.0.0.1/', how: 'rss' }, d);
    expect(d.asked).toEqual([]);
  });
});

describe('the review', () => {
  it('prices are what was stated or nothing', () => {
    expect(radarPriceBand(draft())).toBe(3);
    expect(radarPriceBand(draft({ price_type: 'free', price_min: null, price_max: null }))).toBe(0);
    expect(radarPriceBand(draft({ price_type: null, price_min: null, price_max: null }))).toBeNull(); // prettier-ignore
  });
  it('says what is missing', () => {
    expect(radarBlocks(draft())).toEqual([]);
    expect(radarBlocks(draft({ source_url: null, price_type: null, price_min: null, price_max: null }))).toEqual(['Add the official page', 'Check the price']); // prettier-ignore
    expect(radarBlocks(draft({ target: 'event' }))).toEqual(['Say when it is']);
    expect(radarBlocks(draft({ target: 'event', when_text: 'Saturdays' }))).toEqual([]);
  });
  it('scores with reasons, and lower without a source', () => {
    const full = radarScore(draft({ hidden_gem: true }), '2026-12-25');
    const none = radarScore(draft({ source_url: null, checked_on: null }), '2026-12-25');
    expect(full.score).toBeGreaterThan(none.score);
    expect(full.reasons).toContain('Checked: We hold the page it comes from');
    expect(none.reasons.join()).not.toMatch(/Checked/);
  });
});

describe('things that happen every week', () => {
  const l = { type: 'event', status: 'published', startsAt: null, endsAt: null, registrationOpensAt: null, registrationDeadline: null, verifiedAt: null } as const; // prettier-ignore
  const now = Date.parse('2026-12-25T00:00:00Z');
  it('say when, not that they are yearly or unconfirmed', () => {
    expect(whenLabel({ ...l, whenText: 'Saturdays, 7.30am' }, now)).toBe('Saturdays, 7.30am');
    expect(listingFreshness({ ...l, whenText: 'Saturdays, 7.30am' }, now).label).toBe('Runs regularly'); // prettier-ignore
    expect(listingFreshness(l, now).label).toBe('Dates to be confirmed');
    expect(whenLabel({ ...l, endsAt: '2027-03-31T15:59:00Z' }, now)).toBe('Until 31 Mar');
    const card = { key: 'event:1', kind: 'event', name: 'parkrun', description: 'A run.', placeKind: null, topic: null, area: null, lat: null, lng: null, photo: 0, costBand: 'free', priceMax: null, startsOn: null, endsOn: null, link: null, source: null, checkedOn: null, minAge: null, happening: null, facts: null } as const; // prettier-ignore
    expect(discoveryParts(card, { today: '2026-12-25' }).local?.why).toBe('Comes back every year');
    expect(discoveryParts({ ...card, whenText: 'Saturdays' }, { today: '2026-12-25' }).local).toBeUndefined(); // prettier-ignore
  });
});
