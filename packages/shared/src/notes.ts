/**
 * Status notes (migration 20261222000006): one short note per person, shown to their friends
 * for 24 hours, like "Hidden gem: the rooftop at Pinnacle@Duxton". Keep NOTE_KINDS in step with
 * the check constraint on status_notes.kind.
 */
import { z } from 'zod';

import { containsProfanity, PROFANITY_MESSAGE } from './profanity.ts';

export const NOTE_KINDS = ['hidden_gem', 'good_value', 'going', 'tip', 'free'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  hidden_gem: 'Hidden gem',
  good_value: 'Good value',
  going: 'Going now',
  tip: 'Tip',
  free: 'Free',
};

export const NOTE_MAX = 60;
export const NOTE_HOURS = 24;
/**
 * "Going now" says where someone is about to be, so it lasts 3 hours, not a day: stale
 * whereabouts help nobody and could put someone (often a teenager) at risk. The database
 * enforces the same (migration 20261223000004); keep the two in step.
 */
export const GOING_NOTE_HOURS = 3;

/** How long a note of this kind stays visible to friends. */
export function noteHours(kind: NoteKind): number {
  return kind === 'going' ? GOING_NOTE_HOURS : NOTE_HOURS;
}

export const noteBodySchema = z
  .string()
  .trim()
  .min(1, 'Write a few words')
  .max(NOTE_MAX, `Up to ${NOTE_MAX} characters`)
  .refine((s) => !containsProfanity(s), PROFANITY_MESSAGE);

/** "3h left" style time left on a note, never negative. */
export function noteTimeLeft(expiresAt: string, now: number): string {
  const mins = Math.max(0, Math.round((Date.parse(expiresAt) - now) / 60_000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h left` : `${mins}m left`;
}
