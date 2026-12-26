// GENERATED from packages/shared/src/radar.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Radar (v4 release 6, ADR-068): reads the feeds that official sources publish and turns them into
 * drafts for a person to review. Facts only: title, dates, place, price, link. Never their words
 * about it, their photos or their order. Nothing here is ever live without a person.
 */
import { carefulReader, Refused, safeUrl, type PageDeps } from './aiplanner/page.ts';
import { discoveryParts, type DiscoverCard } from './discover.ts';
import { listingCostBand, placeCostBand } from './explore.ts';
import type { PriceBand } from './constants.ts';
import { DISCOVERY_PART_LABELS, discoveryScore, type DiscoveryPart } from './scores.ts';

export type RadarHow = 'manual' | 'ics' | 'rss' | 'jsonld';
export type FoundEntry = {
  key: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  location: string | null;
  url: string | null;
  price_type: 'free' | 'paid' | null;
  price_min: number | null;
  price_max: number | null;
};

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }; // prettier-ignore
const plain = (s: string | undefined | null, max = 140): string | null => {
  const t = (s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITY[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n >= 32 && n < 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' '; // prettier-ignore
    })
    .replace(/\s+/g, ' ')
    .trim();
  return t ? t.slice(0, max) : null;
};
const link = (raw: string | null | undefined, base?: string) =>
  raw ? (safeUrl(raw.replace(/&amp;/g, '&'), base)?.href ?? null) : null;

const DAY = 86_400_000;
/** The Singapore day of a moment, or the written day when no time is given. */
function sgDay(raw: string): string | null {
  const day = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw.trim());
  if (day) return `${day[1]}-${day[2]}-${day[3]}`;
  // No zone is local time, and local is Singapore here.
  const iso = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw.trim()) ? raw.trim() : `${raw.trim()}+08:00`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** Calendar files. Lines may be folded; a date-only end is the day after the last one. */
export function parseIcs(text: string): FoundEntry[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: FoundEntry[] = [];
  let at: Record<string, { value: string; dateOnly: boolean }> | null = null;
  for (const l of lines) {
    if (/^BEGIN:VEVENT/i.test(l)) at = {};
    else if (/^END:VEVENT/i.test(l) && at) {
      const un = (s?: string) => s?.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
      const when = (k: string) => {
        const v = at![k];
        if (!v) return null;
        const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v.value.trim());
        if (!m) return null;
        const d = `${m[1]}-${m[2]}-${m[3]}`;
        return m[4] ? sgDay(`${d}T${m[4]}:${m[5]}:${m[6]}${m[7] ?? ''}`) : d;
      };
      const name = plain(un(at.SUMMARY?.value));
      const from = when('DTSTART');
      let to = when('DTEND');
      if (to && at.DTEND!.dateOnly) to = new Date(Date.parse(to) - DAY).toISOString().slice(0, 10);
      if (name && from && !/CANCELLED/i.test(at.STATUS?.value ?? ''))
        out.push({
          key: at.UID?.value || `${name}|${from}`,
          name,
          starts_on: from,
          ends_on: to && to > from ? to : null,
          location: plain(un(at.LOCATION?.value)),
          url: link(at.URL?.value),
          price_type: null,
          price_min: null,
          price_max: null,
        });
      at = null;
    } else if (at) {
      const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(l);
      if (m) at[m[1]!.toUpperCase()] = { value: m[3]!, dateOnly: /VALUE=DATE(?!-)/i.test(m[2]!) || /^\d{8}$/.test(m[3]!.trim()) }; // prettier-ignore
    }
  }
  return out;
}

/** RSS and Atom. A post date is not an event date, so dates stay empty for the reviewer. */
export function parseRss(xml: string, base: string): FoundEntry[] {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].flatMap(([, , body]) => {
    const tag = (t: string) =>
      new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}\\s*>`, 'i').exec(body!)?.[1];
    const name = plain(tag('title'));
    const url =
      link(plain(tag('link'), 600), base) ??
      link(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/i.exec(body!)?.[1], base);
    if (!name || !url) return [];
    return [{ key: plain(tag('guid') ?? tag('id'), 600) ?? url, name, starts_on: null, ends_on: null, location: null, url, price_type: null, price_min: null, price_max: null }]; // prettier-ignore
  });
}

type Json = { [k: string]: Json } | Json[] | string | number | boolean | null | undefined;
const obj = (j: Json): Record<string, Json> | null =>
  j && typeof j === 'object' && !Array.isArray(j) ? j : null;
const text = (j: Json) => (typeof j === 'string' ? j : null);

/** The schema.org events a page describes itself with. */
export function parseJsonLd(html: string, base: string): FoundEntry[] {
  const out: FoundEntry[] = [];
  const visit = (j: Json, depth: number): void => {
    if (depth > 6) return;
    if (Array.isArray(j)) return j.forEach((x) => visit(x, depth + 1));
    const o = obj(j);
    if (!o) return;
    const type = [o['@type']].flat().filter((t) => typeof t === 'string');
    if (type.some((t) => /(^|\/)([A-Z]\w*)?(Event|Festival)$/.test(t))) {
      const name = plain(text(o.name));
      const from = text(o.startDate) ? sgDay(text(o.startDate)!) : null;
      const to = text(o.endDate) ? sgDay(text(o.endDate)!) : null;
      const places = [o.location].flat();
      const place = obj(places[0]);
      const prices = [o.offers].flat().flatMap((x) => {
        const f = obj(x);
        return f && (f.priceCurrency == null || f.priceCurrency === 'SGD')
          ? [f.price, f.lowPrice, f.highPrice].flatMap(
              (p) =>
              p != null && p !== '' && Number.isFinite(Number(p)) && Number(p) >= 0 ? [Number(p)] : [], // prettier-ignore
            )
          : [];
      });
      const free = o.isAccessibleForFree === true || (prices.length > 0 && Math.max(...prices) === 0); // prettier-ignore
      const url = link(text(o.url), base) ?? link(base);
      if (name && from && !/Cancelled/i.test(text(o.eventStatus) ?? ''))
        out.push({
          key: text(o['@id']) ?? `${url}|${name}|${from}`,
          name,
          starts_on: from,
          ends_on: to && to > from ? to : null,
          location: plain(place ? text(place.name) : text(places[0])),
          url,
          price_type: free ? 'free' : prices.length ? 'paid' : null,
          price_min: free || !prices.length ? null : Math.min(...prices),
          price_max: free || !prices.length ? null : Math.max(...prices),
        });
    }
    for (const k of ['@graph', 'itemListElement', 'item', 'mainEntity', 'subEvent']) visit(o[k], depth + 1); // prettier-ignore
  };
  for (const m of html.matchAll(
    /<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi,
  ))
    // prettier-ignore
    try {
      visit(JSON.parse(m[1]!) as Json, 0);
    } catch {
      // One broken block says nothing about the others.
    }
  return out;
}

export const MAX_FOUND = 20;
const AGENT = 'hangoutz-radar/1 (+https://hangoutz.pages.dev)';

/** One source: its feed, the entries that are not over, soonest first. Never throws. */
export async function readSource(
  source: { url: string; how: string },
  deps: PageDeps,
): Promise<{ status: string; found: FoundEntry[] }> {
  const url = safeUrl(source.url);
  const parse = { ics: parseIcs, rss: parseRss, jsonld: parseJsonLd }[source.how];
  if (!url || !parse) return { status: 'Nothing to read automatically', found: [] };
  try {
    const { get, body } = carefulReader(deps, 12_000, AGENT);
    const { res, url: at } = await get(url, '*/*', true);
    if (!res.ok) return { status: `The site answered ${res.status}`, found: [] };
    const today = new Date(deps.now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
    const all = parse(await body(res), at.href);
    const seen = new Set<string>();
    const found = all
      .filter((e) => !(e.ends_on ?? e.starts_on) || (e.ends_on ?? e.starts_on)! >= today)
      .filter((e) => !seen.has(e.key) && seen.add(e.key))
      .sort((a, b) => (a.starts_on ?? '9').localeCompare(b.starts_on ?? '9'))
      .slice(0, MAX_FOUND);
    return { status: all.length ? `Read ${all.length}` : 'Read, but nothing in it we understand', found }; // prettier-ignore
  } catch (e) {
    return {
      status: e instanceof Refused ? `Left alone: ${e.message}` : 'Could not be reached',
      found: [],
    };
  }
}

/** A draft in the review, as radar_queue() returns it. */
export type RadarDraft = {
  id: string;
  origin: 'research' | 'source' | 'person';
  target: 'place' | 'event';
  name: string;
  why: string | null;
  description: string | null;
  category: string | null;
  kind: string | null;
  place_id: string | null;
  place_name: string | null;
  place_photo: string | null;
  location_name: string | null;
  address: string | null;
  postal_code: string | null;
  area: string | null;
  region: string | null;
  lat: number | null;
  lng: number | null;
  starts_on: string | null;
  ends_on: string | null;
  opened_on: string | null;
  when_text: string | null;
  price_type: 'free' | 'paid' | 'donation' | 'varies' | null;
  price_min: number | null;
  price_max: number | null;
  price_text: string | null;
  minimum_age: number | null;
  hidden_gem: boolean;
  source_url: string | null;
  source_name: string | null;
  checked_on: string | null;
  photo_path: string | null;
  /** The full address of that photo, or of the place's own. Filled in by the app. */
  photo_url?: string | null;
  photo_credit: string | null;
  photo_source_url: string | null;
  scout: boolean;
  credit_name: string | null;
};

/** Checked more than 90 days ago. */
export type RadarRecheck = {
  kind: 'place' | 'event';
  id: string;
  name: string;
  area: string | null;
  address: string | null;
  description: string | null;
  photo: string | null;
  source_url: string | null;
  checked: string;
};
export type RadarSource = {
  id: string;
  name: string;
  kind: string;
  url: string;
  how: RadarHow;
  active: boolean;
  terms_checked_on: string | null;
  terms_note: string | null;
  last_run_at: string | null;
  last_status: string | null;
  last_found: number | null;
};
export type RadarOverview = {
  goal: number;
  this_week: number;
  last_week: number;
  waiting: number;
  missing: { words: string; area: string; times: number }[];
  sources: RadarSource[];
  scouts: string[];
};

/** places.price_band for a stated price. Null when we do not know: never a guess. */
export function radarPriceBand(
  d: Pick<RadarDraft, 'price_type' | 'price_min' | 'price_max'>,
): PriceBand | null {
  const top = d.price_max ?? d.price_min;
  if (d.price_type === 'free' || d.price_type === 'donation' || top === 0) return 0;
  if (top == null) return null;
  return top <= 10 ? 1 : top <= 25 ? 2 : top <= 50 ? 3 : top <= 75 ? 4 : 5;
}

/** The score Explore would give it, and the reasons, from the draft's own facts. */
export function radarScore(d: RadarDraft, today: string): { score: number; reasons: string[] } {
  const band = radarPriceBand(d);
  const c: DiscoverCard = {
    key: `${d.target}:${d.id}`,
    kind: d.target,
    name: d.name,
    description: d.description ?? '',
    placeKind: d.kind,
    topic: null,
    area: d.area,
    lat: d.lat,
    lng: d.lng,
    photo: d.photo_path || d.place_photo ? 2 : 0,
    costBand:
      d.target === 'place'
        ? band == null
          ? null
          : placeCostBand(band)
        : listingCostBand({
            priceType: d.price_type,
            priceMin: d.price_min,
            priceMax: d.price_max,
          }),
    priceMax: d.price_max,
    startsOn: d.starts_on,
    endsOn: d.ends_on,
    whenText: d.when_text,
    link: d.source_url,
    source: d.source_url,
    checkedOn: d.checked_on,
    minAge: d.minimum_age,
    happening: null,
    facts: {
      common: false,
      openedOn: d.opened_on,
      why: d.why,
      whySource: d.source_url,
      hiddenGem: d.hidden_gem,
      checkedOn: d.checked_on,
    },
  };
  const parts = discoveryParts(c, { today });
  return {
    score: Math.round(discoveryScore(parts, !!d.source_url)),
    reasons: (Object.entries(parts) as [DiscoveryPart, { score: number; why: string }][])
      .sort((a, b) => b[1].score - a[1].score)
      .map(([k, p]) => (p.why === d.why ? DISCOVERY_PART_LABELS[k] : `${DISCOVERY_PART_LABELS[k]}: ${p.why}`)), // prettier-ignore
  };
}

/** What stops this draft from going live, in the order to fix it. Mirrors radar_approve(). */
export function radarBlocks(d: RadarDraft): string[] {
  const out: string[] = [];
  if (!d.source_url) out.push('Add the official page');
  if (!d.why) out.push('Write one line on why it is worth going');
  if (d.target === 'place' && !d.place_id) {
    if (d.lat == null || !d.address || !d.area || !d.region) out.push('Pick where it is');
    if (!d.category) out.push('Pick what kind of place it is');
    if (radarPriceBand(d) == null) out.push('Check the price');
  }
  if (d.target === 'event') {
    if (!d.category) out.push('Pick a category');
    if (!d.starts_on && !d.ends_on && !d.when_text) out.push('Say when it is');
  }
  return out;
}

/** Aim for this many good new ones a week. */
export const RADAR_WEEKLY_GOAL = 15;
