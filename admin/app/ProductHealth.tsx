'use client';
import { useEffect, useState } from 'react';

import { sb } from '@/supabase';

/** Weekly product metrics (spec 15, ADR-053). Totals only: no person is ever listed. */
type Week = {
  week: string;
  active_people: number;
  returning_people: number;
  new_accounts: number;
  listing_views: number;
  registration_link_taps: number;
  listings_saved: number;
  registrations_confirmed: number;
  calendar_additions: number;
  participation_pct: number | null;
  place_hearts: number;
  friend_requests: number;
  plans_made: number;
  planners: number;
  repeat_planners: number;
  project_applications: number;
  listings_submitted: number;
};
type Metrics = { weeks: Week[]; freshness: { published: number; checked_in_90_days: number } };

const COLUMNS: [keyof Week, string][] = [
  ['active_people', 'Active people'],
  ['returning_people', 'Returning'],
  ['new_accounts', 'New accounts'],
  ['planners', 'Planned'],
  ['repeat_planners', 'Planned again'],
  ['plans_made', 'Plans made'],
  ['friend_requests', 'Friend requests'],
  ['place_hearts', 'Place hearts'],
  ['listing_views', 'Listing views'],
  ['registration_link_taps', 'Link taps'],
  ['listings_saved', 'Listings saved'],
  ['registrations_confirmed', 'Registered (said so)'],
  ['participation_pct', 'Took part %'],
  ['calendar_additions', 'To calendar'],
  ['project_applications', 'Project applications'],
  ['listings_submitted', 'Listings sent in'],
];

export function ProductHealth() {
  const [m, setM] = useState<Metrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    sb.rpc('admin_product_metrics', { p_weeks: 8 }).then(({ data, error: e }) =>
      e
        ? setError(
            /admin_product_metrics/.test(e.message)
              ? 'Product metrics need the database update in sql-to-paste/ (migration 20261223000005).'
              : e.message,
          )
        : setM(data as Metrics),
    );
  }, []);

  if (error) return <p className="muted">{error}</p>;
  if (!m) return <p>Loading…</p>;
  const now = m.weeks[0];
  const repeat =
    now && now.planners ? Math.round((100 * now.repeat_planners) / now.planners) : null;
  const fresh = m.freshness.published
    ? Math.round((100 * m.freshness.checked_in_90_days) / m.freshness.published)
    : null;
  return (
    <>
      <h2>Is it working? (this week)</h2>
      <div className="grid">
        <div className="card ink">
          <div className="muted">People who planned again</div>
          <div className="stat">{repeat === null ? '–' : `${repeat}%`}</div>
        </div>
        <div className="card ink">
          <div className="muted">Took part after finding a listing</div>
          <div className="stat">
            {now?.participation_pct == null ? '–' : `${now.participation_pct}%`}
          </div>
        </div>
        <div className="card">
          <div className="muted">Active people</div>
          <div className="stat">{now?.active_people ?? 0}</div>
        </div>
        <div className="card">
          <div className="muted">Listings checked in 90 days</div>
          <div className="stat">{fresh === null ? '–' : `${fresh}%`}</div>
        </div>
      </div>
      <p className="muted">
        Counted from what people already do in the app, plus the days they open it and anonymous
        listing views and link taps. A link tap is not a registration: “Registered” counts only
        people who said so. Weeks start on Monday, Singapore time.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Week of</th>
              {COLUMNS.map(([k, label]) => (
                <th key={k}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.weeks.map((w) => (
              <tr key={w.week}>
                <td>{w.week}</td>
                {COLUMNS.map(([k]) => (
                  <td key={k}>{w[k] ?? '–'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
