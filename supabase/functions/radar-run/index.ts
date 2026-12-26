// radar-run (v4 release 6, ADR-068): the weekly read of official pages. The database starts it and
// hands over a run id, which works once and for ten minutes; anything else gets nothing.
//
// It reads only sources an admin switched on after reading their terms, obeys robots.txt, and writes
// drafts for a person to review. It can never put anything live.
import { z } from 'zod';

import { readSource } from '../_shared/kaki/radar.ts';
import { resolve } from '../_shared/dns.ts';
import { handler, HttpError, parseBody, serviceClient } from '../_shared/http.ts';

const bodySchema = z.object({ run: z.string().uuid() });
type Source = { id: string; name: string; url: string; how: string };

Deno.serve(
  handler(async (req) => {
    const { run } = await parseBody(req, bodySchema);
    const db = serviceClient();
    const claim = await db.rpc('radar_claim', { p_run: run });
    if (claim.error || !claim.data) throw new HttpError(403, 'No such run');
    const sources = claim.data as Source[];
    const started = Date.now();
    let read = 0;
    // One at a time and at most two minutes. The oldest read goes first, so the rest have their
    // turn next week.
    for (const s of sources) {
      if (Date.now() - started > 120_000) break;
      const { status, found } = await readSource(s, { fetchFn: fetch, resolve, now: new Date() });
      const saved = await db.rpc('radar_report', {
        p_run: run,
        p_source: s.id,
        p_status: status,
        p_drafts: found,
      });
      if (saved.error) console.error('radar_report', saved.error.code);
      else read += 1;
    }
    return { sources: sources.length, read };
  }),
);
