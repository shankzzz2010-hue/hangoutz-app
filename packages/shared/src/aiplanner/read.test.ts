import { describe, expect, it } from 'vitest';
import { mockProvider } from './llm.ts';
import { parseRules } from './parse.ts';
import { doubt, readRequest, sameName, scrub, UnreadableRequest, type Reading } from './read.ts';

const now = new Date('2026-12-23T04:00:00Z');
const stop = (s: Partial<Reading['stops'][number]>) => ({
  said: '',
  want: '',
  place: '',
  place_said: '',
  near: false,
  after: '',
  before: '',
  at: '',
  time_said: '',
  ...s,
});
const answer = (stops: Array<Partial<Reading['stops'][number]>>, more: Partial<Reading> = {}) =>
  JSON.stringify({
    stops: stops.map(stop),
    start: '',
    start_said: '',
    date: '',
    date_said: '',
    ...more,
  });
const read = (text: string, reply: string, friends?: string[]) => {
  const llm = mockProvider([], reply);
  return readRequest(text, { now, llm, ...(friends ? { friends: async () => friends } : {}) }).then(
    (r) => ({
      ...r,
      calls: llm.calls,
    }),
  );
};

describe('when the model is asked', () => {
  it('never for a request the rules read in full', async () => {
    for (const t of [
      'design me a day out from Toh Guan to a korean place in Jem/westgate and find avengers doomsday showing after 1 and then early dinner at Jem/Westgate with western',
      'halal lunch in Tampines then a library nearby',
      'bfast at amk hub den bowling',
    ])
      expect(doubt(t, parseRules(t, now)), t).toBeNull();
    expect((await read('thai dinner at VivoCity', '{}')).calls).toBe(0);
  });
  it('for typos, other scripts, order words and changes of mind', () => {
    for (const t of [
      'lunhc in bugsi',
      'badminton woodlnds 10am, lunch after',
      '去武吉士吃韩国菜',
      'dinner at nex, but before that a movie',
      'never mind the movie, just dinner at jem',
    ])
      expect(doubt(t, parseRules(t, now)), t).not.toBeNull();
  });
});

describe('the answer is checked against the words', () => {
  const text = 'korena lunhc in bugsi den bowling';
  const good = [
    { said: 'korena lunhc in bugsi', want: 'korean lunch', place: 'Bugis', place_said: 'bugsi' },
    { said: 'bowling', want: 'bowling' },
  ];
  it('uses a faithful one', async () => {
    const r = await read(text, answer(good));
    expect(r.parser).toBe('model');
    expect(r.req.slots.map((s) => [s.kind, s.cuisine, s.mealType, s.container])).toEqual([
      ['meal', ['korean'], 'lunch', { kind: 'area', name: 'Bugis' }],
      ['activity', undefined, undefined, undefined],
    ]);
  });
  it.each([
    ['an added stop', [...good, { said: 'karaoke', want: 'karaoke' }]],
    ['two stops from the same words', [...good, { said: 'bowling', want: 'bowling' }]],
    ['an added place', [good[0]!, { ...good[1]!, place: 'Orchard', place_said: 'bowling' }]],
    ['a dropped stop', [good[0]!]],
    ['a swapped stop', [good[0]!, { said: 'bowling', want: 'karaoke' }]],
    ['two stops in one', [good[0]!, { said: 'bowling', want: 'bowling then dinner' }]],
  ])('refuses %s', async (_, stops) => {
    const r = await read(text, answer(stops));
    expect(r.parser).toBe('rules');
    expect(r.req).toEqual(parseRules(text, now));
  });
  it('leaves out a time nobody wrote', async () => {
    const r = await read(text, answer([good[0]!, { ...good[1]!, at: '15:00', time_said: '3pm' }]));
    expect(r.req.slots.map((s) => s.time)).toEqual([undefined, undefined]);
  });
  it('refuses a lost place, a lost time and a wrong hour', async () => {
    const t = 'smth korean at jem after 3';
    const s = { said: t, want: 'korean food' };
    const at = { place: 'Jem', place_said: 'jem' };
    const ok = { ...s, ...at, after: '15:00', time_said: 'after 3' };
    expect((await read(t, answer([ok]))).parser).toBe('model');
    expect((await read(t, answer([s]))).parser).toBe('rules');
    expect((await read(t, answer([{ ...s, ...at }]))).parser).toBe('rules');
    expect((await read(t, answer([{ ...ok, after: '16:00' }]))).parser).toBe('rules');
  });
  it('keeps the rules when the model fails, talks nonsense or obeys the text', async () => {
    for (const reply of ['', 'Sure! Here you go', '{"stops":"none"}', answer([])])
      expect((await read(text, reply)).parser, reply).toBe('rules');
  });
  it('never lets the model set money, people or diet', async () => {
    const t = 'halal korena dinner for 4, max $20 each';
    const r = await read(t, answer([{ said: 'halal korena dinner', want: 'korean dinner' }]));
    expect(r.parser).toBe('model');
    expect([r.req.group, r.req.budgetPerPerson?.max, r.req.dietary]).toEqual([4, 20, ['halal']]);
  });
});

describe('what the model is sent', () => {
  it('has no contact details, home address or names', () => {
    const t = scrub(
      'dinner with Sarah and Tom at Jem, from Blk 288C Toh Guan Road #12-34 S(603288), call 9123 4567 or me@mail.com, @sarah_t, https://x.co/a?b=1, jun jie coming too',
      ['Jun Jie Tan'],
    );
    expect(t).not.toMatch(/sarah|tom\b|288|12-34|603288|9123|4567|mail|x\.co|jun|jie/i);
    expect(t).toMatch(/dinner with friend at Jem/);
    expect(t).toMatch(/Toh Guan Road/);
  });
  it('keeps places, food and prices', () => {
    const t = 'lunch with Korean food and Jem after, $20, 7.30pm at 313 Somerset';
    expect(scrub(t)).toBe(t);
  });
  it('is only the request, never who asked', async () => {
    let sent = '';
    const llm = mockProvider([], '{}');
    const complete = llm.complete.bind(llm);
    llm.complete = (p, s) => {
      sent = p.user;
      return complete(p, s);
    };
    await readRequest('korena lunhc with ben', { now, llm, friends: async () => ['Ben Lim'] });
    expect(sent).toBe('Request: """korena lunhc with friend"""');
  });
});

it('says so when nobody could read another script, instead of planning a made-up day', async () => {
  await expect(read('去武吉士吃韩国菜 然后看电影', '{}')).rejects.toBeInstanceOf(UnreadableRequest);
  await expect(readRequest('去武吉士吃韩国菜', { now, llm: null })).rejects.toBeInstanceOf(UnreadableRequest); // prettier-ignore
  expect((await read('café lunch in bugis', '{}')).req.slots).toHaveLength(1);
});

it('sameName allows a slip or a short form, never another place', () => {
  for (const [a, b] of [
    ['Bugis', 'bugsi'],
    ['Tiong Bahru', 'tiong baru'],
    ['Woodlands', 'woodlnds'],
    ['Haji Lane', 'haji ln'],
    ['Chinatown', '牛车水'],
    ['AMK Hub', 'amk hub'],
  ] as const)
    expect(sameName(a, b), `${a} ${b}`).toBe(true);
  for (const [a, b] of [
    ['Tampines Mall', 'toa payoh'],
    ['Bishan', 'bugis'],
    ['Orchard', 'there'],
    ['Punggol', 'pasir ris'],
    ['Clementi', '牛车水'],
  ] as const)
    expect(sameName(a, b), `${a} ${b}`).toBe(false);
});
