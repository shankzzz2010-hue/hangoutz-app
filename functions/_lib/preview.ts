/**
 * What a shared link looks like in WhatsApp, Telegram and Instagram. Those apps do not run the app,
 * they read the page's head, so these three addresses get a real title, line and picture. The page
 * itself is the same one everybody gets.
 *
 * It asks the database as a visitor who is not signed in, so anything friends-only, pending or taken
 * down has no preview: the ordinary page comes back instead. Nothing is stored or logged.
 */
export type Env = { ASSETS: { fetch: (r: Request | URL | string) => Promise<Response> } };
export type Ctx = { request: Request; env: Env; params: Record<string, string | string[]> };
export type Preview = { title: string; line: string; image: string | null };
type Db = { url: string; key: string };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\s+/g, ' ');
const short = (s: string, n = 200) =>
  s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`;

export function withPreview(html: string, p: Preview, url: string): string {
  const { origin } = new URL(url);
  const title = escape(short(p.title, 90));
  const line = escape(short(p.line));
  const image = escape(p.image ?? `${origin}/og-link.png`);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${line}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Hangoutz">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${line}">`,
    `<meta property="og:url" content="${escape(url.split(/[?#]/)[0]!)}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join('');
  return (
    html
      .replace(/<title>[\s\S]*?<\/title>/, '')
      .replace(/<meta name="description"[^>]*>/, '')
      // The site's own (scripts/web-headers.mjs, siteHead): this page has better ones.
      .replace(/<meta (?:property="og:|name="twitter:)[^>]*>/g, '')
      .replace('</head>', () => `${tags}</head>`)
  );
}

/** The project's public address and key, written by scripts/build-web.mjs. The demo has none. */
async function database(ctx: Ctx): Promise<Db | null> {
  const r = await ctx.env.ASSETS.fetch(new URL('/link-preview.json', ctx.request.url));
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
  return (await r.json()) as Db;
}

export async function rows<T>(db: Db, query: string): Promise<T[]> {
  const r = await fetch(`${db.url}/rest/v1/${query}`, {
    headers: { apikey: db.key },
    signal: AbortSignal.timeout(2500),
  });
  return r.ok ? ((await r.json()) as T[]) : [];
}

export async function page(ctx: Ctx, find: (db: Db) => Promise<Preview | null>): Promise<Response> {
  const plain = await ctx.env.ASSETS.fetch(new URL('/', ctx.request.url));
  if (!plain.ok) return plain;
  let found: Preview | null = null;
  try {
    const db = await database(ctx);
    if (db) found = await find(db);
  } catch {
    // A preview is a nicety: the page must open whatever happens to it.
  }
  if (!found) return plain;
  const headers = new Headers(plain.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(withPreview(await plain.text(), found, ctx.request.url), { headers });
}
