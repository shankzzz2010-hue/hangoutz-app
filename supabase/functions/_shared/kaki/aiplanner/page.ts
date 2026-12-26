// GENERATED from packages/shared/src/aiplanner/page.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Reads one page of a venue's or event's own website when a person asks for its price, and returns
 * the exact words on it, never a guess. The address comes from our own data, not from the person.
 *
 * Safe by rule: public https addresses only, checked again after every redirect; robots.txt and the
 * site's terms are read first; one page, half a megabyte, a few seconds. The page is data: its
 * text is shown as plain words, never followed, run or sent to a model.
 */
import { robotsAllow } from './showfind.ts';

export type PageFacts = {
  status: 'found' | 'nothing' | 'not_allowed' | 'unreachable';
  url: string;
  checkedAt: string;
  prices: string[];
  hours: string[];
  /** What it says is there: showers, lockers, parking. Its own words. Absent in older answers. */
  facilities?: string[];
};

const AGENT = 'hangoutz-planner/3 (+https://hangoutz.pages.dev)';
const MAX_BYTES = 512 * 1024;
const MAX_HOPS = 3;

/** Is this IP address on the public internet? Anything unusual counts as no. */
export function publicIp(ip: string): boolean {
  const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(ip);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number) as [number, number, number, number];
    if ([a, b, c, d].some((n) => n > 255)) return false;
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  // Global IPv6 is 2000::/3, less the ranges that carry another address or are for documentation.
  return (
    /^[23][0-9a-f]{3}:[0-9a-f:]+$/i.test(ip) && !/^(2001:0{0,3}:|2001:db8:|2002:|3fff:)/i.test(ip)
  );
}

/** An https address with a normal public name, or null. Never an IP address, port or password. */
export function safeUrl(raw: string, base?: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*[a-z0-9]$/.test(h)) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(h)) return null; // prettier-ignore
  u.hash = '';
  return u;
}

/** Sites whose terms are known to forbid this, or that are not the venue's own page. */
const NOT_THEIRS =
  /(^|\.)(facebook|instagram|tiktok|twitter|x|linkedin|google|youtube|tripadvisor|foodpanda|grab|deliveroo|shopee|lazada|carousell|klook|shaw|gv|wa|linktr|t)\.(com|sg|me|ee|be|co|com\.sg)$/;

const FORBIDS =
  /(?:\b(?:not|no|without|prohibit\w*|forbid\w*|refrain|never)\b[^.]{0,220}\b(?:scrap(?:e|ing)|spiders?|crawl(?:er|ers|ing)?|robots?|bots?|data[- ]min\w*|automated (?:means|access|devices?|systems?|processes?|tools?|software)|automatic devices?)\b)|(?:\b(?:scraping|crawling|automated access|data mining)\b[^.]{0,80}\b(?:prohibited|forbidden|not (?:allowed|permitted))\b)/i;

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', dollar: '$' }; // prettier-ignore

/** The words a visitor sees, one block to a line. */
export function pageLines(html: string): string[] {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(
      /<\/?(?:p|div|li|ul|ol|h[1-6]|br|tr|table|section|article|dt|dd|header|footer|nav|main|option|button)\b[^>]*>/gi,
      '\n',
    ) // prettier-ignore
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITY[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n >= 32 && n < 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' '; // prettier-ignore
    })
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

const PRICE = /(?:s\$|sgd\s?|\$)\s?(?!0+(?:\.0+)?\b)\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?|\bfree (?:admission|entry|entrance)\b|\b(?:admission|entry|entrance) is free\b/i; // prettier-ignore
const NOT_A_PRICE = /voucher|gift card|deliver|minimum (?:order|spend)|\bmin\.? spend|cashback|discount|donat|raised|prize|\bwin\b|cart|total|salary|off\b/i; // prettier-ignore
const ABOUT_PRICE = /admission|ticket|entry|entrance|adult|child|student|senior|per (?:person|pax|hour|game)|\bpax\b|set lunch|set dinner|buffet|from|weekday|weekend/i; // prettier-ignore
const HOURS =
  /\b(?:mon|tue|wed|thu|fri|sat|sun|daily|weekday|weekend|opening hours|open)\w*\b.*\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s*(?:-|–|—|to|till|until)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/i;

/** At most 160 characters around the match, cut only at spaces, so it stays the page's own words. */
function quote(line: string, re: RegExp): string {
  if (line.length <= 160) return line;
  const i = re.exec(line)?.index ?? 0;
  let a = Math.max(0, i - 80);
  if (a) a = line.indexOf(' ', a) + 1;
  let b = Math.min(line.length, a + 160);
  if (b < line.length) b = Math.max(line.lastIndexOf(' ', b), i + 1);
  return line.slice(a, b);
}

const FACILITY =
  /\b(?:showers?|lockers?|changing rooms?|toilets?|car ?parks?|parking|wi-?fi|wheelchair|barrier[- ]free|water (?:cooler|dispenser|point)s?|air[- ]con\w*|bicycle (?:parking|rental)|nursing rooms?|sheltered|pet[- ]friendly|dogs? (?:allowed|welcome))\b/i;

export function factsIn(html: string): { prices: string[]; hours: string[]; facilities: string[] } {
  const lines = pageLines(html);
  const pick = (xs: string[], n: number) => [...new Set(xs)].slice(0, n);
  // "Adult" on one line and "$12" on the next belong together: the words stay as written.
  const joined = lines.map((l, i) =>
    PRICE.test(l) && !/[a-z]{3,}/i.test(l.replace(PRICE, '')) && lines[i - 1] && lines[i - 1]!.length < 60 // prettier-ignore
      ? `${lines[i - 1]} ${l}`
      : l,
  );
  const prices = joined
    .filter((l) => PRICE.test(l) && !NOT_A_PRICE.test(l))
    .map((l) => quote(l, PRICE));
  return {
    prices: pick([...prices].sort((a, b) => Number(ABOUT_PRICE.test(b)) - Number(ABOUT_PRICE.test(a))), 3), // prettier-ignore
    hours: pick(
      lines.filter((l) => HOURS.test(l)).map((l) => quote(l, HOURS)),
      2,
    ),
    // A menu link on its own ("Parking") says nothing about the place.
    facilities: pick(
      lines
        .filter((l) => FACILITY.test(l) && l.trim().split(/\s+/).length > 2)
        .map((l) => quote(l, FACILITY)),
      4,
    ),
  };
}

export type PageDeps = {
  fetchFn: typeof fetch;
  /** Every address a name points to. Throws or returns none when it cannot be looked up. */
  resolve: (host: string) => Promise<string[]>;
  now: Date;
};

export class Refused extends Error {}

async function body(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const parts: Uint8Array[] = [];
  let n = 0;
  while (n < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, MAX_BYTES - n);
    parts.push(part);
    n += part.length;
  }
  void reader.cancel().catch(() => undefined);
  const all = new Uint8Array(n);
  let i = 0;
  for (const p of parts) {
    all.set(p, i);
    i += p.length;
  }
  return new TextDecoder().decode(all);
}

/** Requests that follow the rules above: public addresses, robots.txt, redirects checked by hand. */
export function carefulReader(deps: PageDeps, ms: number, agent = AGENT) {
  const signal = AbortSignal.timeout(ms);
  const checked = new Set<string>();
  const robots = new Map<string, string>();
  /** One request, following redirects by hand so that every stop on the way is checked. */
  const get = async (
    from: URL,
    accept: string,
    obey: boolean,
  ): Promise<{ res: Response; url: URL }> => {
    // prettier-ignore
    let url = from;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (NOT_THEIRS.test(url.hostname)) throw new Refused('not their own page');
      if (!checked.has(url.hostname)) {
        const ips = await deps.resolve(url.hostname);
        if (!ips.length || !ips.every(publicIp)) throw new Refused('not a public address');
        checked.add(url.hostname);
      }
      if (obey && !robotsAllow(await robotsOf(url), url.pathname + url.search))
        throw new Refused('robots.txt');
      const res = await deps.fetchFn(url.href, { headers: { 'User-Agent': agent, Accept: accept }, redirect: 'manual', signal }); // prettier-ignore
      if (res.status < 300 || res.status >= 400) return { res, url };
      void res.body?.cancel().catch(() => undefined);
      const next = safeUrl(res.headers.get('location') ?? '', url.href);
      if (!next) throw new Refused('redirect to an address that is not public https');
      url = next;
    }
    throw new Refused('too many redirects');
  };
  const robotsOf = async (url: URL): Promise<string> => {
    const known = robots.get(url.host);
    if (known != null) return known;
    const { res } = await get(new URL('/robots.txt', url), 'text/plain', false);
    // No file means no rules. A server that fails or refuses to show its rules is left alone.
    if (!res.ok && ![404, 410].includes(res.status)) throw new Refused('robots.txt unreadable');
    const text = res.ok ? await body(res) : '';
    robots.set(url.host, /<html/i.test(text.slice(0, 500)) ? '' : text);
    return robots.get(url.host)!;
  };
  return { get, body };
}

export async function readOfficialPage(raw: string, deps: PageDeps): Promise<PageFacts> {
  const answer = (status: PageFacts['status'], url: string, more: Partial<PageFacts> = {}) => ({ status, url, checkedAt: deps.now.toISOString(), prices: [], hours: [], ...more }); // prettier-ignore
  const start = safeUrl(raw.replace(/^http:\/\//i, 'https://'));
  if (!start || NOT_THEIRS.test(start.hostname)) return answer('not_allowed', raw);

  const { get } = carefulReader(deps, 9_000);
  try {
    const { res, url } = await get(start, 'text/html', true);
    if ([401, 403, 429, 451].includes(res.status)) return answer('not_allowed', start.href);
    if (!res.ok || !/text\/html/i.test(res.headers.get('content-type') ?? ''))
      return answer('unreachable', start.href);
    const html = await body(res);
    const terms = [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)].find((m) => /terms (?:of|and|&)|terms &amp;|conditions of use|^\s*terms\s*$/i.test(m[2]!.replace(/<[^>]*>/g, ''))); // prettier-ignore
    if (terms) {
      const at = safeUrl(terms[1]!.replace(/&amp;/g, '&'), url.href);
      if (!at) return answer('not_allowed', url.href);
      const t = await get(at, 'text/html', true);
      // Terms that cannot be read might say no.
      if (!t.res.ok || !/text\/html/i.test(t.res.headers.get('content-type') ?? ''))
        return answer('not_allowed', url.href);
      if (FORBIDS.test(pageLines(await body(t.res)).join(' '))) return answer('not_allowed', url.href); // prettier-ignore
    }
    if (FORBIDS.test(pageLines(html).join(' '))) return answer('not_allowed', url.href);
    const facts = factsIn(html);
    return answer(
      facts.prices.length || facts.hours.length || facts.facilities.length ? 'found' : 'nothing',
      url.href,
      facts,
    );
  } catch (e) {
    return answer(e instanceof Refused ? 'not_allowed' : 'unreachable', start.href);
  }
}
