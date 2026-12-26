'use client';
import { useCallback, useEffect, useState } from 'react';

import { resizeImage } from '@/image';
import { PHOTO_BUCKET, photoUrl, sb } from '@/supabase';

type Img = {
  id: string;
  storage_path: string;
  is_primary: boolean;
  display_order: number;
  credit: string | null;
  source_url: string | null;
  representative: boolean;
  source: 'commons' | 'upload' | 'other';
};

/**
 * Every photo of a place (place_images, ADR-052). The primary one is what the app shows on cards;
 * the database copies it into places.photo_* by trigger. Removing a photo here removes the
 * association only: the file stays in storage, so nothing is lost by mistake.
 */
export function Photos({ placeId, slug }: { placeId: string; slug: string }) {
  const [imgs, setImgs] = useState<Img[] | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [credit, setCredit] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await sb
      .from('place_images')
      .select(
        'id, storage_path, is_primary, display_order, credit, source_url, representative, source',
      )
      .eq('place_id', placeId)
      .order('is_primary', { ascending: false })
      .order('display_order');
    if (error) setMsg({ ok: false, text: error.message });
    else setImgs((data ?? []) as Img[]);
  }, [placeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    setBusy(true);
    setMsg(null);
    const { error } = await fn();
    setBusy(false);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: ok });
    await load();
  }

  async function upload(file: File) {
    if (!credit.trim()) {
      setMsg({ ok: false, text: 'Add the photo credit first (who took it, and the licence).' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const blob = await resizeImage(file);
      const path = `uploads/${slug || 'place'}-${Date.now()}.jpg`;
      const up = await sb.storage
        .from(PHOTO_BUCKET)
        .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const next = (imgs ?? []).reduce((m, i) => Math.max(m, i.display_order), -1) + 1;
      const ins = await sb.from('place_images').insert({
        place_id: placeId,
        storage_path: path,
        is_primary: (imgs ?? []).length === 0,
        display_order: Math.min(next, 99),
        credit: credit.trim(),
        source_url: sourceUrl.trim() || null,
        source: 'upload',
      });
      if (ins.error) throw ins.error;
      setCredit('');
      setSourceUrl('');
      setMsg({ ok: true, text: `Added (${Math.round(blob.size / 1024)} KB).` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Upload failed' });
    } finally {
      setBusy(false);
      await load();
    }
  }

  async function move(i: number, by: -1 | 1) {
    const list = [...(imgs ?? [])];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    setBusy(true);
    for (const [order, img] of list.entries()) {
      if (img.display_order !== order)
        await sb.from('place_images').update({ display_order: order }).eq('id', img.id);
    }
    setBusy(false);
    await load();
  }

  return (
    <div className="card">
      <h2>Photos</h2>
      <p className="muted">
        Only photos we took or that are freely licensed, of this exact place. Credit every photo.
        The first (primary) photo is the one on cards. Resized to 1600 px before upload.
      </p>
      {imgs === null ? (
        <p className="muted">Loading…</p>
      ) : imgs.length === 0 ? (
        <p className="muted">No photos yet: the app shows the category icon.</p>
      ) : (
        <div className="photo-grid">
          {imgs.map((img, i) => (
            <figure key={img.id} className="photo-item">
              {broken.has(img.id) ? (
                <div className="thumb broken">Image missing in storage: {img.storage_path}</div>
              ) : (
                <img
                  className="thumb"
                  src={photoUrl(img.storage_path) ?? ''}
                  alt=""
                  onError={() => setBroken((b) => new Set(b).add(img.id))}
                />
              )}
              <figcaption>
                {img.is_primary ? <strong>Primary · </strong> : null}
                {img.representative ? <em>Representative · </em> : null}
                {img.credit ?? <span className="error">No credit</span>}
                {img.source_url ? (
                  <>
                    {' · '}
                    <a href={img.source_url} target="_blank" rel="noreferrer">
                      source
                    </a>
                  </>
                ) : null}
              </figcaption>
              <div className="row">
                {!img.is_primary ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      act(
                        () => sb.from('place_images').update({ is_primary: true }).eq('id', img.id),
                        'Primary photo changed',
                      )
                    }
                  >
                    Make primary
                  </button>
                ) : null}
                <button
                  disabled={busy || i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move earlier"
                >
                  ↑
                </button>
                <button
                  disabled={busy || i === imgs.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move later"
                >
                  ↓
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm('Remove this photo from the place? The file stays in storage.')
                    )
                      void act(
                        () => sb.from('place_images').delete().eq('id', img.id),
                        'Photo removed',
                      );
                  }}
                >
                  Remove
                </button>
              </div>
            </figure>
          ))}
        </div>
      )}
      <div className="row">
        <div>
          <label htmlFor="credit">Credit (required)</label>
          <input
            id="credit"
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
            placeholder="Jane Tan, CC BY-SA 4.0 / Hangoutz"
            maxLength={300}
          />
        </div>
        <div>
          <label htmlFor="src">Source page (optional, https)</label>
          <input
            id="src"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://commons.wikimedia.org/wiki/File:…"
          />
        </div>
        <div>
          <label htmlFor="file">Add a photo</label>
          <input
            id="file"
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </div>
      </div>
      {msg ? <p className={msg.ok ? 'ok' : 'error'}>{msg.text}</p> : null}
    </div>
  );
}
