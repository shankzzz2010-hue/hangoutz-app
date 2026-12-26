'use client';
import {
  findDuplicates,
  LISTING_STATUSES,
  needsCheck,
  shouldArchive,
  TYPE_LABELS,
  type ListingStatus,
} from '@kaki/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { loadListings, sgDateTime, toCandidate, type AdminListing } from '@/listings';
import { sb } from '@/supabase';

const STATUS_LABEL: Record<ListingStatus, string> = {
  pending: 'Waiting for review',
  published: 'Published',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  archived: 'Archived',
};
type Filter = ListingStatus | 'attention';

/**
 * Every listing, by state. "Needs attention" gathers what a moderator should look at: open
 * reports, published listings not checked in 90 days, and ones whose dates are over.
 */
export default function Listings() {
  const [all, setAll] = useState<AdminListing[] | null>(null);
  const [filter, setFilter] = useState<Filter>('pending');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const load = () =>
    loadListings()
      .then(setAll)
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  const flags = useMemo(() => {
    const m = new Map<string, string[]>();
    const live = (all ?? []).filter((l) => l.status === 'pending' || l.status === 'published');
    const candidates = live.map(toCandidate);
    for (const l of all ?? []) {
      const f: string[] = [];
      if (l.open_reports) f.push(`${l.open_reports} report${l.open_reports > 1 ? 's' : ''}`);
      if (needsCheck({ status: l.status, isSample: l.is_sample, verifiedAt: l.verified_at }, now))
        f.push('not checked in 90 days');
      if (
        shouldArchive(
          {
            status: l.status,
            type: l.type,
            startsAt: l.starts_at,
            endsAt: l.ends_at,
            registrationDeadline: l.registration_deadline,
            tags: l.tags,
          },
          now,
        )
      )
        f.push('over');
      if (l.status === 'pending' && findDuplicates(toCandidate(l), candidates).length)
        f.push('possible duplicate');
      m.set(l.id, f);
    }
    return m;
  }, [all, now]);

  const rows = (all ?? []).filter((l) => {
    const f = flags.get(l.id) ?? [];
    const inFilter =
      filter === 'attention'
        ? f.some((x) => x !== 'possible duplicate') && l.status === 'published'
        : l.status === filter;
    const needle = q.trim().toLowerCase();
    return (
      inFilter &&
      (!needle ||
        l.title.toLowerCase().includes(needle) ||
        l.organiser_name.toLowerCase().includes(needle))
    );
  });
  const count = (s: Filter) =>
    (all ?? []).filter((l) =>
      s === 'attention'
        ? l.status === 'published' &&
          (flags.get(l.id) ?? []).some((x) => x !== 'possible duplicate')
        : l.status === s,
    ).length;
  const over = (all ?? []).filter((l) => (flags.get(l.id) ?? []).includes('over')).length;

  async function archiveOver() {
    setNote(null);
    const { data, error: e } = await sb.rpc('expire_listings');
    if (e) return setError(e.message);
    setNote(`Archived ${data as number} listing(s). They stay readable in saved items.`);
    void load();
  }

  return (
    <>
      <div className="row" style={{ alignItems: 'center' }}>
        <h1 style={{ flex: 1 }}>Listings</h1>
        <Link className="button" href="/listings/new">
          Add a listing
        </Link>
        <Link className="button ghost" href="/listings/import">
          CSV import
        </Link>
      </div>
      <div className="chips">
        {(['attention', ...LISTING_STATUSES] as Filter[]).map((s) => (
          <button
            key={s}
            className={`chip${filter === s ? ' on' : ''}`}
            onClick={() => setFilter(s)}
          >
            {s === 'attention' ? 'Needs attention' : STATUS_LABEL[s]} ({count(s)})
          </button>
        ))}
      </div>
      <div className="row" style={{ alignItems: 'center' }}>
        <input
          placeholder="Search title or organiser"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search listings"
        />
        {over ? (
          <button className="ghost" onClick={archiveOver}>
            Archive {over} listing{over > 1 ? 's' : ''} that are over
          </button>
        ) : null}
      </div>
      {error ? <p className="error">{error}</p> : null}
      {note ? <p className="ok">{note}</p> : null}
      {!all ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Type</th>
            <th>Organiser</th>
            <th>Starts / deadline</th>
            <th>Source</th>
            <th>Flags</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td>
                <Link href={`/listings/${l.id}`}>{l.title}</Link>
              </td>
              <td>{TYPE_LABELS[l.type].one}</td>
              <td>
                {l.organiser_name}
                {l.organisation_verified ? <span className="badge active"> verified</span> : null}
              </td>
              <td>
                {sgDateTime(l.starts_at ?? l.registration_deadline) || (
                  <span className="muted">none</span>
                )}
              </td>
              <td>{l.source_type}</td>
              <td>
                {(flags.get(l.id) ?? []).map((f) => (
                  <span key={f} className="badge closed" style={{ marginRight: 4 }}>
                    {f}
                  </span>
                ))}
              </td>
            </tr>
          ))}
          {all && rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="ok">
                Nothing here.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
