'use client';
import { CATEGORY_LABELS_PLAIN } from '@/labels';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { sb } from '@/supabase';

type Row = {
  id: string;
  name: string;
  category: keyof typeof CATEGORY_LABELS_PLAIN;
  area: string;
  status: 'active' | 'hidden' | 'closed';
  last_verified_at: string | null;
  photo_path: string | null;
  updated_at: string;
  kind?: string | null;
  nearest_mrt: string | null;
  postal_code: string | null;
};

export default function Places() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [needs, setNeeds] = useState('any');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cols =
      'id, name, category, area, status, last_verified_at, photo_path, updated_at, nearest_mrt, postal_code';
    void (async () => {
      // kind arrives with migration 20261223000003; list without it until then.
      let res: { data: unknown[] | null; error: { message: string } | null } = await sb
        .from('places')
        .select(`${cols}, kind`)
        .order('updated_at', { ascending: false });
      if (res.error && /kind/.test(res.error.message))
        res = await sb.from('places').select(cols).order('updated_at', { ascending: false });
      if (res.error) setError(res.error.message);
      else setRows((res.data ?? []) as unknown as Row[]);
    })();
  }, []);

  const shown = (rows ?? []).filter(
    (r) =>
      (status === 'all' || r.status === status) &&
      (needs === 'any' ||
        (needs === 'photo' && !r.photo_path) ||
        (needs === 'kind' && !r.kind) ||
        (needs === 'mrt' && !r.nearest_mrt) ||
        (needs === 'postal' && !r.postal_code) ||
        (needs === 'verify' && !r.last_verified_at)) &&
      (!q || `${r.name} ${r.area}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <>
      <div className="row">
        <h1>Places</h1>
        <div style={{ flex: 0 }}>
          <Link className="button" href="/places/new">
            Add place
          </Link>
        </div>
      </div>
      <div className="row">
        <div>
          <label htmlFor="q">Search</label>
          <input
            id="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name or area"
          />
        </div>
        <div style={{ maxWidth: 200 }}>
          <label htmlFor="status">Status</label>
          <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="hidden">Hidden</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <div style={{ maxWidth: 220 }}>
          <label htmlFor="needs">Needs attention</label>
          <select id="needs" value={needs} onChange={(e) => setNeeds(e.target.value)}>
            <option value="any">Show all</option>
            <option value="photo">No photo</option>
            <option value="kind">No kind</option>
            <option value="mrt">No MRT station</option>
            <option value="postal">No postal code</option>
            <option value="verify">Never verified</option>
          </select>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {!rows ? <p>Loading…</p> : null}
      <p className="muted">{shown.length} places</p>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Category</th>
            <th>Area</th>
            <th>Status</th>
            <th>Kind</th>
            <th>Photo</th>
            <th>Verified</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/places/${r.id}`}>{r.name}</Link>
              </td>
              <td>{CATEGORY_LABELS_PLAIN[r.category]}</td>
              <td>{r.area}</td>
              <td>
                <span className={`badge ${r.status}`}>{r.status}</span>
              </td>
              <td>{r.kind ?? <span className="muted">—</span>}</td>
              <td>{r.photo_path ? 'Yes' : <span className="muted">No</span>}</td>
              <td>{r.last_verified_at ?? <span className="error">Never</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
