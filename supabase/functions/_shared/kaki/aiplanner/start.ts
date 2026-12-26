// GENERATED from packages/shared/src/aiplanner/start.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * start: where someone sets off from. A town, an MRT station or a postal code, sent apart from the
 * request, so it is never read by a model, never part of a cached reading and never hashed. A postal
 * code is close to an address: it is looked up once on OneMap for this plan and then dropped. What
 * comes back says "Start".
 */
import { resolvePoint, type Geocoder, type ResolvedPoint } from './resolve.ts';
import { scrub } from './read.ts';
import type { MallRecord } from './types.ts';

const CODE = String.raw`(?:singapore\s*|s\s*)?\(?(\d{6})\)?`;
const FROM = new RegExp(
  String.raw`[,.;]?\s*\b(?:(?:coming |leaving |starting |start |set(?:ting)? off )?from|start(?:ing)? (?:at|in)|i(?:'m| am) (?:at|in)|we(?:'re| are) (?:at|in)|(?:i |we )?live (?:at|in)|my (?:home|house|place) is(?: at)?)\s+(?:postal(?: code)?\s+)?${CODE}(?!\d)`,
  'i',
);
export const postalCode = (s: string): string | null =>
  new RegExp(String.raw`^\s*(?:postal(?: code)?\s*)?${CODE}\s*$`, 'i').exec(s)?.[1] ?? null;
const ANY_CODE = /(?<!\d)\d{6}(?!\d)/;

export type SplitRequest = {
  text: string;
  start: string | null;
  /** Safe to key a cache or a log on. Null when the words hold something private. */
  publicText: string | null;
};
const plain = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

/** Takes the start out of the request, also when it was typed into the sentence. */
export function splitStart(text: string, start?: string | null): SplitRequest {
  const inText = FROM.exec(text);
  const rest = (inText ? text.replace(FROM, '') : text).trim();
  const given = start?.trim() || (inText ? inText[1]! : null);
  const clean = plain(scrub(rest));
  return {
    text: rest,
    start: given,
    publicText: !ANY_CODE.test(rest) && clean === plain(rest) ? clean : null,
  };
}

/** The point for this plan only. A postal code must match exactly, and its label is just "Start". */
export async function resolveStart(
  start: string,
  geocode: Geocoder,
  fetchedAt: string,
  malls?: readonly MallRecord[],
): Promise<ResolvedPoint | null> {
  const code = postalCode(start);
  if (!code) return resolvePoint(start, geocode, fetchedAt, malls);
  const hits = await geocode(code).catch(() => []);
  const hit = hits.find((h) => h.postalCode === code || h.address.includes(code));
  if (!hit) return null;
  return {
    label: 'Start',
    lat: hit.lat,
    lng: hit.lng,
    address: null,
    prov: {
      source: 'onemap',
      sourceUrl: 'https://www.onemap.gov.sg',
      fetchedAt,
      status: 'verified',
    },
  };
}
