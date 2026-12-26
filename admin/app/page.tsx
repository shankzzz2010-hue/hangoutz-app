'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import type { RadarOverview } from '@kaki/shared';

import { sb } from '@/supabase';

import { ProductHealth } from './ProductHealth';

type Stats = {
  totals: { users: number; active_places: number; open_reports: number; stale_places: number };
  weekly_plans: {
    week: string;
    plans_created: number;
    plans_locked: number;
    pct_locked: number | null;
  }[];
  votes_per_plan: { week: string; median_voters: number }[];
  guest_conversion: {
    week: string;
    guest_voters: number;
    guests_claimed: number;
    pct_converted: number | null;
  }[];
};
type ListingStats = {
  pending: number;
  published: number;
  open_reports: number;
  stale: number;
  over: number;
  pending_organisations: number;
};
type Stale = { id: string; name: string; last_verified_at: string | null };

/** The success metric (spec 1): weekly plans created and % that reach a locked decision. */
export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [stale, setStale] = useState<Stale[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ls, setLs] = useState<ListingStats | null>(null);
  const [radar, setRadar] = useState<RadarOverview | null>(null);

  useEffect(() => {
    sb.rpc('radar_overview').then(({ data }) => setRadar((data as RadarOverview) ?? null));
    sb.rpc('admin_listing_stats').then(({ data }) => setLs((data as ListingStats) ?? null));
    sb.rpc('admin_stats', { p_weeks: 12 }).then(({ data, error: e }) =>
      e ? setError(e.message) : setStats(data as Stats),
    );
    const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
    sb.from('places')
      .select('id, name, last_verified_at')
      .eq('status', 'active')
      .or(`last_verified_at.is.null,last_verified_at.lt.${cutoff}`)
      .order('last_verified_at', { ascending: true, nullsFirst: true })
      .limit(50)
      .then(({ data }) => setStale((data ?? []) as Stale[]));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!stats) return <p>Loading…</p>;
  const w = stats.weekly_plans[0];
  return (
    <>
      <h1>Dashboard</h1>
      <ProductHealth />
      {radar ? (
        <>
          <h2>New finds</h2>
          <div className="grid">
            <a
              href="https://hangoutz.pages.dev/radar"
              target="_blank"
              rel="noreferrer"
              className="card ink"
              style={{ textDecoration: 'none' }}
            >
              <div className="muted">Waiting for the weekly review</div>
              <div className="stat">{radar.waiting}</div>
            </a>
            <div className="card">
              <div className="muted">Good new ones this week, aiming for {radar.goal}</div>
              <div className="stat">{radar.this_week}</div>
            </div>
            <div className="card">
              <div className="muted">Last week</div>
              <div className="stat">{radar.last_week}</div>
            </div>
          </div>
        </>
      ) : null}
      {ls ? (
        <>
          <h2>Listings</h2>
          <div className="grid">
            <Link href="/listings" className="card ink" style={{ textDecoration: 'none' }}>
              <div className="muted">Waiting for review</div>
              <div className="stat">{ls.pending}</div>
            </Link>
            <div className="card">
              <div className="muted">Published</div>
              <div className="stat">{ls.published}</div>
            </div>
            <Link href="/reports" className="card" style={{ textDecoration: 'none' }}>
              <div className="muted">Open listing reports</div>
              <div className="stat">{ls.open_reports}</div>
            </Link>
            <Link href="/listings" className="card" style={{ textDecoration: 'none' }}>
              <div className="muted">Not checked in 90 days</div>
              <div className="stat">{ls.stale}</div>
            </Link>
            <Link href="/listings" className="card" style={{ textDecoration: 'none' }}>
              <div className="muted">Over, to archive</div>
              <div className="stat">{ls.over}</div>
            </Link>
            <Link href="/organisations" className="card" style={{ textDecoration: 'none' }}>
              <div className="muted">Organisations to review</div>
              <div className="stat">{ls.pending_organisations}</div>
            </Link>
          </div>
          <h2>Places and plans</h2>
        </>
      ) : null}
      <div className="grid">
        <div className="card ink">
          <div className="muted">Plans this week</div>
          <div className="stat">{w?.plans_created ?? 0}</div>
        </div>
        <div className="card ink">
          <div className="muted">Reached a decision</div>
          <div className="stat">{w?.pct_locked ?? 0}%</div>
        </div>
        <div className="card">
          <div className="muted">Users</div>
          <div className="stat">{stats.totals.users}</div>
        </div>
        <div className="card">
          <div className="muted">Active places</div>
          <div className="stat">{stats.totals.active_places}</div>
        </div>
        <Link href="/reports" className="card" style={{ textDecoration: 'none' }}>
          <div className="muted">Open reports</div>
          <div className="stat">{stats.totals.open_reports}</div>
        </Link>
        <div className="card">
          <div className="muted">Need verification</div>
          <div className="stat">{stats.totals.stale_places}</div>
        </div>
      </div>

      <h2>Weekly plans</h2>
      <table>
        <thead>
          <tr>
            <th>Week of</th>
            <th>Created</th>
            <th>Locked</th>
            <th>% locked</th>
            <th>Median voters</th>
            <th>Guest → signup</th>
          </tr>
        </thead>
        <tbody>
          {stats.weekly_plans.map((r) => (
            <tr key={r.week}>
              <td>{r.week}</td>
              <td>{r.plans_created}</td>
              <td>{r.plans_locked}</td>
              <td>{r.pct_locked ?? 0}%</td>
              <td>{stats.votes_per_plan.find((v) => v.week === r.week)?.median_voters ?? 0}</td>
              <td>{stats.guest_conversion.find((g) => g.week === r.week)?.pct_converted ?? 0}%</td>
            </tr>
          ))}
          {stats.weekly_plans.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">
                No plans yet.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <h2>Needs verification (not checked in 90 days)</h2>
      <table>
        <tbody>
          {stale.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={`/places/${p.id}`}>{p.name}</Link>
              </td>
              <td className="muted">{p.last_verified_at ?? 'never verified'}</td>
            </tr>
          ))}
          {stale.length === 0 ? (
            <tr>
              <td className="ok">Everything is verified.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
