import { describe, expect, it } from 'vitest';
import { defaultDate, parseClock, parseRules, questionFor, clauseContainer } from './parse.ts';

const NOW = new Date('2026-12-18T02:00:00Z'); // Friday 18 Dec 2026, 10:00 in Singapore
const p = (t: string) => parseRules(t, NOW);

describe('parse', () => {
  it('reads test number one as three hard-contained slots and a start', () => {
    const r = p(
      'design me a day out from Toh Guan to a Korean place in Jem/Westgate and find avengers doomsday showing after 1 and then early dinner at Jem/Westgate with western',
    );
    expect(r.start?.label).toBe('Toh Guan');
    expect(r.slots.map((s) => s.kind)).toEqual(['meal', 'movie', 'meal']);
    const [k, m, d] = r.slots;
    expect(k).toMatchObject({
      cuisine: ['korean'],
      mealType: 'lunch',
      containerHardness: 'hard',
      container: { kind: 'venue_set', names: ['Jem', 'Westgate'] },
    });
    expect(m).toMatchObject({ title: 'Avengers Doomsday', time: { notBefore: '13:00' } });
    expect(d).toMatchObject({
      cuisine: ['western'],
      mealType: 'dinner',
      mealModifier: 'early',
      containerHardness: 'hard',
    });
    expect(r.missing).toContain('date');
    expect(r.slots.every((s) => s.userRequested)).toBe(true);
  });

  it('asks only "Which date?" and only when a showtime depends on it', () => {
    const movie = p('watch dune at vivocity after 3');
    expect(questionFor(movie, NOW)?.text).toBe('Which date?');
    expect(questionFor(p('lunch at jem then bowling'), NOW)).toBeNull();
    expect(questionFor(p('watch dune at vivocity tomorrow after 3'), NOW)).toBeNull();
  });

  it('defaults unattended plans to next Saturday', () => {
    expect(defaultDate(NOW)).toBe('2026-12-19');
    expect(defaultDate(new Date('2026-12-19T02:00:00Z'))).toBe('2026-12-26');
  });

  it('parses dates', () => {
    expect(p('dinner tomorrow').date).toBe('2026-12-19');
    expect(p('lunch on sunday').date).toBe('2026-12-20');
    expect(p('lunch next friday').date).toBe('2026-12-25');
    expect(p('brunch on 3 jan').date).toBe('2027-01-03');
    expect(p('karaoke 24/12').date).toBe('2026-12-24');
    expect(p('this weekend bowling').date).toBe('2026-12-19');
  });

  it('reads clocks the way people say them', () => {
    expect(parseClock('1')).toBe('13:00');
    expect(parseClock('11am')).toBe('11:00');
    expect(parseClock('7.30pm')).toBe('19:30');
    expect(parseClock('12am')).toBe('00:00');
    expect(parseClock('9')).toBe('09:00');
  });

  it('reads groups and budgets', () => {
    expect(p('lunch with 3 friends').group).toBe(4);
    expect(p('dinner for 5 people').group).toBe(5);
    expect(p('a date night dinner').group).toBe(2);
    expect(p('lunch under $20 each').budgetPerPerson).toEqual({ max: 20, hard: true });
    expect(p('around $30 for dinner').budgetPerPerson).toEqual({ max: 30, hard: false });
    expect(p('$100 in total for 4 of us, dinner').budgetPerPerson).toEqual({ max: 25, hard: true });
    expect(p('free things to do in tampines').budgetPerPerson).toEqual({ max: 0, hard: true });
  });

  it('named places are hard; only "preferably", "maybe" and "ideally" are soft', () => {
    expect(clauseContainer('lunch at jem')).toMatchObject({
      container: { kind: 'venue_set', names: ['Jem'] },
      hardness: 'hard',
    });
    expect(clauseContainer('lunch preferably at vivocity')?.hardness).toBe('soft');
    expect(clauseContainer('dinner somewhere like tiong bahru')).toMatchObject({
      container: { kind: 'area', name: 'Tiong Bahru' },
      hardness: 'soft',
    });
    expect(clauseContainer('bowling in tampines')?.container).toEqual({
      kind: 'area',
      name: 'Tampines',
    });
    expect(clauseContainer('pottery at solace studios')?.container).toEqual({
      kind: 'venue_set',
      names: ['Solace Studios'],
    });
    expect(clauseContainer('dinner at 7pm')).toBeNull();
    expect(clauseContainer('coffee near bugis mrt')).toMatchObject({
      container: { kind: 'near', name: 'Bugis Mrt', meters: 800 },
      hardness: 'hard',
    });
    expect(clauseContainer('vintage shops along haji lane')?.container).toEqual({
      kind: 'street',
      name: 'Haji Lane',
    });
    expect(clauseContainer('thai in bugis or chinatown')?.container).toEqual({
      kind: 'area',
      name: 'Bugis',
      or: ['Chinatown'],
    });
    expect(clauseContainer('brunch at gardens by the bay')?.container).toMatchObject({
      kind: 'area',
      name: 'Gardens By The Bay',
    });
    expect(clauseContainer('korean food jem')?.container).toMatchObject({ names: ['Jem'] });
  });

  it('keeps dishes, named venues, odd requests and dietary needs', () => {
    expect(p('find laksa in Katong').slots[0]).toMatchObject({ kind: 'meal', dish: 'laksa' });
    expect(p('go to ArtScience Museum in the afternoon').slots[0]).toMatchObject({
      title: 'Museum',
      query: 'artscience museum',
    });
    expect(p('visit National Gallery Singapore').slots[0]).toMatchObject({
      venue: expect.any(String),
    });
    expect(p('find a thrift shop in bugis').slots[0]).toMatchObject({
      kind: 'activity',
      query: 'thrift shop',
    });
    const halal = p('halal lunch in Tampines then dinner at Bedok');
    expect(halal.dietary).toEqual(['halal']);
    expect(halal.slots).toHaveLength(2);
    expect(p('ideally thai for dinner in Bishan').slots[0]).toMatchObject({
      softWhat: true,
      containerHardness: 'hard',
    });
    const near = p('lunch at Novena then coffee nearby').slots[1]!;
    expect(near.container).toMatchObject({ kind: 'near', name: 'Novena' });
  });

  it('reads the wordings the held-out benchmark got wrong', () => {
    const p = (text: string) => parseRules(text, NOW);
    expect(p('start from Bedok, badminton, then lunch').slots.map((s) => s.kind)).toEqual([
      'activity',
      'meal',
    ]);
    expect(p('lunch and bubble tea in Hougang').slots).toHaveLength(2);
    const open = p('bored, take me somewhere in the east');
    expect(open.openEnded).toBe(true);
    expect(open.ideasAt).toMatchObject({ kind: 'area', name: 'East' });
    const tight = p('lunch, a movie and bowling between 1pm and 2pm').slots;
    expect(tight.every((s) => s.time?.notBefore === '13:00' && s.time.notAfter === '14:00')).toBe(
      true,
    );
    const one = p('lunch between 12pm and 1pm, then a museum').slots;
    expect(one[0]!.time).toMatchObject({ notBefore: '12:00', notAfter: '13:00' });
    expect(one[1]!.time).toBeUndefined();
  });

  it('reads the wordings the live benchmark got wrong', () => {
    const kinds = (x: string) => p(x).slots.map((s) => s.dish ?? s.title ?? s.mealType);
    expect(p('arcade at Our Tampines Hub').slots[0]!.container).toMatchObject({
      names: ['Our Tampines Hub'],
    });
    const viv = p('movie at VivoCity in the evening after a seafood dinner nearby').slots;
    expect(viv.map((s) => s.kind)).toEqual(['meal', 'movie']);
    expect(viv[0]!.container).toMatchObject({ kind: 'near', name: 'VivoCity' });
    expect(viv[1]!.container).toMatchObject({ names: ['VivoCity'] });
    const nex = p('movie night at nex with friends after dinner at nex').slots;
    expect(nex.map((s) => s.kind)).toEqual(['meal', 'movie']);
    expect(nex[1]!.title).toBeUndefined();
    expect(kinds('halal dinner near Paya Lebar MRT after bowling')).toEqual(['Bowling', 'dinner']);
    expect(kinds('watch a movie at Jem then dinner after the movie at Jem')).toHaveLength(2);
    expect(kinds('dinner after work in Bugis')).toEqual(['dinner']);
    expect(p('lunch and a museum near Bras Basah').slots[0]).toMatchObject({
      container: { kind: 'near', name: 'Bras Basah' },
      containerHardness: 'soft',
    });
    expect(kinds('start from Bishan, climbing, then japanese lunch')).toEqual([
      'Climbing',
      'lunch',
    ]);
    const bay = p('gardens by the bay at 10am, lunch at Marina Bay Sands, then ArtScience Museum');
    expect(bay.slots).toHaveLength(3);
    expect(bay.slots[0]).toMatchObject({ venue: 'Gardens By The Bay', time: { target: '10:00' } });
    expect(bay.slots[1]!.container).toMatchObject({ names: ['Marina Bay Sands'] });
    // A kind of food we have no list for is still a hard part of the request.
    expect(kinds('ethiopian dinner at Westgate')).toEqual(['ethiopian']);
    expect(kinds('mongolian lunch at Bishan')).toEqual(['mongolian']);
    expect(kinds('a nice quick dinner for 4 friends in Bugis')).toEqual(['dinner']);
    expect(kinds('thrift shopping in Bugis')).toEqual(['Thrift shopping']);
    for (const x of ['date night, nothing fancy', 'bored, want to get out of the house'])
      expect(p(x)).toMatchObject({ openEnded: true, slots: [] });
    expect(p('free things to do in Marina Bay')).toMatchObject({
      openEnded: true,
      ideasAt: { name: 'Marina Bay' },
    });
    expect(kinds('free things to do in Marina Bay then dinner nearby')).toEqual([
      'Something to do',
      'dinner',
    ]);
  });

  it('never adds a slot the user did not ask for', () => {
    expect(p('lunch at jem').slots).toHaveLength(1);
    expect(p('watch a movie at imm').slots).toHaveLength(1);
    expect(
      p('lunch at jem this saturday with 3 friends, budget $30, we are all tired').slots,
    ).toHaveLength(1);
    expect(p('karaoke then supper').slots.map((s) => s.kind)).toEqual(['activity', 'meal']);
    expect(p('karaoke then supper').slots[1]!.mealType).toBe('dinner');
  });

  it('marks "plan a fun day" with no stops as open-ended', () => {
    const r = p('plan a fun day for us');
    expect(r.slots).toEqual([]);
    expect(r.openEnded).toBe(true);
  });

  it('notices rain, transport and travel preferences', () => {
    const r = p('rainy day, indoor stuff, we will drive, less walking please. museum then lunch');
    expect(r.rainy).toBe(true);
    expect(r.transport).toBe('drive');
    expect(r.softPrefs).toEqual(expect.arrayContaining(['indoor', 'less_travel']));
  });
});

describe('parser fixes found by the benchmark', () => {
  const NOW2 = new Date('2026-12-18T02:00:00Z');
  const p = (t: string) => parseRules(t, NOW2);
  it('reads the mall out of "a japanese place in Jem"', () => {
    const r = p('lunch at a japanese place in Jem then bowling');
    expect(r.slots[0]!.container).toEqual({ kind: 'venue_set', names: ['Jem'] });
  });
  it('puts "after a thai dinner" first', () => {
    const r = p('karaoke in the evening after a thai dinner');
    expect(r.slots.map((s) => s.kind)).toEqual(['meal', 'activity']);
  });
  it('fills earlier meals with bare cuisines instead of adding stops', () => {
    const r = p('lunch and dinner at Jem, korean then western');
    expect(r.slots).toHaveLength(2);
    expect(r.slots.map((s) => s.cuisine?.[0])).toEqual(['korean', 'western']);
  });
  it('never takes "after 1" as a film title, and makes a meal after a 1pm film dinner', () => {
    const r = p('a movie after 1 at Jem then ramen at Jem');
    expect(r.slots[0]!.title).toBeUndefined();
    expect(r.slots[1]!.mealType).toBe('dinner');
  });
  it('moves an untimed lunch before an afternoon film', () => {
    const r = p('movie at Jem after 1 and korean lunch at Jem');
    expect(r.slots.map((s) => s.kind)).toEqual(['meal', 'movie']);
  });
  it('a stop with no place borrows a neighbouring mall, never a hawker centre', () => {
    const inMall = p('lunch at Jem, then a library').slots[1]!;
    expect(inMall.container).toEqual({ kind: 'venue_set', names: ['Jem'] });
    expect(inMall.containerHardness).toBe('soft');
    expect(p('lunch at Maxwell Food Centre, then a library').slots[1]!.container).toBeUndefined();
  });
  it('reads "movie after 9" after dinner as 9pm, and "preferably Jem" as soft', () => {
    expect(p('italian dinner, movie after 9').slots[1]!.time?.notBefore).toBe('21:00');
    expect(p('lunch at preferably Jem, korean').slots[0]!.containerHardness).toBe('soft');
  });
  it('names an untyped meal by its own time, and reads dates given as a number only', () => {
    const r = p('sushi at 7 near bugis then dessert');
    expect(r.slots.map((s) => s.mealType)).toEqual(['dinner', 'dessert']);
    expect(p('kbbq in bugis on the 31st').date?.slice(8)).toBe('31');
    expect(p('kbbq in bugis').slots[0]!.dish).toBe('korean bbq');
    expect(p('lunch in bugis 1月5日').date?.slice(5)).toBe('01-05');
  });
  it('puts stops in clock order, and keeps "there" as firm as the place before it', () => {
    const r = p('dinner at nex at 7, but before that catch a movie there after 3');
    expect(r.slots.map((s) => s.kind)).toEqual(['movie', 'meal']);
    const there = p('arcade at Jem then a movie there after 3pm').slots[1]!;
    expect([there.containerHardness, there.title]).toEqual(['hard', undefined]);
    expect(there.container).toEqual({ kind: 'venue_set', names: ['Jem'] });
    expect(p('dinner at 6 then a movie after 5').slots.map((s) => s.kind)).toEqual([
      'meal',
      'movie',
    ]);
  });
  it('tells Bugis+ the mall from Bugis the area', () => {
    const at = (t: string) => p(t).slots[0]!.container;
    expect(at('watch jumanji at Bugis+ after 2pm')).toEqual({
      kind: 'venue_set',
      names: ['Bugis+'],
    });
    expect(at('lunch in Bugis')).toMatchObject({ kind: 'area' });
  });
  it('hears a time with no "at", and leaves ranges and "after 7pm" alone', () => {
    expect(p('dinner in bugis 7pm').slots[0]!.time?.target).toBe('19:00');
    const two = p('movie at jem 2pm then dinner 6pm').slots;
    expect(two.map((s) => s.time?.target)).toEqual(['14:00', '18:00']);
    expect(p('dinner after 7pm in bugis').slots[0]!.time).toEqual({ notBefore: '19:00' });
    expect(p('dinner before 8pm in bugis').slots[0]!.time).toEqual({ notAfter: '20:00' });
    const show = p('light show at marina bay sands 8pm').slots[0]!;
    expect([show.kind, show.title, show.time?.target]).toEqual(['fixed', 'Light Show', '20:00']);
  });
  it('keeps a time out of the place name ("dinner at Jem at 7pm")', () => {
    const r = p('dinner at Jem at 7pm');
    expect(r.slots[0]!.container).toEqual({ kind: 'venue_set', names: ['Jem'] });
    expect(r.slots[0]!.time?.target).toBe('19:00');
    expect(p('lunch in Bugis by 1pm').slots[0]!.container).toEqual({ kind: 'area', name: 'Bugis' });
  });

  it('hears both halves of "museum and beach"', () => {
    const titles = (t: string) =>
      parseRules(t, new Date('2026-12-18T02:00:00Z')).slots.map((x) => x.title ?? x.mealType);
    expect(titles('museum and beach tomorrow')).toEqual(['Museum', 'Beach']);
    expect(titles('lunch and the beach tomorrow')).toEqual(['lunch', 'Beach']);
  });
});
