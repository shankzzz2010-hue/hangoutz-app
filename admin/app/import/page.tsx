'use client';
import {
  mrtFor,
  parsePlacesCsv,
  PLACE_CSV_COLUMNS,
  type CsvRowError,
  type ParsedPlaceRow,
} from '@kaki/shared';
import { useState } from 'react';

import { useSession } from '@/AdminGate';
import { sb } from '@/supabase';

/**
 * Bulk add/update from a spreadsheet: export it as CSV with the columns below. Rows match
 * existing places by slug. Missing coordinates are looked up on OneMap by postal code or
 * address; nearest MRT and walk time are always filled. Everything imports as-is (status
 * defaults to hidden) so nothing unverified goes live by accident.
 */
export default function Import() {
  const session = useSession();
  const [rows, setRows] = useState<ParsedPlaceRow[]>([]);
  const [errors, setErrors] = useState<CsvRowError[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    const r = parsePlacesCsv(await file.text());
    setRows(r.rows);
    setErrors(r.errors);
    setLog([]);
  }

  async function run() {
    setBusy(true);
    const out: string[] = [];
    const ready = [];
    for (const r of rows) {
      const p = { ...r.row };
      if (p.lat === null || p.lng === null) {
        const res = await fetch('/api/geocode', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({ query: p.postal_code || p.address }),
        });
        const body = await res.json();
        if (!res.ok) {
          out.push(`line ${r.line} ${p.name}: ${body.error}`);
          continue;
        }
        Object.assign(p, {
          lat: body.lat,
          lng: body.lng,
          postal_code: p.postal_code ?? body.postalCode,
        });
      }
      if (!p.nearest_mrt || p.walk_minutes === null) {
        const m = mrtFor(p.lat!, p.lng!);
        if (m) Object.assign(p, { nearest_mrt: m.nearestMrt, walk_minutes: m.walkMinutes });
      }
      ready.push(p);
    }
    if (ready.length) {
      const { error } = await sb.from('places').upsert(ready, { onConflict: 'slug' });
      out.push(
        error
          ? `Import failed: ${error.message}`
          : `Imported ${ready.length} places (matched by slug).`,
      );
    }
    setLog(out);
    setBusy(false);
  }

  return (
    <>
      <h1>CSV import</h1>
      <div className="card">
        <p>
          Columns (any order; only name, slug, category, description, address and area are
          required):
          <br />
          <code>{PLACE_CSV_COLUMNS.join(', ')}</code>
        </p>
        <p className="muted">
          Tags like <code>{'{under_10,rainy_day}'}</code>. Opening hours as JSON, e.g.{' '}
          <code>{'{"mon":[["08:00","22:00"]]}'}</code>. The repo file supabase/seed/places.csv is a
          working example.
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => e.target.files?.[0] && load(e.target.files[0])}
        />
      </div>
      {errors.length ? (
        <div className="card">
          <h2 className="error">Fix these first</h2>
          {errors.map((e) => (
            <p key={`${e.line}${e.message}`}>
              Line {e.line}: {e.message}
            </p>
          ))}
        </div>
      ) : null}
      {rows.length ? (
        <>
          <p>
            {rows.length} rows ready · {rows.filter((r) => r.row.lat === null).length} need
            geocoding
          </p>
          <button className="signal" disabled={busy || errors.length > 0} onClick={run}>
            {busy ? 'Importing…' : `Import ${rows.length} places`}
          </button>
          <table style={{ marginTop: 16 }}>
            <thead>
              <tr>
                <th>Line</th>
                <th>Name</th>
                <th>Area</th>
                <th>Status</th>
                <th>Coordinates</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td>{r.row.name}</td>
                  <td>{r.row.area}</td>
                  <td>{r.row.status}</td>
                  <td>
                    {r.row.lat !== null ? 'Yes' : <span className="muted">OneMap lookup</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {log.map((l) => (
        <p key={l} className={l.startsWith('Imported') ? 'ok' : 'error'}>
          {l}
        </p>
      ))}
    </>
  );
}
