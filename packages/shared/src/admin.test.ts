import { describe, expect, it } from 'vitest';

import {
  csvRowToInsert,
  findDuplicates,
  needsCheck,
  normaliseTitle,
  normaliseUrl,
  parseListingsCsv,
  shouldArchive,
  titleSimilarity,
} from './admin.ts';
import { INTEREST_KEYS } from './interests.ts';

const NOW = Date.parse('2026-12-08T04:00:00Z');
const days = (n: number) => new Date(NOW + n * 86_400_000).toISOString();
const base = {
  status: 'published',
  type: 'event',
  startsAt: null,
  endsAt: null,
  registrationDeadline: null,
};

describe('shouldArchive (mirrors listing_is_over in SQL)', () => {
  it('archives a published event that ended over a day ago', () => {
    expect(shouldArchive({ ...base, startsAt: days(-30), endsAt: days(-30) }, NOW)).toBe(true);
    expect(shouldArchive({ ...base, startsAt: days(-0.5) }, NOW)).toBe(false);
  });
  it('never archives a yearly festival (its dates are cleared instead)', () => {
    expect(
      shouldArchive({ ...base, startsAt: days(-30), endsAt: days(-29), tags: ['annual'] }, NOW),
    ).toBe(false);
  });
  it('keeps future events, projects, places and communities', () => {
    expect(shouldArchive({ ...base, startsAt: days(7) }, NOW)).toBe(false);
    for (const type of ['project', 'place', 'community'])
      expect(shouldArchive({ ...base, type, startsAt: days(-90), endsAt: days(-60) }, NOW)).toBe(
        false,
      );
  });
  it('archives an undated listing only 30 days after its deadline', () => {
    expect(
      shouldArchive({ ...base, type: 'programme', registrationDeadline: days(-45) }, NOW),
    ).toBe(true);
    expect(shouldArchive({ ...base, type: 'programme', registrationDeadline: days(-7) }, NOW)).toBe(
      false,
    );
  });
  it('keeps listings with a session still to come, and anything not published', () => {
    expect(shouldArchive({ ...base, startsAt: days(-20), occurrences: [days(5)] }, NOW)).toBe(
      false,
    );
    expect(shouldArchive({ ...base, status: 'pending', startsAt: days(-20) }, NOW)).toBe(false);
  });
});

describe('needsCheck', () => {
  it('flags published real listings not checked in 90 days', () => {
    expect(needsCheck({ status: 'published', isSample: false, verifiedAt: null }, NOW)).toBe(true);
    expect(needsCheck({ status: 'published', isSample: false, verifiedAt: days(-91) }, NOW)).toBe(
      true,
    );
    expect(needsCheck({ status: 'published', isSample: false, verifiedAt: days(-10) }, NOW)).toBe(
      false,
    );
    expect(needsCheck({ status: 'published', isSample: true, verifiedAt: null }, NOW)).toBe(false);
    expect(needsCheck({ status: 'pending', isSample: false, verifiedAt: null }, NOW)).toBe(false);
  });
});

describe('duplicates', () => {
  it('normalises titles and links', () => {
    expect(normaliseTitle('SAMPLE · The Beach Clean-up 2026!')).toBe('beach clean up');
    expect(normaliseUrl('https://www.Example.org/form/?utm=x#top')).toBe('example.org/form');
    expect(titleSimilarity('Beach clean-up', 'beach cleanup')).toBeLessThan(1);
    expect(titleSimilarity('The Beach Clean-up', 'Beach clean up')).toBe(1);
  });
  const existing = [
    {
      id: '1',
      title: 'Beach clean-up at East Coast',
      startsAt: '2026-12-20T01:00:00Z',
      registrationUrl: 'https://forms.gle/abc',
    },
    {
      id: '2',
      title: 'Pottery for beginners',
      startsAt: '2026-12-21T10:00:00Z',
      registrationUrl: null,
    },
    { id: '3', title: 'Youth leadership programme', startsAt: null, registrationUrl: null },
  ];
  it('matches the same registration link', () => {
    const m = findDuplicates(
      {
        title: 'East Coast beach clean-up',
        startsAt: '2026-12-20T02:00:00Z',
        registrationUrl: 'https://forms.gle/abc/',
      },
      existing,
    );
    expect(m.map((x) => [x.id, x.why])).toEqual([['1', 'Same registration link']]);
  });
  it('matches the same name on the same Singapore day, and flags repeats on other days', () => {
    expect(
      findDuplicates(
        { title: 'Pottery for Beginners', startsAt: '2026-12-21T03:00:00Z', registrationUrl: null },
        existing,
      )[0]?.why,
    ).toBe('Same name, same day');
    expect(
      findDuplicates(
        { title: 'Pottery for beginners', startsAt: '2027-01-04T03:00:00Z', registrationUrl: null },
        existing,
      )[0]?.why,
    ).toBe('Same name, different date');
    expect(
      findDuplicates(
        { title: 'Youth Leadership Programme', startsAt: null, registrationUrl: null },
        existing,
      )[0]?.why,
    ).toBe('Same name');
  });
  it('does not match different things or itself', () => {
    expect(
      findDuplicates(
        { title: 'Pottery night market', startsAt: '2026-12-21T03:00:00Z', registrationUrl: null },
        existing,
      ),
    ).toEqual([]);
    expect(
      findDuplicates(
        {
          id: '2',
          title: 'Pottery for beginners',
          startsAt: '2026-12-21T10:00:00Z',
          registrationUrl: null,
        },
        existing,
      ),
    ).toEqual([]);
  });
});

describe('parseListingsCsv', () => {
  const tag = INTEREST_KEYS[0]!;
  const csv = [
    'title,type,category,description,organiser_name,starts_at,price_type,price_min,tags,is_online,external_registration_url,extra',
    `Pottery for beginners,workshop,arts_culture,"Make a bowl, take it home.",Clay Studio,2026-12-21 19:00,paid,25,"${tag}",no,https://example.org/p,x`,
    'No,event,arts_culture,short,X,,,,,,,',
    'Beach clean-up,volunteering,environment,Bring water and a hat.,Crew,,,,,yes,http://insecure.example,',
  ].join('\n');
  it('parses good rows, reads local times as Singapore time, and reports bad ones by line', () => {
    const r = parseListingsCsv(csv);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.row.starts_at).toBe('2026-12-21T19:00:00+08:00');
    expect(r.rows[0]!.row.tags).toEqual([tag]);
    expect(r.rows[0]!.row.source_type).toBe('admin');
    expect(r.errors.map((e) => e.line)).toEqual([1, 3, 4]);
    expect(r.errors[0]!.message).toContain('extra');
    expect(r.errors[2]!.message).toContain('https');
  });
  it('needs the required columns', () => {
    expect(parseListingsCsv('title,type\nA,event').errors[0]!.message).toContain('category');
  });
  it('rejects samples, unknown tags and external rows without a source', () => {
    const r = parseListingsCsv(
      'title,type,category,description,organiser_name,tags,source_type\n' +
        'SAMPLE · x,event,other,Ten letters long.,Org,,\n' +
        'Real thing,event,other,Ten letters long.,Org,not_a_tag,\n' +
        'Real thing,event,other,Ten letters long.,Org,,external\n',
    );
    expect(r.rows).toHaveLength(0);
    expect(r.errors).toHaveLength(3);
  });
  it('turns a row into a pending insert', () => {
    const row = parseListingsCsv(csv).rows[0]!.row;
    const ins = csvRowToInsert(row, { organisationId: null, slugSuffix: 'ab12cd' });
    expect(ins.status).toBe('pending');
    expect(ins.slug).toBe('pottery-for-beginners-ab12cd');
  });
});
