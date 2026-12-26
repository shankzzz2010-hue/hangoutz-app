import { describe, expect, it } from 'vitest';

import {
  GOING_NOTE_HOURS,
  NOTE_HOURS,
  NOTE_KINDS,
  NOTE_KIND_LABELS,
  noteBodySchema,
  noteHours,
  noteTimeLeft,
} from './notes.ts';

describe('status notes', () => {
  it('labels every kind', () => {
    for (const k of NOTE_KINDS) expect(NOTE_KIND_LABELS[k]).toBeTruthy();
  });
  it('trims, limits to 60 characters and filters profanity', () => {
    expect(noteBodySchema.parse('  $3 kopi set at Tiong Bahru  ')).toBe(
      '$3 kopi set at Tiong Bahru',
    );
    expect(noteBodySchema.safeParse('   ').success).toBe(false);
    expect(noteBodySchema.safeParse('x'.repeat(61)).success).toBe(false);
    expect(noteBodySchema.safeParse('this is fuck').success).toBe(false);
  });
  it('says how long a note has left', () => {
    const now = Date.parse('2026-12-16T00:00:00Z');
    expect(noteTimeLeft('2026-12-16T05:30:00Z', now)).toBe('5h left');
    expect(noteTimeLeft('2026-12-16T00:20:00Z', now)).toBe('20m left');
    expect(noteTimeLeft('2026-12-15T00:00:00Z', now)).toBe('0m left');
  });
});

describe('noteHours', () => {
  it('keeps going-now notes for 3 hours and the rest for 24', () => {
    expect(noteHours('going')).toBe(GOING_NOTE_HOURS);
    expect(GOING_NOTE_HOURS).toBe(3);
    expect(noteHours('hidden_gem')).toBe(NOTE_HOURS);
  });
});
