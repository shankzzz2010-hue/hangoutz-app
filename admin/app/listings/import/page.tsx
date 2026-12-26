'use client';
import {
  csvRowToInsert,
  findDuplicates,
  LISTING_CSV_COLUMNS,
  LISTING_CSV_REQUIRED,
  parseListingsCsv,
  toCsv,
  type DuplicateMatch,
  type ListingCsvError,
  type ParsedListingRow,
} from '@kaki/shared';
import Link from 'next/link';
import { useState } from 'react';

import { loadListings, sgDateTime, toCandidate } from '@/listings';
import { sb } from '@/supabase';

type Checked = ParsedListingRow & {
  dupes: DuplicateMatch[];
  orgId: string | null;
  orgError: string | null;
  skip: boolean;
};

/**
 * Bulk add listings from a spreadsheet (spec Phase 7). Rows are checked against the same rules
 * as the database, compared with existing listings and with each other for duplicates, and
 * always imported as "waiting for review" so nothing goes live unchecked.
 */
export default function ImportListings() {
  const [rows, setRows] = useState<Checked[]>([]);
  const [errors, setErrors] = useState<ListingCsvError[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    setLog([]);
    const parsed = parseListingsCsv(await file.text());
    setErrors(parsed.errors);
    const existing = (await loadListings())
      .filter((l) => l.status === 'pending' || l.status === 'published')
      .map(toCandidate);
    const { data: orgs } = await sb.from('organisations').select('id, slug');
    const bySlug = new Map((orgs ?? []).map((o: { id: string; slug: string }) => [o.slug, o.id]));
    const seen: ReturnType<typeof toCandidate>[] = [];
    setRows(
      parsed.rows.map((r) => {
        const cand = {
          id: `line-${r.line}`,
          title: r.row.title,
          startsAt: r.row.starts_at,
          registrationUrl: r.row.external_registration_url,
          infoUrl: r.row.external_information_url,
          sourceUrl: r.row.source_url,
        };
        const dupes = [
          ...findDuplicates(cand, existing),
          ...findDuplicates(cand, seen).map((d) => ({
            ...d,
            why: `${d.why} (earlier in this file)`,
          })),
        ];
        seen.push(cand);
        const slug = r.row.organisation_slug;
        const orgId = slug ? (bySlug.get(slug) ?? null) : null;
        return {
          ...r,
          dupes,
          orgId,
          orgError: slug && !orgId ? `no organisation with slug "${slug}"` : null,
          skip: dupes.length > 0 || (!!slug && !orgId),
        };
      }),
    );
  }

  async function run() {
    setBusy(true);
    const out: string[] = [];
    for (const r of rows.filter((x) => !x.skip)) {
      const { error } = await sb.from('opportunities').insert(
        csvRowToInsert(r.row, {
          organisationId: r.orgId,
          slugSuffix: Math.random().toString(36).slice(2, 8),
        }),
      );
      out.push(
        error
          ? `line ${r.line} ${r.row.title}: ${error.message}`
          : `line ${r.line} ${r.row.title}: added`,
      );
    }
    setLog(out);
    setRows([]);
    setBusy(false);
  }

  const template = toCsv([
    [...LISTING_CSV_COLUMNS],
    LISTING_CSV_COLUMNS.map(
      (c) =>
        ({
          title: 'Pottery for beginners',
          type: 'workshop',
          category: 'arts_culture',
          description: 'Make a bowl in two hours; clay and glazing included.',
          organiser_name: 'Clay Studio',
          starts_at: '2027-01-16 14:00',
          ends_at: '2027-01-16 16:00',
          price_type: 'paid',
          price_min: 35,
          external_registration_url: 'https://example.org/register',
          is_online: 'no',
        })[c as string] ?? '',
    ),
  ]);

  return (
    <>
      <p>
        <Link href="/listings">← Listings</Link>
      </p>
      <h1>Import listings from CSV</h1>
      <p>
        Required columns: <code>{LISTING_CSV_REQUIRED.join(', ')}</code>. Optional:{' '}
        <code>
          {LISTING_CSV_COLUMNS.filter(
            (c) => !(LISTING_CSV_REQUIRED as readonly string[]).includes(c),
          ).join(', ')}
        </code>
        . Dates as <code>2027-01-16 14:00</code> (Singapore time). Tags are interest keys separated
        by commas. Everything imports as waiting for review.
      </p>
      <p>
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`}
          download="listings-template.csv"
        >
          Download a template
        </a>
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => e.target.files?.[0] && void load(e.target.files[0])}
      />

      {errors.length ? (
        <>
          <h2>Problems ({errors.length})</h2>
          <ul>
            {errors.map((e) => (
              <li key={`${e.line}-${e.message}`} className="error">
                line {e.line}: {e.message}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {rows.length ? (
        <>
          <h2>
            Ready to import ({rows.filter((r) => !r.skip).length} of {rows.length})
          </h2>
          <table>
            <thead>
              <tr>
                <th>Import</th>
                <th>Line</th>
                <th>Title</th>
                <th>Starts</th>
                <th>Warnings</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.line}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Import line ${r.line}`}
                      checked={!r.skip}
                      disabled={!!r.orgError}
                      onChange={(e) =>
                        setRows((rs) =>
                          rs.map((x, j) => (j === i ? { ...x, skip: !e.target.checked } : x)),
                        )
                      }
                    />
                  </td>
                  <td>{r.line}</td>
                  <td>{r.row.title}</td>
                  <td>{sgDateTime(r.row.starts_at)}</td>
                  <td>
                    {r.orgError ? <div className="error">{r.orgError}</div> : null}
                    {r.dupes.map((d) => (
                      <div key={d.id} className="muted">
                        Looks like{' '}
                        {d.id.startsWith('line-') ? (
                          d.title
                        ) : (
                          <Link href={`/listings/${d.id}`}>{d.title}</Link>
                        )}{' '}
                        ({d.why})
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Possible duplicates are unticked; tick them if they are different.
          </p>
          <button className="signal" onClick={run} disabled={busy}>
            Import {rows.filter((r) => !r.skip).length} listings
          </button>
        </>
      ) : null}

      {log.length ? (
        <>
          <h2>Result</h2>
          <ul>
            {log.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <Link href="/listings">Review them in the queue</Link>
        </>
      ) : null}
    </>
  );
}
