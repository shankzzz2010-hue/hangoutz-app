/**
 * GET /api/can-show?url=https://...: whether that site lets itself be shown inside ours, from its own
 * headers. A browser cannot tell, it only draws a blank box. Nothing but yes or no comes back, and
 * nothing is stored or logged. Only our own pages may ask.
 */
/** Cinemas whose pages we never read (ADR-061). */
const NEVER = /(^|\.)(shaw\.sg|gv\.com\.sg|hangoutz\.pages\.dev)$/;

/** A public website by name: no numbers, ports, sign-ins or private names. */
export function publicSite(raw: string | null): URL | null {
  try {
    const u = new URL(raw ?? '');
    const ok =
      raw!.length <= 1000 &&
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(u.hostname) &&
      !/\.(local|localhost|internal|lan|home|test|invalid)$/.test(u.hostname) &&
      !NEVER.test(u.hostname);
    return ok ? u : null;
  } catch {
    return null;
  }
}

/** What the site's own headers say about being shown at `origin`. */
export function allowsFraming(h: Headers, origin: string): boolean {
  const policies = (h.get('content-security-policy') ?? '')
    .split(/[;,]/)
    .map((p) => p.trim().toLowerCase().split(/\s+/))
    .filter((p) => p[0] === 'frame-ancestors');
  // Browsers ignore X-Frame-Options when the policy names who may.
  if (policies.length) return policies.every((p) => p.slice(1).some((s) => s === '*' || s === 'https:' || s === origin)); // prettier-ignore
  return !h.get('x-frame-options');
}

const json = (status: number, ok: boolean) =>
  new Response(JSON.stringify({ ok }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600' },
  });

export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json(403, false);
  const here = new URL(request.url);
  let at = publicSite(here.searchParams.get('url'));
  try {
    for (let hop = 0; at && hop < 5; hop++) {
      const r: Response = await fetch(at.href, {
        redirect: 'manual',
        headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; Hangoutz link check)' }, // prettier-ignore
        signal: AbortSignal.timeout(5000),
      });
      await r.body?.cancel();
      const next = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      // Every step is seen by the browser too, but only the last page is drawn.
      if (next) at = publicSite(new URL(next, at).href);
      else return json(200, r.ok && !!r.headers.get('content-type')?.includes('text/html') && allowsFraming(r.headers, here.origin)); // prettier-ignore
    }
  } catch {
    // Slow, down or not reachable: the person can still open it themselves.
  }
  return json(200, false);
}
