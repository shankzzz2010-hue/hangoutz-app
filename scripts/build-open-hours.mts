/**
 * Builds public/open-hours.json (ADR-106): which of our places have which opening hours.
 *   1. Start the "Read opening hours" and "Fill missing addresses: hours" workflows and save each job's log.
 *   2. npm i --prefix DIR opening_hours      (reads OpenStreetMap's way of writing hours)
 *   3. node scripts/build-open-hours.mts DIR osm.log hours.log
 * A place gets hours only when the name is the same business within 80 m (200 m for exactly the same
 * name). Anything doubtful is left out: no hours are better than somebody else's.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { haversineMetres } from '../packages/shared/src/geo.ts';
import { MRT_STATIONS } from '../packages/shared/src/mrtStations.ts';

const [dir, osmLog, siteLog] = process.argv.slice(2);
if (!dir || !osmLog) throw new Error('usage: build-open-hours.mts DIR osm.log [hours.log]');
const OpeningHoursLib = createRequire(resolve(dir, 'x.js'))('opening_hours');

function unpack(log: string, name: string): any {
  const parts: string[] = [];
  for (const m of readFileSync(log, 'utf8').matchAll(new RegExp(`PACK ${name} (\\d+) (\\S+)`, 'g')))
    parts[Number(m[1])] = m[2]!;
  return JSON.parse(gunzipSync(Buffer.from(parts.join(''), 'base64')).toString());
}

type Ours = { id: string; name: string; lat: number; lng: number; address: string; kinds: string };
const ours: Ours[] = [];
for (const f of ['open-places', 'open-places-rest']) {
  const d = JSON.parse(readFileSync(`public/${f}.json`, 'utf8'));
  for (const r of d.rows)
    ours.push({ id: r[0], name: r[1], lat: r[5], lng: r[6], address: r[4] ?? '', kinds: `${r[2]} ${r[3].map((k: number) => d.kinds[k]).join(' ')}` }); // prettier-ignore
}
const curated = JSON.parse(readFileSync('src/lib/backend/demoContent.json', 'utf8')).places;
// By their short name: the database gives them ids of its own.
for (const p of curated)
  if (p.lat != null) ours.push({ id: p.slug, name: p.name, lat: p.lat, lng: p.lng, address: p.address ?? '', kinds: `${p.category} ${p.kind ?? ''}` }); // prettier-ignore

const words = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f’'`.]/g, '').toLowerCase().replace(/&/g, ' and ').split(/[^\p{L}\p{N}]+/u).filter(Boolean); // prettier-ignore
const malls: { name: string }[] = Object.values(
  JSON.parse(readFileSync('data/curated/onemap-malls.json', 'utf8')),
).flat() as never;
/** Words that say where a branch is, not which business it is. */
const WHERE = new Set([
  ...MRT_STATIONS.flatMap((m) => words(m.name)),
  ...malls.flatMap((m) => words(m?.name ?? '')),
  ...'the and of at in by sg singapore pte ltd llp co outlet branch store blk block road rd street st ave avenue lane drive central north south east west mall plaza centre center point square city building tower level unit junction hub main new public white sands whitesands isetan'.split(' '), // prettier-ignore
]);
const GENERIC = new Set('restaurant cafe coffee shop house kitchen bar bakery food eatery stall gym fitness salon clinic supermarket pizza diner tea departmental stores bistro eating lounge pub grill steamboat lake beach gardens'.split(' ')); // prettier-ignore
/** Typed twice, in Chinese and in English, a name is still one name. */
const latin = (w: string[]) => {
  const l = w.filter((x) => /[a-z]/.test(x));
  return l.join('').length >= 3 ? w.filter((x) => /^[\p{Script=Latin}\p{N}]+$/u.test(x)) : w;
};
const core = (s: string) => {
  const all = latin(words(s.replace(/\(.*?\)|@.*$| - .*$/g, ' ')));
  const w = [...new Set(all.filter((x) => !WHERE.has(x) && !/^\d+$/.test(x)))].sort();
  const own = w.filter((x) => !GENERIC.has(x));
  const first = all.find((x) => x !== 'the' && x !== 'singapore') ?? '';
  return { full: all.join(' '), key: w.join(' '), own: own.join(' '), first, real: own.length > 0 };
};
/** A shop's hours are not those of the cafe inside it. */
const SHOPS = /^(furniture|department_store|mall|supermarket|clothes|books)$/;
/** One letter different in a long name is a typing slip: "Four Season", "Four Seasons". */
function slip(a: string, b: string): boolean {
  if (a === b || Math.min(a.length, b.length) < 11 || Math.abs(a.length - b.length) > 1)
    return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}
const cell = (lat: number, lng: number) => `${Math.floor(lat / 0.002)}:${Math.floor(lng / 0.002)}`;
const grid = new Map<string, (Ours & ReturnType<typeof core>)[]>();
for (const o of ours) {
  const k = cell(o.lat, o.lng);
  grid.set(k, [...(grid.get(k) ?? []), { ...o, ...core(o.name) }]);
}
const near = (lat: number, lng: number) => {
  const [a, b] = cell(lat, lng).split(':').map(Number) as [number, number];
  return [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get(`${a + i}:${b + j}`) ?? []));
};

const DAY = 86_400_000;
const MONDAY = Date.parse('2027-01-11T00:00:00+08:00'); // An ordinary week: no public holiday in it.
const hhmm = (t: number, end = false) => {
  const m = Math.round(((t - MONDAY) % DAY) / 60_000);
  const x = end && m === 0 ? 1440 : m;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}${String(x % 60).padStart(2, '0')}`;
};
/** Open spells of the week, in real time, into our way of writing it. */
function weekOf(spells: [number, number][]): string | null {
  const days: string[][] = Array.from({ length: 7 }, () => []);
  const all = spells.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  for (const [a, b] of all) {
    // A spell of a day or more is cut at each midnight. One that only runs late stays whole.
    let s = a;
    while (s < b) {
      const mid = MONDAY + (Math.floor((s - MONDAY) / DAY) + 1) * DAY;
      const late = b - s < DAY && b - mid <= 8 * 3_600_000;
      const e = b <= mid || late ? b : mid;
      const d = Math.floor((s - MONDAY) / DAY);
      if (d >= 0 && d < 7) days[d]!.push(`${hhmm(s)}-${hhmm(e, e <= mid)}`);
      s = e;
    }
  }
  return days.some((d) => d.length) ? days.map((d) => d.join(',') || '-').join('|') : null;
}
process.env.TZ = 'Asia/Singapore';
function fromOsm(raw: string): string | null {
  if (/"|unknown|sunrise|sunset|week |easter/i.test(raw)) return null;
  try {
    const o = new OpeningHoursLib(raw, { address: { country_code: 'sg', state: '' } });
    const from = new Date(MONDAY - DAY);
    const spans = o.getOpenIntervals(from, new Date(MONDAY + 8 * DAY)) as [Date, Date, boolean, string | undefined][]; // prettier-ignore
    if (spans.some((x) => x[2] || x[3])) return null;
    // Sunday night's hours after midnight belong to the Sunday before, which is not in this week.
    const cut = spans.map(([a, b]): [number, number] => [+a, +b]);
    const inside = cut.filter(([a, b]) => b > MONDAY && a < MONDAY + 7 * DAY);
    const whole = inside.map(([a, b]): [number, number] => [a < MONDAY ? (b - MONDAY <= 8 * 3_600_000 && b - a < DAY ? b : MONDAY) : a, b]); // prettier-ignore
    return weekOf(whole.filter(([a, b]) => b > a));
  } catch {
    return null;
  }
}

type Holiday = 'c' | 'u' | undefined;
const best = new Map<string, { week: string; source: 0 | 1; on: string; score: number; ph: Holiday }>(); // prettier-ignore
const offer = (
  id: string,
  week: string,
  source: 0 | 1,
  on: string,
  score: number,
  ph?: Holiday,
) => {
  // prettier-ignore
  const had = best.get(id);
  if (!had || score > had.score) best.set(id, { week, source, on, score, ph });
};

// OpenStreetMap
const osm = unpack(osmLog, 'osm') as [string, number, number, string, Record<string, string>][];
let read = 0;
const unread: string[] = [];
const used = new Set<string>();
for (const [ref, lat, lng, edited, t] of osm) {
  if (!t.opening_hours) continue;
  const week = fromOsm(t.opening_hours);
  if (!week) {
    unread.push(t.opening_hours);
    continue;
  }
  read++;
  const on = (t['check_date:opening_hours'] ?? t.check_date ?? edited).slice(0, 7);
  // Older than five years is a different world: shops have changed hands since.
  if (on < '2022-01') continue;
  const names = [t.name, t['name:en'], t.brand].filter(Boolean).map((n) => core(n!));
  for (const o of near(lat, lng)) {
    const m = haversineMetres({ lat, lng }, o);
    const same = names.some((n) => n.full === o.full) && o.full.length > 2;
    const like = names.some((n) => n.key && n.key === o.key && n.real && o.real);
    const near60 =
      names.some((n) => n.real && n.own.length > 2 && n.own === o.own && n.first === o.first) &&
      !(SHOPS.test(t.shop ?? '') && /restaurant|cafe/.test(o.kinds));
    const typo = names.some((n) => slip(n.full, o.full));
    if (same ? m > 200 : like ? m > 80 : near60 ? m > 60 : !typo || m > 30) continue;
    used.add(ref);
    offer(o.id, week, 0, on, 1000 - m + (same ? 200 : like ? 0 : -200), /\bPH[^;]*\b(off|closed)\b/.test(t.opening_hours) ? 'c' : undefined); // prettier-ignore
  }
}
console.log('OpenStreetMap: read', read, 'not understood', unread.length, 'matched', used.size, 'to', best.size, 'places'); // prettier-ignore
console.log(unread.slice(0, 15));

// Venues' own websites. A venue's own word beats the map's.
if (siteLog) {
  const web = unpack(siteLog, 'web') as [string, string][];
  const got = unpack(siteLog, 'hours') as Record<string, { hours?: any[] }>;
  const byId = new Map(ours.map((o) => [o.id, o]));
  const NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const mins = (s: unknown) => {
    const m = /^T?(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])m)?/i.exec(String(s ?? '').trim());
    if (!m) return null;
    const h = (Number(m[1]) % (m[3] ? 12 : 25)) + (/p/i.test(m[3] ?? '') ? 12 : 0);
    return h * 60 + Number(m[2]);
  };
  const fromSpec = (n: any): string | null => {
    const spans: [number, number][] = [];
    for (const s of [n.spec].flat().filter(Boolean)) {
      if (typeof s !== 'object' || s.validFrom || s.validThrough) continue;
      const [a, b] = [mins(s.opens), mins(s.closes)];
      if (a === null || b === null) continue;
      const days = [s.dayOfWeek].flat().map((d: unknown) => NAMES.findIndex((x) => x.startsWith(String(d ?? '').toLowerCase().split('/').pop()!.slice(0, 3) || '?'))); // prettier-ignore
      for (const d of days) {
        // 00:00 to 00:00 is how closed is written, and sometimes open all day: it says nothing.
        if (d < 0 || a === b) continue;
        const end = b >= 1439 ? 1440 : b > a ? b : b + 1440;
        spans.push([MONDAY + d * DAY + a * 60_000, MONDAY + d * DAY + end * 60_000]);
      }
    }
    if (spans.length) {
      const week = weekOf(spans);
      // Two days listed do not say the other five are shut.
      return week && week.split('|').filter((d) => d !== '-').length < 5 ? week.replace(/(^|\|)-(?=\||$)/g, '$1') : week; // prettier-ignore
    }
    const text = [n.text]
      .flat()
      .filter((x: unknown) => typeof x === 'string')
      .join('; ');
    return text ? fromOsm(text) : null;
  };
  const PRESET = new Set(['0900-1700', '0000-2359', '0000-2400', '0000-0000'].map((d) => Array(7).fill(d).join('|'))); // prettier-ignore
  let matched = 0;
  const perUrl = new Map<string, number>();
  for (const [, u] of web) perUrl.set(u, (perUrl.get(u) ?? 0) + 1);
  for (const [id, url] of web) {
    const o = byId.get(id);
    const nodes = got[url]?.hours;
    if (!o || !nodes) continue;
    const post = /\b(\d{6})\b/.exec(o.address)?.[1];
    const weeks = nodes.map((n) => ({ n, w: fromSpec(n), post: /\d{6}/.exec(`${n.post} ${n.street}`)?.[0] })).filter((x) => x.w); // prettier-ignore
    const here = weeks.filter((x) => post && x.post === post);
    // One shop, one page, one set of hours and no other address named: they are its own.
    const only = new Set(weeks.map((x) => x.w)).size === 1 && perUrl.get(url) === 1 && weeks.every((x) => !x.post || x.post === post); // prettier-ignore
    const w = new Set(here.map((x) => x.w)).size === 1 ? here[0]!.w! : only ? weeks[0]!.w! : null;
    // What website builders fill in by themselves is nobody's hours.
    if (!w || PRESET.has(w)) continue;
    matched++;
    offer(id, w, 1, new Date().toISOString().slice(0, 7), 5000);
  }
  console.log('Own websites: hours on', Object.values(got).filter((x) => x.hours).length, 'pages, matched', matched); // prettier-ignore
}

// Read by hand from the official page of a place many people pick.
let official = 0;
for (const line of readFileSync('data/curated/official-hours.tsv', 'utf8')
  .trim()
  .split('\n')
  .slice(1)) {
  const [name, week, , checked, holiday] = line.split('\t') as [string, string, string, string, string]; // prettier-ignore
  for (const o of ours) {
    if (!new RegExp(name, 'i').test(o.name.trim())) continue;
    official++;
    offer(o.id, week, 1, checked, 9000, (holiday as Holiday) || undefined);
  }
}
console.log('Official pages:', official, 'places');

// Every public library shuts on public holidays, says the National Library Board.
for (const o of ours) {
  const b = best.get(o.id);
  if (b && /\blibrary\b/i.test(o.name) && /\blibrary\b/.test(o.kinds) && !/universit|polytechnic|college|institut|school|little/i.test(o.name)) b.ph = 'c'; // prettier-ignore
}

const weeks: string[] = [];
const at = new Map<string, number>();
const rows = [...best].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, b]) => {
  if (!at.has(b.week)) at.set(b.week, weeks.push(b.week) - 1);
  return [id, at.get(b.week)!, b.source, b.on, ...(b.ph ? [b.ph] : [])];
}); // prettier-ignore
writeFileSync(
  'public/open-hours.json',
  JSON.stringify({
    about:
      'Opening hours. Source 0: © OpenStreetMap contributors, Open Database Licence (openstreetmap.org/copyright). Source 1: the venue’s own website. Built by scripts/build-open-hours.mts.',
    weeks,
    rows,
  }),
);
console.log(rows.length, 'places with hours,', weeks.length, 'different weeks; all day:', rows.filter((r) => weeks[r[1] as number] === Array(7).fill('0000-2400').join('|')).length); // prettier-ignore
