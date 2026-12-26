'use client';
import {
  CATEGORIES,
  COMMITMENT_TYPES,
  findDuplicates,
  INTEREST_KEYS,
  LISTING_REPORT_LABELS,
  OPPORTUNITY_TYPES,
  PRICE_TYPES,
  submissionSlug,
  TYPE_LABELS,
  type DuplicateMatch,
  type ListingReportReason,
} from '@kaki/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { useSession } from '@/AdminGate';
import { resizeImage } from '@/image';
import {
  isoToLocal,
  LISTING_IMAGE_BUCKET,
  listingImageUrl,
  loadListing,
  loadListings,
  localToIso,
  moderate,
  sgDateTime,
  toCandidate,
  type AdminListing,
  type ModerationAction,
} from '@/listings';
import { OrganisationLinks } from '@/OrganisationLinks';
import { sb } from '@/supabase';

type Org = { id: string; name: string; verified_at: string | null; status: string };
type Report = {
  id: string;
  reason: ListingReportReason;
  note: string | null;
  created_at: string;
};

/** The fields an admin edits; everything else is managed by moderation or the database. */
const EDITABLE = [
  'title',
  'type',
  'category',
  'description',
  'organiser_name',
  'organisation_id',
  'location_name',
  'address',
  'area',
  'postal_code',
  'lat',
  'lng',
  'nearest_mrt',
  'is_online',
  'starts_at',
  'ends_at',
  'registration_opens_at',
  'registration_deadline',
  'price_type',
  'price_min',
  'price_max',
  'external_registration_url',
  'external_information_url',
  'eligibility_description',
  'minimum_age',
  'maximum_age',
  'commitment_type',
  'commitment_description',
  'required_skills',
  'tags',
  'image_path',
  'image_credit',
  'source_type',
  'source_url',
] as const;
type Draft = Pick<AdminListing, (typeof EDITABLE)[number]>;

const EMPTY: Draft = {
  title: '',
  type: 'event',
  category: 'community',
  description: '',
  organiser_name: '',
  organisation_id: null,
  location_name: null,
  address: null,
  area: null,
  postal_code: null,
  lat: null,
  lng: null,
  nearest_mrt: null,
  is_online: false,
  starts_at: null,
  ends_at: null,
  registration_opens_at: null,
  registration_deadline: null,
  price_type: 'free',
  price_min: null,
  price_max: null,
  external_registration_url: null,
  external_information_url: null,
  eligibility_description: null,
  minimum_age: null,
  maximum_age: null,
  commitment_type: null,
  commitment_description: null,
  required_skills: [],
  tags: [],
  image_path: null,
  image_credit: null,
  source_type: 'admin',
  source_url: null,
};

const blankToNull = (v: string) => (v.trim() === '' ? null : v);
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export default function EditListing() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const router = useRouter();
  const session = useSession();
  const [listing, setListing] = useState<AdminListing | null>(null);
  const [d, setD] = useState<Draft | null>(isNew ? EMPTY : null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [dupes, setDupes] = useState<DuplicateMatch[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    if (isNew) return;
    try {
      const l = await loadListing(id);
      setListing(l);
      if (l) setD(Object.fromEntries(EDITABLE.map((k) => [k, l[k]])) as Draft);
      const all = await loadListings();
      if (l)
        setDupes(
          findDuplicates(
            toCandidate(l),
            all.filter((x) => x.status === 'pending' || x.status === 'published').map(toCandidate),
          ),
        );
      const { data } = await sb
        .from('listing_reports')
        .select('id, reason, note, created_at')
        .eq('opportunity_id', id)
        .is('resolved_at', null)
        .order('created_at');
      setReports((data ?? []) as Report[]);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }
  useEffect(() => {
    void refresh();
    sb.from('organisations')
      .select('id, name, verified_at, status')
      .order('name')
      .then(({ data }) => setOrgs((data ?? []) as Org[]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!d) return <p>{msg?.text ?? 'Loading…'}</p>;
  if (!isNew && !listing) return <p>Listing not found.</p>;
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });

  async function save(): Promise<boolean> {
    if (!d) return false;
    setBusy(true);
    setMsg(null);
    try {
      if (isNew) {
        const { data, error } = await sb
          .from('opportunities')
          .insert({
            ...d,
            slug: submissionSlug(d.title, Math.random().toString(36).slice(2, 8)),
            status: 'pending',
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        router.replace(`/listings/${(data as { id: string }).id}`);
        return true;
      }
      const { error } = await sb.from('opportunities').update(d).eq('id', id);
      if (error) throw new Error(error.message);
      setMsg({ ok: true, text: 'Saved.' });
      await refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function act(action: ModerationAction) {
    setMsg(null);
    try {
      if (action === 'publish' && !(await save())) return;
      await moderate(id, action, action === 'reject' ? reason : undefined);
      setReason('');
      setMsg({ ok: true, text: `Done: ${action}.` });
      await refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  async function resolve(r: Report, action: 'none' | 'cancel' | 'archive') {
    const { error } = await sb.rpc('resolve_listing_report', {
      p_report: r.id,
      p_action: action,
      p_resolution:
        action === 'none' ? 'Checked, no change needed' : `Listing ${action}d after a report`,
    });
    if (error) return setMsg({ ok: false, text: error.message });
    await refresh();
  }

  async function geocode() {
    if (!d) return;
    const query = d.postal_code || d.address;
    if (!query) return setMsg({ ok: false, text: 'Add an address or postal code first.' });
    const res = await fetch('/api/geocode', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ query }),
    });
    const body = await res.json();
    if (!res.ok) return setMsg({ ok: false, text: body.error });
    set({ lat: body.lat, lng: body.lng, postal_code: d.postal_code ?? body.postalCode });
  }

  async function upload(file: File) {
    setMsg(null);
    try {
      const blob = await resizeImage(file);
      const path = `${id}/${Date.now()}.jpg`;
      const { error } = await sb.storage
        .from(LISTING_IMAGE_BUCKET)
        .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw new Error(error.message);
      set({ image_path: path });
      setMsg({ ok: true, text: 'Image uploaded. Save to keep it.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  const s = listing?.status;
  return (
    <>
      <p>
        <Link href="/listings">← Listings</Link>
      </p>
      <h1>{isNew ? 'Add a listing' : d.title}</h1>
      {listing ? (
        <p className="muted">
          {`${s} · ${TYPE_LABELS[listing.type].one} · created ${sgDateTime(listing.created_at)}`}
          {listing.verified_at
            ? ` · last checked ${sgDateTime(listing.verified_at)}`
            : ' · never checked'}
          {listing.is_sample ? ' · SAMPLE' : ''}
        </p>
      ) : (
        <p className="muted">New listings start as waiting for review; publish them when ready.</p>
      )}
      {msg ? <p className={msg.ok ? 'ok' : 'error'}>{msg.text}</p> : null}

      {listing ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Moderation</h2>
          {listing.rejection_reason ? <p>Rejected because: {listing.rejection_reason}</p> : null}
          <div className="chips">
            {s === 'pending' || s === 'rejected' ? (
              <button className="signal" onClick={() => act('publish')} disabled={busy}>
                Save and publish
              </button>
            ) : null}
            {s === 'published' ? (
              <>
                <button onClick={() => act('checked')}>Mark details checked today</button>
                <button className="ghost" onClick={() => act('cancel')}>
                  Mark cancelled
                </button>
              </>
            ) : null}
            {s === 'published' || s === 'cancelled' ? (
              <button className="ghost" onClick={() => act('archive')}>
                Archive
              </button>
            ) : null}
            {s === 'cancelled' || s === 'archived' || s === 'rejected' ? (
              <button className="ghost" onClick={() => act('restore')}>
                Restore
              </button>
            ) : null}
          </div>
          {s === 'pending' ? (
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <label style={{ flex: 1 }}>
                Reason (the person who sent it sees this)
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                />
              </label>
              <button
                className="ghost"
                onClick={() => act('reject')}
                disabled={reason.trim().length < 3}
              >
                Reject
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {dupes.length ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Possible duplicates</h2>
          <ul>
            {dupes.map((x) => (
              <li key={x.id}>
                <Link href={`/listings/${x.id}`}>{x.title}</Link>{' '}
                <span className="muted">({x.why})</span>
              </li>
            ))}
          </ul>
          <p className="muted">Reject or archive one of them if they are the same opportunity.</p>
        </div>
      ) : null}

      {reports.length ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Open reports</h2>
          <table>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{sgDateTime(r.created_at)}</td>
                  <td>{LISTING_REPORT_LABELS[r.reason]}</td>
                  <td>{r.note ?? <span className="muted">no note</span>}</td>
                  <td>
                    <div className="chips">
                      <button onClick={() => resolve(r, 'none')}>Resolve</button>
                      {s === 'published' ? (
                        <>
                          <button className="ghost" onClick={() => resolve(r, 'cancel')}>
                            Mark cancelled
                          </button>
                          <button className="ghost" onClick={() => resolve(r, 'archive')}>
                            Archive
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <h2>Details</h2>
      <Field label="Title">
        <input value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={140} />
      </Field>
      <div className="row">
        <Field label="Type">
          <select value={d.type} onChange={(e) => set({ type: e.target.value as Draft['type'] })}>
            {OPPORTUNITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t].one}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select value={d.category} onChange={(e) => set({ category: e.target.value })}>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Description (original words; never paste someone else's text)">
        <textarea
          rows={6}
          value={d.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </Field>
      <div className="row">
        <Field label="Organiser name">
          <input
            value={d.organiser_name}
            onChange={(e) => set({ organiser_name: e.target.value })}
          />
        </Field>
        <Field label="Organisation">
          <select
            value={d.organisation_id ?? ''}
            onChange={(e) => set({ organisation_id: e.target.value || null })}
          >
            <option value="">None</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.verified_at ? ' (verified)' : o.status === 'pending' ? ' (pending)' : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="row">
        <Field label="Source">
          <select
            value={d.source_type}
            onChange={(e) => set({ source_type: e.target.value as Draft['source_type'] })}
          >
            <option value="admin">Added by our team</option>
            <option value="organiser">Organiser (needs an organisation)</option>
            <option value="community">Community submission</option>
            <option value="external">External source (needs a source link)</option>
          </select>
        </Field>
        <Field label="Source link">
          <input
            value={d.source_url ?? ''}
            onChange={(e) => set({ source_url: blankToNull(e.target.value) })}
          />
        </Field>
      </div>

      {isNew ? null : <OrganisationLinks listingId={id} orgs={orgs} />}

      <h2>When</h2>
      <div className="row">
        <DateField
          label="Starts (Singapore time)"
          value={d.starts_at}
          onChange={(v) => set({ starts_at: v })}
        />
        <DateField label="Ends" value={d.ends_at} onChange={(v) => set({ ends_at: v })} />
      </div>
      <div className="row">
        <DateField
          label="Registration opens"
          value={d.registration_opens_at}
          onChange={(v) => set({ registration_opens_at: v })}
        />
        <DateField
          label="Registration deadline"
          value={d.registration_deadline}
          onChange={(v) => set({ registration_deadline: v })}
        />
      </div>
      <div className="row">
        <Field label="Commitment">
          <select
            value={d.commitment_type ?? ''}
            onChange={(e) => set({ commitment_type: e.target.value || null })}
          >
            <option value="">Not set</option>
            {COMMITMENT_TYPES.map((c) => (
              <option key={c} value={c}>
                {c.replace('_', ' ')}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Commitment details">
          <input
            value={d.commitment_description ?? ''}
            onChange={(e) => set({ commitment_description: blankToNull(e.target.value) })}
          />
        </Field>
      </div>

      <h2>Where</h2>
      <label>
        <input
          type="checkbox"
          checked={d.is_online}
          onChange={(e) => set({ is_online: e.target.checked })}
        />{' '}
        Online
      </label>
      <div className="row">
        <Field label="Venue name">
          <input
            value={d.location_name ?? ''}
            onChange={(e) => set({ location_name: blankToNull(e.target.value) })}
          />
        </Field>
        <Field label="Area">
          <input
            value={d.area ?? ''}
            onChange={(e) => set({ area: blankToNull(e.target.value) })}
          />
        </Field>
      </div>
      <div className="row">
        <Field label="Address">
          <input
            value={d.address ?? ''}
            onChange={(e) => set({ address: blankToNull(e.target.value) })}
          />
        </Field>
        <Field label="Postal code">
          <input
            value={d.postal_code ?? ''}
            onChange={(e) => set({ postal_code: blankToNull(e.target.value) })}
          />
        </Field>
      </div>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <Field label="Latitude">
          <input value={d.lat ?? ''} onChange={(e) => set({ lat: numOrNull(e.target.value) })} />
        </Field>
        <Field label="Longitude">
          <input value={d.lng ?? ''} onChange={(e) => set({ lng: numOrNull(e.target.value) })} />
        </Field>
        <Field label="Nearest MRT">
          <input
            value={d.nearest_mrt ?? ''}
            onChange={(e) => set({ nearest_mrt: blankToNull(e.target.value) })}
          />
        </Field>
        <button className="ghost" onClick={geocode}>
          Look up on OneMap
        </button>
      </div>

      <h2>Price, eligibility, links</h2>
      <div className="row">
        <Field label="Price">
          <select
            value={d.price_type ?? ''}
            onChange={(e) => set({ price_type: e.target.value || null })}
          >
            <option value="">Not set</option>
            {PRICE_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From (S$)">
          <input
            value={d.price_min ?? ''}
            onChange={(e) => set({ price_min: numOrNull(e.target.value) })}
          />
        </Field>
        <Field label="To (S$)">
          <input
            value={d.price_max ?? ''}
            onChange={(e) => set({ price_max: numOrNull(e.target.value) })}
          />
        </Field>
      </div>
      <div className="row">
        <Field label="Minimum age">
          <input
            value={d.minimum_age ?? ''}
            onChange={(e) => set({ minimum_age: numOrNull(e.target.value) })}
          />
        </Field>
        <Field label="Maximum age">
          <input
            value={d.maximum_age ?? ''}
            onChange={(e) => set({ maximum_age: numOrNull(e.target.value) })}
          />
        </Field>
        <Field label="Eligibility">
          <input
            value={d.eligibility_description ?? ''}
            onChange={(e) => set({ eligibility_description: blankToNull(e.target.value) })}
          />
        </Field>
      </div>
      <Field label="Registration link (https://)">
        <input
          value={d.external_registration_url ?? ''}
          onChange={(e) => set({ external_registration_url: blankToNull(e.target.value) })}
        />
      </Field>
      <Field label="More information link (https://)">
        <input
          value={d.external_information_url ?? ''}
          onChange={(e) => set({ external_information_url: blankToNull(e.target.value) })}
        />
      </Field>
      <div className="row">
        <Field
          label={`Tags (interest keys, comma separated, e.g. ${INTEREST_KEYS.slice(0, 2).join(', ')})`}
        >
          <input
            value={d.tags.join(', ')}
            onChange={(e) =>
              set({
                tags: e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="Skills that help (comma separated)">
          <input
            value={d.required_skills.join(', ')}
            onChange={(e) =>
              set({
                required_skills: e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
      </div>

      {!isNew ? (
        <>
          <h2>Image</h2>
          <p className="muted">
            Only photos we took or have permission to use. Never copy posters or images from other
            sites. Resized in the browser before upload.
          </p>
          {d.image_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="thumb" src={listingImageUrl(d.image_path) ?? ''} alt="" />
          ) : null}
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Field label="Upload">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              />
            </Field>
            <Field label="Credit (who took it, or the licence)">
              <input
                value={d.image_credit ?? ''}
                onChange={(e) => set({ image_credit: blankToNull(e.target.value) })}
              />
            </Field>
            {d.image_path ? (
              <button className="ghost" onClick={() => set({ image_path: null })}>
                Remove image
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      <p>
        <button className="signal" onClick={() => void save()} disabled={busy}>
          {isNew ? 'Create (waiting for review)' : 'Save changes'}
        </button>
      </p>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ flex: 1 }}>
      {label}
      {children}
    </label>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  return (
    <Field label={label}>
      <input
        type="datetime-local"
        value={isoToLocal(value)}
        onChange={(e) => onChange(localToIso(e.target.value))}
      />
    </Field>
  );
}
