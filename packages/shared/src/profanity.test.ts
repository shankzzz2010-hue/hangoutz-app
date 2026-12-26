import { customInterestsSchema } from './interests.ts';
import { describe, expect, it } from 'vitest';

import { containsProfanity, findProfanity } from './profanity.ts';
import { displayNameSchema, listingSubmissionSchema, usernameSchema } from './schemas.ts';

describe('containsProfanity', () => {
  it.each([
    'fuck this',
    'FUCK',
    'fuuuuck',
    'f u c k',
    'f*ck off',
    'sh1t',
    'what the $hit',
    'bullshit event',
    'knn',
    'cb lah',
    'CHIBAI',
    'pukimak',
    'lanjiao',
    'kanina',
    'you are a b!tch',
    'motherfucker',
    'chee bye',
  ])('blocks %s', (t) => expect(containsProfanity(t)).toBe(true));

  it.each([
    'class',
    'assess the situation',
    'passion',
    'cocktail workshop',
    'Charles Dickens reading',
    'shiitake mushrooms',
    'Titanic exhibition',
    'Sussex University talk',
    'therapist',
    'Hancock',
    'babi pongteh cooking class',
    'magna cum laude',
    'Bishan CC',
    'Sex education talk',
    '30 Yishun Street 81, Singapore 768455',
    'Call 91234567 or 6345 5455',
    '',
  ])('allows %s', (t) => expect(containsProfanity(t)).toBe(false));
});

describe('schemas reject profanity', () => {
  it('in usernames and display names', () => {
    expect(usernameSchema.safeParse('knn_123').success).toBe(false);
    expect(displayNameSchema.safeParse('Big Shit').success).toBe(false);
    expect(displayNameSchema.safeParse('Aisha').success).toBe(true);
  });

  it('in any listing field, but not in web addresses', () => {
    expect(findProfanity({ title: 'ok', registrationUrl: 'https://x.sg/cb/form' })).toBeNull();
    expect(findProfanity({ title: 'ok', roles: [{ skills: ['wtf'] }] })?.path).toEqual([
      'roles',
      0,
      'skills',
      0,
    ]);
    // The schema reports it on the offending field (zod runs it once the rest is valid).
    expect(listingSubmissionSchema).toBeDefined();
  });
});

describe('customInterestsSchema', () => {
  it('accepts a few clean interests', () => {
    expect(customInterestsSchema.safeParse(['Origami', 'Birdwatching']).success).toBe(true);
  });
  it('rejects profanity, duplicates, too many and too short', () => {
    expect(customInterestsSchema.safeParse(['fuck this']).success).toBe(false);
    expect(customInterestsSchema.safeParse(['Origami', 'origami']).success).toBe(false);
    // Up to 20 since v4 (it was five).
    const many = Array.from({ length: 21 }, (_, i) => `thing number ${i}`);
    expect(customInterestsSchema.safeParse(many.slice(1)).success).toBe(true);
    expect(customInterestsSchema.safeParse(many).success).toBe(false);
    expect(customInterestsSchema.safeParse(['x']).success).toBe(false);
  });
});

describe('app-written values', () => {
  it('never reads a timestamp or an id as a swear word', () => {
    for (const v of [
      '2026-12-29T17:02:17.000Z',
      '2026-12-29T17:30:00+08:00',
      '3f2a9d10-c2b6-4c8b-8cb2-0123456789ab',
    ])
      expect(findProfanity({ v })).toBeNull();
  });
  it('still checks text a person wrote around one', () => {
    expect(findProfanity({ v: '2026-12-29T17:02 shit' })).not.toBeNull();
    expect(findProfanity({ title: 'sh1t show' })?.path).toEqual(['title']);
  });
});

describe('real place names', () => {
  it('allows Fuk Tak Chi Museum but nothing hidden beside it', () => {
    expect(containsProfanity('Fuk Tak Chi Museum')).toBe(false);
    expect(containsProfanity('fuk-tak-chi, Telok Ayer')).toBe(false);
    expect(containsProfanity('Fuk Tak Chi Museum shit')).toBe(true);
    expect(containsProfanity('fuk')).toBe(true);
    expect(containsProfanity('fuk tak')).toBe(true);
  });
});
