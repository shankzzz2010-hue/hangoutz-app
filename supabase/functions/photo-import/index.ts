// photo-import (ADR-076): puts freely licensed photos into our own storage. The database starts it
// when a photo is waiting or a place is due for its weekly search.
//
// It needs no login because it takes no input: it only does work the database hands out, once each,
// from fixed hosts. The search queues a photo only when photoFits() is certain it is that place.
import { photoCredit, photoFits, type PhotoFile } from '../_shared/kaki/photoMatch.ts';

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const AUTH = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const AGENT = 'HangoutzPhotos/1.0 (https://hangoutz.pages.dev)';
const HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org', 'live.staticflickr.com'];
const MAX_BYTES = 5_000_000;

type Place = { slug: string; name: string; lat: number; lng: number; wanted: number };
type Job = { id: string; bucket: string; path: string; url: string; thumb_url: string };

async function rpc(name: string, body: unknown) {
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { ...AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return res.status === 204 ? null : await res.json();
}

async function copy(from: string, bucket: string, path: string) {
  const u = new URL(from);
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) throw new Error('host not allowed');
  const res = await fetch(u, { headers: { 'User-Agent': AGENT }, redirect: 'error' });
  if (!res.ok) throw new Error(`photo ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  if (!jpeg && !png) throw new Error('not a photo');
  if (bytes.length > MAX_BYTES) throw new Error('too big');
  const up = await fetch(`${URL_BASE}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: {
      ...AUTH,
      'Content-Type': jpeg ? 'image/jpeg' : 'image/png',
      'Cache-Control': 'max-age=31536000',
      'x-upsert': 'true',
    },
    body: bytes,
  });
  if (!up.ok) throw new Error(`storage ${up.status}`);
}

type Info = {
  thumburl: string;
  url: string;
  descriptionurl: string;
  width: number;
  height: number;
  mime: string;
  extmetadata?: Record<string, { value: unknown }>;
};
type Page = {
  title: string;
  index: number;
  imageinfo?: Info[];
  coordinates?: { lat: number; lon: number }[];
};

const plain = (v: unknown) =>
  String(v ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Looks for one place on Commons and queues what is certain. Returns how many. */
async function search(p: Place): Promise<number> {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '30',
    gsrsearch: `${p.name} Singapore`,
    prop: 'imageinfo|coordinates',
    iiprop: 'url|extmetadata|mime|size',
    iiurlwidth: '1280',
    iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription|DateTimeOriginal|Categories',
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, {
    headers: { 'User-Agent': AGENT },
  });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  const pages = (((await res.json()) as { query?: { pages?: Page[] } }).query?.pages ?? []).sort(
    (a, b) => a.index - b.index,
  );
  let queued = 0;
  for (const page of pages) {
    if (queued >= p.wanted) break;
    const i = page.imageinfo?.[0];
    if (!i) continue;
    const m = i.extmetadata ?? {};
    const file: PhotoFile = {
      title: page.title.replace(/^File:/, ''),
      width: i.width,
      height: i.height,
      mime: i.mime,
      licence: plain(m.LicenseShortName?.value),
      author: plain(m.Artist?.value),
      text: `${plain(m.ImageDescription?.value)} ${plain(m.Categories?.value).replace(/\|/g, ' ')}`,
      takenOn: plain(m.DateTimeOriginal?.value),
      lat: page.coordinates?.[0]?.lat ?? null,
      lng: page.coordinates?.[0]?.lon ?? null,
    };
    if (!photoFits(p, file)) continue;
    const full = (i.width <= 1280 ? i.url : i.thumburl).split('?')[0]!;
    // Commons keeps a 500 pixel copy of every photo beside the 1280 one.
    const small = i.thumburl.includes('/thumb/')
      ? i.thumburl.split('?')[0]!.replace(/\/\d+px-/, '/500px-')
      : full;
    const added = await rpc('queue_photo', {
      p_kind: 'place',
      p_slug: p.slug,
      p_url: full,
      p_thumb: small,
      p_credit: photoCredit(file.author, file.licence),
      p_source: i.descriptionurl,
    });
    if (added) queued += 1;
  }
  return queued;
}

Deno.serve(async () => {
  let found = 0;
  let added = 0;
  let failed = 0;
  try {
    const started = Date.now();
    for (const p of (await rpc('photo_search_take', { p_limit: 12 })) as Place[]) {
      if (Date.now() - started > 50_000) break;
      try {
        found += await search(p);
      } catch (e) {
        console.error('photo search', e instanceof Error ? e.message : 'failed');
      }
    }
    while (Date.now() - started < 110_000) {
      const jobs = (await rpc('photo_queue_take', { p_limit: 5 })) as Job[];
      if (!jobs.length) break;
      for (const j of jobs) {
        let error: string | null = null;
        try {
          await copy(j.url, j.bucket, j.path);
          await copy(j.thumb_url, j.bucket, `thumbs/${j.path}`);
        } catch (e) {
          error = e instanceof Error ? e.message.slice(0, 200) : 'failed';
        }
        await rpc('photo_queue_done', { p_id: j.id, p_error: error });
        if (error) failed += 1;
        else added += 1;
      }
    }
  } catch (e) {
    console.error('photo-import', e instanceof Error ? e.message : 'failed');
    return Response.json({ error: 'Something went wrong' }, { status: 500 });
  }
  return Response.json({ found, added, failed });
});
