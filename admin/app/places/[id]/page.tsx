'use client';
import {
  firstIssue,
  MRT_STATIONS,
  mrtFor,
  PLACE_CATEGORIES,
  PLACE_KINDS,
  suggestKind,
  PLACE_TAGS,
  placeRowSchema,
  TAG_LABELS,
  WEST_AREAS,
  type PlaceRow,
} from '@kaki/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { useSession } from '@/AdminGate';
import { DAY_KEYS, hoursToText, textToHours } from '@/hoursText';
import { CATEGORY_LABELS_PLAIN, PRICE_LABELS, slugify } from '@/labels';
import { sb } from '@/supabase';

import { Photos } from './Photos';

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY: PlaceRow = {
  name: '',
  slug: '',
  category: 'cafe',
  description: '',
  address: '',
  postal_code: null,
  area: 'Clementi',
  region: 'west',
  lat: null,
  lng: null,
  nearest_mrt: null,
  walk_minutes: null,
  price_band: 1,
  tags: [],
  indoor: false,
  opening_hours: null,
  photo_path: null,
  photo_credit: null,
  google_place_id: null,
  status: 'hidden',
  last_verified_at: null,
  kind: null,
  website: null,
};

export default function EditPlace() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const router = useRouter();
  const session = useSession();
  const [p, setP] = useState<PlaceRow | null>(isNew ? EMPTY : null);
  const [hoursText, setHoursText] = useState(hoursToText(null));
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) return;
    sb.from('places')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (error) return setMsg({ ok: false, text: error.message });
        const parsed = placeRowSchema.safeParse(data);
        const row = parsed.success ? parsed.data : ({ ...EMPTY, ...data } as PlaceRow);
        setP(row);
        setHoursText(hoursToText(row.opening_hours));
      });
  }, [id, isNew]);

  if (!p) return <p>{msg?.text ?? 'Loading…'}</p>;
  const set = (patch: Partial<PlaceRow>) => setP({ ...p, ...patch });

  async function geocodeAddress() {
    if (!p) return;
    setMsg(null);
    const res = await fetch('/api/geocode', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ query: p.postal_code || p.address }),
    });
    const body = await res.json();
    if (!res.ok) return setMsg({ ok: false, text: body.error ?? 'Geocoding failed' });
    set({
      lat: body.lat,
      lng: body.lng,
      postal_code: p.postal_code ?? body.postalCode,
      nearest_mrt: body.nearestMrt,
      walk_minutes: body.walkMinutes,
    });
    setMsg({
      ok: true,
      text: `Found: ${body.address}. Nearest MRT ${body.nearestMrt}, ${body.walkMinutes} min walk.`,
    });
  }

  function recomputeMrt() {
    if (!p || p.lat === null || p.lng === null) return;
    const m = mrtFor(p.lat, p.lng);
    if (m) set({ nearest_mrt: m.nearestMrt, walk_minutes: m.walkMinutes });
  }

  async function save(patch: Partial<PlaceRow> = {}) {
    if (!p) return;
    const hours = textToHours(hoursText);
    if (hours.error) return setMsg({ ok: false, text: hours.error });
    const parsed = placeRowSchema.safeParse({ ...p, ...patch, opening_hours: hours.hours });
    if (!parsed.success)
      return setMsg({
        ok: false,
        text: `${parsed.error.issues[0]?.path.join('.')}: ${firstIssue(parsed.error)}`,
      });
    if (parsed.data.status === 'active' && (parsed.data.lat === null || parsed.data.lng === null)) {
      return setMsg({
        ok: false,
        text: 'Add coordinates (use "Find on OneMap") before making it active.',
      });
    }
    if (parsed.data.lat === null || parsed.data.lng === null) {
      return setMsg({ ok: false, text: 'Coordinates are required. Use "Find on OneMap".' });
    }
    setBusy(true);
    // Photos are managed in place_images (the Photos section); the database mirrors the primary
    // one into photo_path and photo_credit, so saving the place never writes them.
    const { photo_path: _path, photo_credit: _credit, ...row } = parsed.data;
    void _path;
    void _credit;
    const write = (r: Partial<PlaceRow>) =>
      isNew
        ? sb.from('places').insert(r).select('id').single()
        : sb.from('places').update(r).eq('id', id).select('id').single();
    let { data, error } = await write(row);
    // Before migration 20261223000003 the kind and website columns don't exist: save the rest
    // and say so, rather than refusing the whole edit.
    let note = '';
    if (error && /\b(kind|website)\b/.test(error.message)) {
      const { kind: _kind, website: _website, ...older } = row;
      void _kind;
      void _website;
      ({ data, error } = await write(older));
      note = ' (kind and website need the place-kinds database update)';
    }
    setBusy(false);
    if (error)
      return setMsg({
        ok: false,
        text: error.code === '23505' ? 'That slug is already used' : error.message,
      });
    setP(parsed.data);
    setMsg({ ok: true, text: `Saved${note}` });
    if (isNew && data) router.replace(`/places/${data.id}`);
  }

  return (
    <>
      <p>
        <Link href="/places">← All places</Link>
      </p>
      <h1>{isNew ? 'Add a place' : p.name}</h1>
      {msg ? <p className={msg.ok ? 'ok' : 'error'}>{msg.text}</p> : null}

      <div className="card">
        <div className="row">
          <Field label="Name">
            <input
              value={p.name}
              onChange={(e) =>
                set({
                  name: e.target.value,
                  ...(slugTouched ? {} : { slug: slugify(e.target.value) }),
                })
              }
            />
          </Field>
          <Field label="Slug (in links, lowercase-with-dashes)">
            <input
              value={p.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set({ slug: e.target.value });
              }}
            />
          </Field>
        </div>
        <div className="row">
          <Field label="Category">
            <select
              value={p.category}
              onChange={(e) => set({ category: e.target.value as PlaceRow['category'] })}
            >
              {PLACE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS_PLAIN[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Price per person">
            <select
              value={p.price_band}
              onChange={(e) =>
                set({ price_band: Number(e.target.value) as PlaceRow['price_band'] })
              }
            >
              {PRICE_LABELS.map((l, i) => (
                <option key={l} value={i}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              value={p.status}
              onChange={(e) => set({ status: e.target.value as PlaceRow['status'] })}
            >
              <option value="hidden">Hidden (draft)</option>
              <option value="active">Active (visible in the app)</option>
              <option value="closed">Closed</option>
            </select>
          </Field>
        </div>
        <Field label="Description (our own words, 1–3 sentences; never copied from Google)">
          <textarea
            value={p.description}
            maxLength={400}
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
        <label>Tags</label>
        <div className="chips">
          {PLACE_TAGS.map((t) => (
            <span
              key={t}
              role="checkbox"
              aria-checked={p.tags.includes(t)}
              tabIndex={0}
              className={`chip ${p.tags.includes(t) ? 'on' : ''}`}
              onClick={() =>
                set({ tags: p.tags.includes(t) ? p.tags.filter((x) => x !== t) : [...p.tags, t] })
              }
            >
              {TAG_LABELS[t]}
            </span>
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            checked={p.indoor}
            onChange={(e) => set({ indoor: e.target.checked })}
          />{' '}
          Indoors (good when it rains)
        </label>
      </div>

      <div className="card">
        <h2>Location</h2>
        <div className="row">
          <Field label="Address">
            <input value={p.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          <Field label="Postal code">
            <input
              value={p.postal_code ?? ''}
              maxLength={6}
              onChange={(e) => set({ postal_code: e.target.value || null })}
            />
          </Field>
          <div style={{ flex: 0 }}>
            <button type="button" onClick={geocodeAddress}>
              Find on OneMap
            </button>
          </div>
        </div>
        <div className="row">
          <Field label="Area">
            <input list="areas" value={p.area} onChange={(e) => set({ area: e.target.value })} />
            <datalist id="areas">
              {WEST_AREAS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </Field>
          <Field label="Latitude">
            <input
              value={p.lat ?? ''}
              onChange={(e) => set({ lat: e.target.value ? Number(e.target.value) : null })}
              onBlur={recomputeMrt}
            />
          </Field>
          <Field label="Longitude">
            <input
              value={p.lng ?? ''}
              onChange={(e) => set({ lng: e.target.value ? Number(e.target.value) : null })}
              onBlur={recomputeMrt}
            />
          </Field>
        </div>
        <div className="row">
          <Field label="Nearest MRT">
            <select
              value={p.nearest_mrt ?? ''}
              onChange={(e) => set({ nearest_mrt: e.target.value || null })}
            >
              <option value="">None</option>
              {[...MRT_STATIONS]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} {s.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Walk minutes">
            <input
              type="number"
              min={0}
              value={p.walk_minutes ?? ''}
              onChange={(e) =>
                set({ walk_minutes: e.target.value ? Number(e.target.value) : null })
              }
            />
          </Field>
        </div>
      </div>

      <div className="card">
        <h2>Opening hours</h2>
        <p className="muted">
          One line per day: 08:00-22:00, or 11:00-14:30, 17:30-22:00, or closed. Leave blank if
          unknown.
        </p>
        <div className="row">
          {DAY_KEYS.map((d) => (
            <Field key={d} label={d.toUpperCase()}>
              <input
                value={hoursText[d]}
                onChange={(e) => setHoursText({ ...hoursText, [d]: e.target.value })}
              />
            </Field>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Kind and website</h2>
        <p className="muted">
          The kind is what mutual interests match on (two friends who saved different climbing gyms
          both like climbing). Leave the website empty unless it is the official one.
        </p>
        <div className="row">
          <Field label="Kind">
            <select value={p.kind ?? ''} onChange={(e) => set({ kind: e.target.value || null })}>
              <option value="">Not set</option>
              {PLACE_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label} ({k.theme})
                </option>
              ))}
            </select>
          </Field>
          <div style={{ flex: 0, minWidth: 160 }}>
            <button
              type="button"
              onClick={() =>
                set({
                  kind: suggestKind({
                    name: p.name,
                    description: p.description,
                    category: p.category,
                    tags: p.tags,
                  }),
                })
              }
            >
              Suggest a kind
            </button>
          </div>
          <Field label="Official website (https)">
            <input
              value={p.website ?? ''}
              onChange={(e) => set({ website: e.target.value.trim() || null })}
              placeholder="https://"
            />
          </Field>
        </div>
      </div>

      {isNew ? (
        <div className="card">
          <h2>Photos</h2>
          <p className="muted">Save the place first, then add photos.</p>
        </div>
      ) : (
        <Photos placeId={id} slug={p.slug} />
      )}

      <div className="row">
        <div style={{ flex: 0 }}>
          <button className="signal" disabled={busy} onClick={() => save()}>
            Save
          </button>
        </div>
        <div style={{ flex: 0, minWidth: 220 }}>
          <button disabled={busy} onClick={() => save({ last_verified_at: today() })}>
            Save &amp; mark verified today
          </button>
        </div>
        <span className="muted">Last verified: {p.last_verified_at ?? 'never'}</span>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label>{label}</label>
      {children}
    </div>
  );
}
