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
  /** Every place, a page at a time, for checking on a computer. */
  all: z.object({ after: z.string().max(64) }).optional(),
  /** Where OneMap puts these postal codes. */
  codes: z
    .array(z.string().regex(/^\d{6}$/))
    .max(150)
    .optional(),
  /** The same for a block and road, for an address with no postal code we can trust. */
  texts: z.array(z.string().min(4).max(80)).max(150).optional(),
  /** Places that have closed, or may have, and how we know. `null` takes it back. */
  closed: z
    .array(
      z.object({
        id: z.string().min(8).max(64),
        closed: z.enum(['maybe', 'closed']).nullable(),
        why: z.enum(['own_list', 'own_site', 'building', 'checked']).nullable(),
        on: z
          .string()
          .regex(/^\d{4}-\d\d-\d\d$/)
          .nullable()
          .default(null),
      }),
    )
    .max(300)
    .optional(),
  /** Not shown to be where they say, so never in the first fifth of a list. */
  unproven: z.array(z.string().min(8).max(64)).max(300).optional(),
  /** Settled after all: the note comes off. */
  settled: z.array(z.string().min(8).max(64)).max(300).optional(),
  /** Places nothing official could settle. */
  doubt: z.array(z.string().min(8).max(64)).max(300).optional(),
  move: z
    .array(
      z.object({
        id: z.string().min(8).max(64),
        was: z.tuple([z.number(), z.number()]),
        to: z.tuple([z.number().min(1.15).max(1.48), z.number().min(103.6).max(104.1)]),
        why: z.enum(['onemap', 'website', 'two_sources', 'checked']),
        source: z.string().max(300).nullable().default(null),
        address: z.string().min(6).max(240).nullable().default(null),
        postal: z
          .string()
          .regex(/^\d{6}$/)
          .nullable()
          .default(null),
      }),
    )
    .max(300)
    .optional(),
});
type Row = { id: string; name: string; address: string | null; postal_code: string | null; lat: number; lng: number }; // prettier-ignore

Deno.serve(
  handler(async (req) => {
    const { key, look, save, all, codes, texts, move, doubt, closed, settled, unproven } =
      await parseBody(req, bodySchema);
    if ((await sha256Hex(key)) !== KEY_SHA256) throw new HttpError(403, 'No');
    const db = serviceClient();
    if (all) {
      const { data, error } = await db
        .from('open_places')
        .select(
          'id, name, category, kinds, address, postal_code, lat, lng, website, confidence, checked_on, niche',
        ) // prettier-ignore
        .gt('id', all.after)
        .order('id')
        .limit(1000);
      if (error) throw new Error(error.message);
      return { rows: data, next: data.length === 1000 ? data.at(-1)!.id : null };
    }
    const asked = codes ?? texts;
    if (asked) return { found: await where(asked) };
    if (closed) {
      for (const c of closed) {
        const r = await db.from('open_places').update({ closed: c.closed, closed_why: c.why, closes_on: c.on }).eq('id', c.id); // prettier-ignore
        if (r.error) throw new Error(r.error.message);
      }
      return { said: closed.length };
    }
    if (unproven) {
      const r = await db.from('open_places').update({ spot_ok: false }).in('id', unproven);
      if (r.error) throw new Error(r.error.message);
      return { said: unproven.length };
    }
    if (settled) {
      const r = await db
        .from('open_places')
        .update({ pin_doubted: false, spot_ok: true })
        .in('id', settled);
      if (r.error) throw new Error(r.error.message);
      return { said: settled.length };
    }
    if (doubt) {
      const r = await db.from('open_places').update({ pin_doubted: true }).in('id', doubt);
      if (r.error) throw new Error(r.error.message);
      return { said: doubt.length };
    }
    if (move) {
      let moved = 0;
      for (const m of move) {
        const r = await db.rpc('move_open_place', {
          p_id: m.id,
          p_was_lat: m.was[0],
          p_was_lng: m.was[1],
          p_lat: m.to[0],
          p_lng: m.to[1],
          p_why: m.why,
          p_source: m.source,
          p_address: m.address,
          p_postal: m.postal,
        });
        if (r.error) throw new Error(r.error.message);
        if (r.data === true) moved++;
      }
      return { moved };
    }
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

/** Every building OneMap has under each postal code. Null means it did not answer. */
async function where(codes: string[]) {
  const token = await onemapAccess();
  if (!token) throw new HttpError(503, 'OneMap is not set up');
  const out: Record<string, unknown[] | null> = {};
  const queue = [...codes];
  const work = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      out[c] = null;
      for (let go = 0; go < 3 && !out[c]; go++) {
        const r = await fetch(`https://www.onemap.gov.sg/api/common/elastic/search?searchVal=${encodeURIComponent(c)}&returnGeom=Y&getAddrDetails=Y&pageNum=1`, { headers: { Authorization: token } }).catch(() => null); // prettier-ignore
        if (r?.ok) {
          const hits = ((await r.json()) as { results?: Record<string, string>[] }).results ?? [];
          out[c] = hits
            .filter((h) => !/^\d{6}$/.test(c) || h.POSTAL === c)
            .slice(0, 6)
            .map((h) => [
              h.BLK_NO,
              h.ROAD_NAME,
              h.BUILDING,
              Number(h.LATITUDE),
              Number(h.LONGITUDE),
              h.POSTAL,
            ]);
        } else {
          await r?.body?.cancel();
          await new Promise((done) => setTimeout(done, 2000 * (go + 1)));
        }
      }
    }
  };
  // OneMap allows about 250 a minute.
  await Promise.all([work(), work(), work(), work()]);
  return out;
}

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
