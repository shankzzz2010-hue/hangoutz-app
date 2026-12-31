import { describe, expect, it } from 'vitest';

import { neverCloses, fitsAsk, hear, NO_ASK, type Ask } from './ask.ts';
import { coreOf, wishOf } from './wish.ts';

const TODAY = '2026-12-31';
const talk = (...said: string[]) => said.reduce<Ask>((a, t) => hear(a, t, TODAY), NO_ASK);

describe('a conversation', () => {
  it('keeps the wish and changes the switches', () => {
    expect(talk('steak')).toMatchObject({ want: 'steak', me: false, cheap: false });
    expect(talk('steak', 'cheaper')).toMatchObject({ want: 'steak', cheap: true });
    expect(talk('steak', 'something cheaper please', 'not in a mall')).toMatchObject({ want: 'steak', cheap: true, noMall: true }); // prettier-ignore
    expect(talk('steak', 'near me')).toMatchObject({ want: 'steak', me: true });
    expect(talk('steak', 'i would travel further')).toMatchObject({ want: 'steak', reach: 'far' });
    expect(talk('museums', 'indoors')).toMatchObject({ want: 'museums', sky: 'in' });
  });
  it('reads it all from one line', () => {
    const a = talk('cheap ramen near bugis not in a mall');
    expect(a).toMatchObject({ want: 'ramen', cheap: true, noMall: true, near: { name: 'Bugis' } });
    expect(talk('pokemon in jurong east')).toMatchObject({ want: 'pokemon', near: { name: 'Jurong East' } }); // prettier-ignore
    expect(talk('gardens by the bay')).toMatchObject({ want: 'gardens by the bay', near: null });
    expect(talk('nearest cat cafe')).toMatchObject({ want: 'cat cafe', me: true });
  });
  it('drops the old switches for a new wish, and stays where they are', () => {
    expect(talk('steak near me', 'cheaper', 'pottery')).toMatchObject({ want: 'pottery', me: true, cheap: false }); // prettier-ignore
  });
  it('holds places to the switches', () => {
    const a = { ...NO_ASK, noMall: true, sky: 'in' as const };
    expect(fitsAsk({ name: 'X', address: '#01-02 Tampines Mall' }, a)).toBe(false);
    expect(fitsAsk({ name: 'X', address: '12 Haji Lane', kinds: ['cafe'] }, a)).toBe(true);
    expect(fitsAsk({ name: 'X Park', kinds: ['park'] }, a)).toBe(false);
  });
});

describe('the thing itself', () => {
  it('hears past the politeness', () => {
    expect(coreOf('bro where can i buy a football jersey near me')).toBe('football jersey');
    expect(coreOf('i want to eat ramen today')).toBe('ramen');
  });
  it('is never read as an activity that only sounds like it', () => {
    expect(wishOf('harry potter')?.label).toBe('Harry Potter');
    expect(wishOf('studio ghibli')?.like).toContain('anime');
    expect(wishOf('football jersey')!.fit('Kovan Futsal Pitch', ['soccer_field'])).toBe(0);
    expect(wishOf('pokemon')!.fit('Pokémon Gym - Feet Massager', ['gym'])).toBe(0);
    expect(wishOf('pottery')).toBeNull();
  });
});

it('does not take a break-up for being short of money', () => {
  expect(hear(NO_ASK, 'i just broke up', '2027-01-01')).toMatchObject({
    want: 'i just broke up',
    cheap: false,
  });
  expect(hear(NO_ASK, 'im broke', '2027-01-01').cheap).toBe(true);
});

describe('what nobody recorded is said', () => {
  it('knows the small hours, and only a name that says 24 hours never shuts', () => {
    expect(hear(NO_ASK, 'prata at 3am', '2027-01-01').late).toBe(true);
    expect(hear(NO_ASK, 'prata', '2027-01-01').late).toBeUndefined();
    expect(neverCloses('Srisun Prata Shop 24 Hours')).toBe(true);
    expect(neverCloses('Block 24 Food Centre')).toBe(false);
  });
  it('reads a free gym as a kind of place, and closer as near you', () => {
    expect(hear(NO_ASK, 'free gym', '2027-01-01')).toMatchObject({ want: 'free gym', cheap: false }); // prettier-ignore
    const steak = hear(NO_ASK, 'steak', '2027-01-01');
    expect(hear(steak, 'closer', '2027-01-01')).toMatchObject({ want: 'steak', me: true, reach: 'close' }); // prettier-ignore
    const bugis = hear(NO_ASK, 'steak near bugis', '2027-01-01');
    expect(hear(bugis, 'closer', '2027-01-01')).toMatchObject({ me: false, near: { name: 'Bugis' } }); // prettier-ignore
  });
});
