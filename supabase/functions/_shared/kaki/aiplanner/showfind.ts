// GENERATED from packages/shared/src/aiplanner/showfind.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Showfind (showfind.app): a site that lists Singapore showtimes. Its robots.txt lets anyone read it,
 * and it shows no terms (checked 2026-12-24). Used as a careful guest: only when a person asks for a
 * film, one page per cinema and date, kept 30 minutes, 200 lookups a day at most, and any refusal
 * stops all lookups for a day. robots.txt is read first, every day, and obeyed.
 *
 * It also has a search address for agents, but its answers often leave the times out and show a week
 * of dates without saying whose times they are, so the cinema's own page there is read instead.
 *
 * A time counts only when the page is that cinema's, its chosen day is the day asked about, and the
 * session's timestamp and its written date and time agree. Sessions after midnight are dropped: people
 * mean the night before. The result is "listed", never "verified", and says nothing about seats.
 */
import { allCinemas, type JsonCache, type ShowtimeSource } from './sources.ts';
import type { Showtimes } from './types.ts';

const HOST = 'https://www.showfind.app';
const AGENT = 'hangoutz-planner/3 (+https://hangoutz.pages.dev)';
const KEEP_S = 30 * 60;
const DAY_S = 86_400;

/** Does this robots.txt let any agent, or this one, read `path`? The longest rule that fits wins. */
export function robotsAllow(robots: string, path: string, agent = 'hangoutz-planner'): boolean {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (key === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else {
      open = false;
      if (value) groups.at(-1)?.rules.push({ allow: key === 'allow', path: value });
    }
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.startsWith(a)));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes('*'))).flatMap(
    (g) => g.rules,
  );
  const fits = (rule: string) =>
    new RegExp(
      `^${rule
        .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\$(?!$)/g, '\\$')}`,
    ).test(path);
  const best = rules
    .filter((r) => fits(r.path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}

/** Showfind's own page names, from its sitemap. A cinema that is not here is not looked up. */
const GV = 'bedok bishan bugis century-square cineleisure city-square downtown-east funan grand jurong-point katong paya-lebar suntec-city tampines vivocity yishun'; // prettier-ignore
const SHAW = 'balestier jem jewel lido lot-one nex paya-lebar-quarter waterway-point';

const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `; // prettier-ignore
const tight = (s: string) => flat(s).replace(/ /g, '');

/** "Golden Village (GV Vivocity)" -> "gv-vivocity". Null when the branch is not certain. */
export function showfindPage(cinema: string): string | null {
  const n = cinema.toLowerCase();
  const shaw = /\bshaw\b/.test(n);
  if (!shaw && !/golden village|\bgv\b/.test(n)) return null;
  const hits = (shaw ? SHAW : GV)
    .split(' ')
    .filter((b) => flat(n).includes(flat(b)) || tight(n).endsWith(tight(b)));
  return hits.length === 1 ? `${shaw ? 'shaw-theatres' : 'gv'}-${hits[0]}` : null;
}

/** A cinema some maps only call "Golden Village": the one of that chain in the same mall or postal code. */
export function pageFor(cinema: {
  name: string;
  mallId: string | null;
  address: string | null;
}): string | null {
  const own = showfindPage(cinema.name);
  const postal = /\b\d{6}\b/.exec(cinema.address ?? '')?.[0];
  if (own || !(cinema.mallId || postal)) return own;
  const chain = /\bshaw\b/i.test(cinema.name) ? 'shaw-' : 'gv-';
  if (chain === 'gv-' && !/golden village|\bgv\b/i.test(cinema.name)) return null;
  const pages = allCinemas('')
    .filter((c) => c.mallId === cinema.mallId || (!!postal && !!c.address?.endsWith(postal)))
    .map((c) => showfindPage(c.name))
    .filter((p) => p?.startsWith(chain));
  return pages.length === 1 ? pages[0]! : null;
}

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

type Film = { names: string[]; minutes: number | null; times: string[]; poster: string | null };

/** The poster Showfind shows beside it: a file of its own under /posters/, and nothing else. */
const posterIn = (row: string): string | null => {
  const file = /(?:\/|%2F)posters(?:\/|%2F)([\w-]{4,80}\.(?:jpe?g|png|webp|avif))/i.exec(row)?.[1];
  return file ? `${HOST}/posters/${file}` : null;
};

/** Every film on a cinema's page for that day, or null when it is not surely that cinema and day. */
export function programme(html: string, page: string, date: string): Film[] | null {
  if (!html.includes(`"url":"${HOST}/en/sg/cinemas/${page}/"`)) return null;
  const chosen = /class="date-option selected" href="\?date=(\d{4}-\d{2}-\d{2})/.exec(html)?.[1];
  if (chosen !== date) return null;
  const written = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); // prettier-ignore
  return html
    .split('<article class="movie-row"')
    .slice(1)
    .map((part) => {
      const row = part.split('</article>')[0]!;
      const names = [
        /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(row)?.[1] ?? '',
        ...[...row.matchAll(/class="listing-title"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]!),
      ].map((x) => text(x).replace(/^Listed as /, ''));
      const times = new Set<string>();
      for (const m of row.matchAll(
        /aria-label="([^"]*)"[^>]*><time dateTime="(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^"]*Z)"/g,
      )) {
        const at = new Date(Date.parse(m[2]!) + 8 * 3_600_000); // Singapore, all year round
        if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== date) continue;
        const h = at.getUTCHours();
        const said = `${h % 12 || 12}:${String(at.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
        if (h < 5 || !text(m[1]!).includes(`, ${written}, ${said},`)) continue;
        times.add(at.toISOString().slice(11, 16));
      }
      // "150 min", or "150–151 min" for several versions: allow for the longest.
      const minutes = Number(/<span>(?:\d{2,3}\s*[–-]\s*)?(\d{2,3}) min<\/span>/.exec(row)?.[1]) || null; // prettier-ignore
      return {
        names: names.filter(Boolean),
        minutes,
        times: [...times].sort(),
        poster: posterIn(row),
      };
    });
}

/** The one film they mean. "Avengers" with two Avengers films on is not certain, so it is none. */
export function filmIn(films: Film[], title: string): Film | null {
  const same = films.filter((f) => f.names.some((n) => tight(n) === tight(title)));
  const like = films.filter((f) =>
    f.names.some((n) => flat(n).includes(flat(title)) || tight(n).startsWith(tight(title))),
  );
  const hits = same.length ? same : like;
  return hits.length === 1 ? hits[0]! : null;
}

type Deps = {
  fetchFn: typeof fetch;
  cache: JsonCache;
  now: Date;
  /** Takes one of the day's 200 lookups, or says there are none left. */
  allow: () => Promise<boolean>;
};

/** One cinema's programme for one day: from the cache, else read once, politely. */
function reader(deps: Deps) {
  const get = (path: string) =>
    deps.fetchFn(`${HOST}${path}`, {
      headers: { 'User-Agent': AGENT, Accept: 'text/html, text/plain' },
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
  const stop = () => deps.cache.set('showfind:stop', true, DAY_S);
  return async (
    page: string,
    date: string,
  ): Promise<{ films: Film[] | null; at: string } | null> => {
    if (await deps.cache.get('showfind:stop')) return null;
    const path = `/en/sg/cinemas/${page}/`;
    const key = `showfind:3:${page}:${date}`;
    let found = (await deps.cache.get(key)) as { films: Film[] | null; at: string } | null;
    if (!found) {
      let robots = (await deps.cache.get('showfind:robots')) as string | null;
      if (robots == null) {
        const r = await get('/robots.txt');
        if (!r.ok && r.status !== 404) return (await stop(), null);
        robots = r.ok ? (await r.text()).slice(0, 50_000) : '';
        await deps.cache.set('showfind:robots', robots, DAY_S);
      }
      if (!robotsAllow(robots, path)) return (await stop(), null);
      if (!(await deps.allow())) return null;
      const res = await get(`${path}?date=${date}`);
      if ([401, 403, 429, 451, 503].includes(res.status)) return (await stop(), null);
      if (!res.ok) return null;
      const html = (await res.text()).slice(0, 2_000_000);
      found = { films: programme(html, page, date), at: deps.now.toISOString() };
      await deps.cache.set(key, found, KEEP_S);
    }
    return found;
  };
}

export function showfindSource(deps: Deps): ShowtimeSource {
  const read = reader(deps);
  return async ({ cinema, title, date }): Promise<Showtimes | null> => {
    const page = pageFor(cinema);
    if (!page || tight(title).length < 2 || /^(a )?(film|movie)$/i.test(title.trim())) return null;
    const found = await read(page, date);
    if (!found?.films) return null;
    const film = filmIn(found.films, title);
    return {
      status: film?.times.length ? 'listed' : 'none_found',
      times: film?.times ?? [],
      sourceUrl: `${HOST}/en/sg/cinemas/${page}/?date=${date}`,
      fetchedAt: found.at,
      runtimeMinutes: film?.minutes ?? null,
    };
  };
}

export type FilmNow = {
  /** Its poster on Showfind, shown from there. */
  poster?: string | null;
  title: string;
  minutes: number | null;
  cinemas: number;
};
export type FilmsNow = { date: string; films: FilmNow[]; sourceUrl: string; fetchedAt: string };

/** Big cinemas in each part of the island, one of each chain or more: between them, what is on. */
const LOOK_AT = ['gv-vivocity', 'shaw-theatres-jewel', 'gv-suntec-city', 'shaw-theatres-nex', 'gv-jurong-point']; // prettier-ignore

/**
 * What is on in cinemas that day (ADR-073): the programmes of five big cinemas put together, kept six
 * hours. A film counts only with a session left to go to. Most widely shown first.
 */
export async function filmsNow(deps: Deps, date: string): Promise<FilmsNow | null> {
  const key = `showfind:films:2:${date}`;
  const kept = (await deps.cache.get(key)) as FilmsNow | null;
  if (kept) return kept;
  const read = reader(deps);
  const by = new Map<string, FilmNow>();
  let answered = 0;
  // One at a time: a guest does not knock on five doors at once.
  for (const page of LOOK_AT) {
    const got = await read(page, date).catch(() => null);
    if (!got?.films) continue;
    answered++;
    for (const f of got.films) {
      const title = f.names[0];
      if (!title || !f.times.length) continue;
      const k = tight(title);
      const x = by.get(k) ?? { title, minutes: f.minutes, cinemas: 0, poster: f.poster };
      by.set(k, {
        ...x,
        minutes: x.minutes ?? f.minutes,
        poster: x.poster ?? f.poster,
        cinemas: x.cinemas + 1,
      });
    }
  }
  if (!answered || !by.size) return null;
  const out: FilmsNow = {
    date,
    films: [...by.values()]
      .sort((a, b) => b.cinemas - a.cinemas || a.title.localeCompare(b.title))
      .slice(0, 40),
    sourceUrl: `${HOST}/en/sg/movies/`,
    fetchedAt: deps.now.toISOString(),
  };
  await deps.cache.set(key, out, 6 * 3600);
  return out;
}
