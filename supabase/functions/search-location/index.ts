// search-location: the "where" type-ahead, and the name of a pin dropped on the map. Proxies OneMap (Singapore Land Authority, free) so the
// OneMap account stays server-side. Needs the ONEMAP_EMAIL / ONEMAP_PASSWORD secrets from a free
// OneMap account; without them it answers 503 and the app falls back to places + MRT stations.
// Results are open data (Singapore Open Data Licence), unlike Google Places, so a picked result
// may be stored on a plan stop. Rate limited: 60 searches / minute per user or hashed IP.
import { locationSearchSchema } from '../_shared/kaki/schemas.ts';
import { locationAt, onemapToken, searchLocations } from '../_shared/kaki/onemap.ts';
import {
  callerId,
  clientIp,
  handler,
  HttpError,
  parseBody,
  rpcError,
  serviceClient,
  sha256Hex,
} from '../_shared/http.ts';

// OneMap tokens last about 3 days; reuse one per warm instance and refresh a day early.
let cached: { token: string; until: number } | null = null;
async function token(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const email = Deno.env.get('ONEMAP_EMAIL');
  const password = Deno.env.get('ONEMAP_PASSWORD');
  if (!email || !password) throw new HttpError(503, 'Location search is not set up yet.');
  const t = await onemapToken(email, password);
  cached = { token: t, until: Date.now() + 2 * 86_400_000 };
  return t;
}

Deno.serve(
  handler(async (req) => {
    const input = await parseBody(req, locationSearchSchema);
    const who = (await callerId(req)) ?? (await sha256Hex(clientIp(req)));
    const { data: ok, error } = await serviceClient().rpc('hit_rate_limit', {
      p_key: `loc:${who}`,
      p_max: 60,
      p_window_seconds: 60,
    });
    if (error) throw rpcError(error);
    if (!ok) throw new HttpError(429, 'Slow down a little and try again.');
    try {
      if ('query' in input) return { results: await searchLocations(input.query, await token()) };
      // A dropped pin is looked up and forgotten: it is never logged or stored here.
      return { results: [await locationAt(input.lat, input.lng, await token())] };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      cached = null; // maybe an expired token: the next search logs in again
      console.error('onemap', e instanceof Error ? e.message : e);
      throw new HttpError(502, 'Location search is having a moment. Try again.');
    }
  }),
);
