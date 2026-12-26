// plan-details: a person asked for the price of a stop. Reads one page of the venue's or event's own
// website, whose address is in our database, and returns the exact words about price, hours and facilities.
// The caller can only name one of our records, never an address. Answers are kept a day.
import { z } from 'zod';

import { readOfficialPage, type PageFacts } from '../_shared/kaki/aiplanner/page.ts';
import { resolve } from '../_shared/dns.ts';
import { handler, HttpError, parseBody, requireUser, serviceClient, userClient } from '../_shared/http.ts'; // prettier-ignore
import { allowDaily, plannerCache } from '../_shared/planner.ts';
import { plannerRateLimit } from '../_shared/planner_http.ts';

const bodySchema = z.object({
  kind: z.enum(['place', 'event']),
  id: z.string().min(1).max(80).regex(/^[\w-]+$/), // prettier-ignore
});

Deno.serve(
  handler(async (req) => {
    await plannerRateLimit(await requireUser(req));
    const { kind, id } = await parseBody(req, bodySchema);
    const svc = serviceClient();
    const now = new Date();
    let url: string | null = null;
    if (kind === 'place') {
      const r = await svc.from('open_places').select('website').eq('id', id).maybeSingle();
      url = r.data?.website ?? null;
    } else {
      const r = await userClient(req)
        .from('opportunities')
        .select('external_information_url, source_url')
        .eq('id', id)
        .eq('status', 'published')
        .maybeSingle();
      url = r.data?.external_information_url ?? r.data?.source_url ?? null;
    }
    if (!url) throw new HttpError(404, 'No website is listed for this stop.');
    const cache = plannerCache(svc);
    const key = `page:2:${kind}:${id}`;
    const hit = (await cache.get(key)) as PageFacts | null;
    if (hit) return hit;
    if (!(await allowDaily(svc, 'web_pages', now)()))
      return { status: 'unreachable', url, checkedAt: now.toISOString(), prices: [], hours: [] };
    const facts = await readOfficialPage(url, { fetchFn: fetch, resolve, now });
    await cache.set(key, facts, facts.status === 'unreachable' ? 900 : 86_400);
    return facts;
  }),
);
