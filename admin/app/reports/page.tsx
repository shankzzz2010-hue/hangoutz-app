'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { LISTING_REPORT_LABELS, type ListingReportReason } from '@kaki/shared';

import { sgDateTime } from '@/listings';
import { sb } from '@/supabase';

type Report = {
  id: string;
  reason: string;
  note: string | null;
  created_at: string;
  resolved: boolean;
  place: { id: string; name: string; status: string } | null;
};

const REASON: Record<string, string> = {
  closed: 'Closed',
  moved: 'Moved',
  wrong_info: 'Wrong info',
  inappropriate: 'Inappropriate',
  other: 'Other',
};

/** Reports from the app's "Report an issue". Reporter identity is never shown here. */
export default function Reports() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(resolved: boolean) {
    const { data, error: e } = await sb
      .from('reports')
      .select('id, reason, note, created_at, resolved, place:places(id, name, status)')
      .eq('resolved', resolved)
      .order('created_at', { ascending: false })
      .limit(200);
    if (e) setError(e.message);
    else setRows((data ?? []) as unknown as Report[]);
  }
  useEffect(() => {
    void load(showResolved);
  }, [showResolved]);

  async function resolve(r: Report, closePlace = false) {
    if (closePlace && r.place) {
      const { error: e } = await sb
        .from('places')
        .update({ status: 'closed' })
        .eq('id', r.place.id);
      if (e) return setError(e.message);
    }
    const { error: e } = await sb.from('reports').update({ resolved: true }).eq('id', r.id);
    if (e) return setError(e.message);
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? null);
  }

  return (
    <>
      <h1>Reports</h1>
      <ListingReports />
      <MessageReports />
      <CommentReports />
      <h2>Places</h2>
      <label>
        <input
          type="checkbox"
          checked={showResolved}
          onChange={(e) => setShowResolved(e.target.checked)}
        />{' '}
        Show resolved
      </label>
      {error ? <p className="error">{error}</p> : null}
      {!rows ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Place</th>
            <th>Reason</th>
            <th>Note</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows?.map((r) => (
            <tr key={r.id}>
              <td>{r.created_at.slice(0, 10)}</td>
              <td>
                {r.place ? (
                  <Link href={`/places/${r.place.id}`}>{r.place.name}</Link>
                ) : (
                  'Deleted place'
                )}
              </td>
              <td>{REASON[r.reason] ?? r.reason}</td>
              <td>{r.note ?? <span className="muted">none</span>}</td>
              <td>
                {!r.resolved ? (
                  <div className="chips">
                    <button onClick={() => resolve(r)}>Resolve</button>
                    {r.reason === 'closed' && r.place?.status !== 'closed' ? (
                      <button className="signal" onClick={() => resolve(r, true)}>
                        Mark place closed
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <span className="ok">Resolved</span>
                )}
              </td>
            </tr>
          ))}
          {rows && rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="ok">
                Nothing to review.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}

type MessageReport = {
  id: string;
  reason: string;
  body_copy: string;
  created_at: string;
  resolved: boolean;
  message_id: string | null;
  sender: { username: string; display_name: string } | null;
};

const MESSAGE_REASON: Record<string, string> = {
  harassment: 'Harassment',
  spam: 'Spam',
  inappropriate: 'Inappropriate',
  other: 'Other',
};

/**
 * Reported chat messages. Admins never read chats: they see only the copy of the one message
 * that was reported, and who sent it (never who reported it). Aim to act within 24 hours.
 */
function MessageReports() {
  const [rows, setRows] = useState<MessageReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void sb
      .from('message_reports')
      .select(
        'id, reason, body_copy, created_at, resolved, message_id, sender:profiles!message_reports_sender_id_fkey(username, display_name)',
      )
      .eq('resolved', false)
      .order('created_at', { ascending: true })
      .limit(200)
      .then(({ data, error: e }) => {
        if (e) setError(e.message);
        else setRows((data ?? []) as unknown as MessageReport[]);
      });
  }, []);

  async function dismiss(r: MessageReport) {
    const { error: e } = await sb.from('message_reports').update({ resolved: true }).eq('id', r.id);
    if (e) return setError(e.message);
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? null);
  }

  async function remove(r: MessageReport) {
    if (!window.confirm('Delete this message for everyone in the chat?')) return;
    const { error: e } = await sb.rpc('admin_remove_reported_message', { p_report: r.id });
    if (e) return setError(e.message);
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? null);
  }

  return (
    <>
      <h2>Messages</h2>
      <p className="muted">
        Oldest first. Remove anything that breaks the Terms. For repeated abuse, delete the
        sender&rsquo;s account (see docs/operations.md).
      </p>
      {error ? <p className="error">{error}</p> : null}
      {!rows ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>From</th>
            <th>Reason</th>
            <th>Message</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows?.map((r) => (
            <tr key={r.id}>
              <td>{r.created_at.slice(0, 16).replace('T', ' ')}</td>
              <td>{r.sender ? `@${r.sender.username}` : 'Deleted account'}</td>
              <td>{MESSAGE_REASON[r.reason] ?? r.reason}</td>
              <td>{r.body_copy}</td>
              <td>
                <div className="chips">
                  {r.message_id ? (
                    <button className="signal" onClick={() => remove(r)}>
                      Delete message
                    </button>
                  ) : (
                    <span className="muted">Already deleted</span>
                  )}
                  <button onClick={() => dismiss(r)}>No action</button>
                </div>
              </td>
            </tr>
          ))}
          {rows && rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="ok">
                No reported messages.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}

type CommentReport = {
  id: string;
  comment: string | null;
  rating: number;
  place: string;
  author: string;
  hidden: boolean;
  reports: number;
  reasons: string[];
};

/** Comments on places. Three separate reports hide one until someone here has looked. */
function CommentReports() {
  const [rows, setRows] = useState<CommentReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void sb.rpc('admin_rating_reports').then(({ data, error: e }) => {
      if (e) setError(e.message);
      else setRows((data ?? []) as CommentReport[]);
    });
  }, []);

  async function decide(r: CommentReport, keep: boolean) {
    const { error: e } = await sb.rpc('moderate_rating', { p_rating: r.id, p_keep: keep });
    if (e) return setError(e.message);
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? null);
  }

  return (
    <>
      <h2>Comments on places</h2>
      <p className="muted">
        Hidden ones first. Keep shows it again; Remove deletes the words and leaves the stars. Who
        reported it is never shown.
      </p>
      {error ? <p className="error">{error}</p> : null}
      {!rows && !error ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>Place</th>
            <th>From</th>
            <th>Reasons</th>
            <th>Comment</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows?.map((r) => (
            <tr key={r.id}>
              <td>{r.place}</td>
              <td>@{r.author}</td>
              <td>
                {r.reasons.join(', ').replaceAll('_', ' ')} ({r.reports})
                {r.hidden ? <strong> Hidden</strong> : null}
              </td>
              <td>
                {r.rating}/5 {r.comment}
              </td>
              <td>
                <div className="chips">
                  <button className="signal" onClick={() => decide(r, false)}>
                    Remove
                  </button>
                  <button onClick={() => decide(r, true)}>Keep</button>
                </div>
              </td>
            </tr>
          ))}
          {rows && rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="ok">
                No reported comments.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}

type ListingReport = {
  id: string;
  reason: ListingReportReason;
  note: string | null;
  created_at: string;
  listing: { id: string; title: string; status: string } | null;
};

/** Reports about listings. Who sent them is never readable, here or anywhere (ADR-038). */
function ListingReports() {
  const [rows, setRows] = useState<ListingReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error: e } = await sb
      .from('listing_reports')
      .select('id, reason, note, created_at, listing:opportunities(id, title, status)')
      .is('resolved_at', null)
      .order('created_at')
      .limit(200);
    if (e) setError(e.message);
    else setRows((data ?? []) as unknown as ListingReport[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function resolve(r: ListingReport, action: 'none' | 'cancel' | 'archive') {
    const { error: e } = await sb.rpc('resolve_listing_report', {
      p_report: r.id,
      p_action: action,
      p_resolution:
        action === 'none' ? 'Checked, no change needed' : `Listing ${action}d after a report`,
    });
    if (e) return setError(e.message);
    void load();
  }

  return (
    <>
      <h2>Listings</h2>
      {error ? <p className="error">{error}</p> : null}
      {!rows ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Listing</th>
            <th>Reason</th>
            <th>Note</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows?.map((r) => (
            <tr key={r.id}>
              <td>{sgDateTime(r.created_at)}</td>
              <td>
                {r.listing ? (
                  <Link href={`/listings/${r.listing.id}`}>{r.listing.title}</Link>
                ) : (
                  'Deleted listing'
                )}
                {r.listing ? <span className="muted"> ({r.listing.status})</span> : null}
              </td>
              <td>{LISTING_REPORT_LABELS[r.reason]}</td>
              <td>{r.note ?? <span className="muted">none</span>}</td>
              <td>
                <div className="chips">
                  <button onClick={() => resolve(r, 'none')}>Resolve</button>
                  {r.listing?.status === 'published' ? (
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
          {rows && rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="ok">
                No open listing reports.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
