// fill-addresses (ADR-086): a tool, not part of the app. The "Fill missing addresses" workflow puts it
// up with a fresh key, uses it and takes it down again, so it is never left running. `look` asks OneMap
// what stands at the pins of open places that have no proper address. `save` writes addresses a person
// has reviewed, and only where there is still no proper one.
import { z } from 'zod';

import { weakAddress } from '../_shared/kaki/onemap.ts';
import { handler, HttpError, parseBody, serviceClient, sha256Hex } from '../_shared/http.ts';
import { onemapAccess } from '../_shared/planner.ts';

/** The workflow writes today's here. As it stands no key matches. */
const KEY_SHA256 = 'set-by-the-workflow';

const bodySchema = z.object({
  key: z.string().min(32),
  look: z.object({ after: z.string().max(64), n: z.number().int().min(1).max(150) }).optional(),
  save: z
    .array(
      z.object({
        id: z.string().min(8).max(64),
        address: z.string().min(6).max(240).regex(/\d/),
        postal: z
          .string()
          .regex(/^\d{6}$/)
          .nullable(),
      }),
    )
    .max(300)
    .optional(),
});
type Row = { id: string; name: string; address: string | null; postal_code: string | null; lat: number; lng: number }; // prettier-ignore

Deno.serve(
  handler(async (req) => {
    const { key, look, save } = await parseBody(req, bodySchema);
    if ((await sha256Hex(key)) !== KEY_SHA256) throw new HttpError(403, 'No');
    const db = serviceClient();
    if (look) {
      const weak: Row[] = [];
      let after = look.after;
      // Reads on, in id order, until there is a batch of them or no more places.
      for (let page = 0; page < 60 && weak.length < look.n; page++) {
        const { data, error } = await db
          .from('open_places')
          .select('id, name, address, postal_code, lat, lng')
          .gt('id', after)
          .order('id')
          .limit(1000);
        if (error) throw new Error(error.message);
        if (!data.length) return { rows: await ask(weak), next: null };
        for (const r of data as Row[]) {
          if (weak.length === look.n) break;
          after = r.id;
          if (weakAddress(r.address)) weak.push(r);
        }
      }
      return { rows: await ask(weak), next: after };
    }
    let open = 0;
    let kept = 0;
    for (const s of save ?? []) {
      const now = await db.from('open_places').select('address').eq('id', s.id).maybeSingle();
      if (now.error) throw new Error(now.error.message);
      if (!now.data || !weakAddress(now.data.address)) continue;
      const put = await db
        .from('open_places')
        .update({ address: s.address, ...(s.postal ? { postal_code: s.postal } : {}) })
        .eq('id', s.id);
      if (put.error) throw new Error(put.error.message);
      open++;
      // One somebody hearted or planned has its own copy under the same id.
      if (!/^[0-9a-f-]{36}$/i.test(s.id)) continue;
      const own = await db.from('places').select('address').eq('id', s.id).maybeSingle();
      if (own.data && weakAddress(own.data.address)) {
        const p = await db.from('places').update({ address: s.address }).eq('id', s.id);
        if (p.error) throw new Error(p.error.message);
        kept++;
      }
    }
    return { open, kept };
  }),
);

/** What OneMap has at each pin, nearest first, as it says it. Null means it did not answer. */
async function ask(rows: Row[]) {
  const token = await onemapAccess();
  if (!token) throw new HttpError(503, 'OneMap is not set up');
  const get = async (path: string) => {
    for (let go = 0; go < 3; go++) {
      const r = await fetch(`https://www.onemap.gov.sg/api/${path}`, {
        headers: { Authorization: token },
      }).catch(() => null);
      if (r?.ok) return await r.json();
      await r?.body?.cancel();
      await new Promise((done) => setTimeout(done, 2000 * (go + 1)));
    }
    return null;
  };
  const out: unknown[] = [];
  const queue = [...rows];
  const work = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      const near = await get(`public/revgeocode?location=${r.lat},${r.lng}&buffer=60&addressType=All&otherFeatures=N`); // prettier-ignore
      const code = r.postal_code ?? /\b\d{6}\b/.exec(r.address ?? '')?.[0];
      const post = code ? await get(`common/elastic/search?searchVal=${code}&returnGeom=Y&getAddrDetails=Y&pageNum=1`) : undefined; // prettier-ignore
      out.push({
        ...r,
        near: near ? ((near.GeocodeInfo ?? []) as unknown[]).slice(0, 12) : null,
        ...(code
          ? { code, post: post ? ((post.results ?? []) as unknown[]).slice(0, 4) : null }
          : {}),
      });
    }
  };
  // OneMap allows about 250 a minute.
  await Promise.all([work(), work(), work()]);
  return out;
}
