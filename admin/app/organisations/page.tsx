'use client';
import { ORGANISATION_KIND_LABELS, ORGANISATION_KINDS, type OrganisationKind } from '@kaki/shared';
import { Fragment, useEffect, useState } from 'react';

import { sgDateTime } from '@/listings';
import { sb } from '@/supabase';

type Org = {
  id: string;
  name: string;
  kind: OrganisationKind;
  description: string | null;
  website_url: string | null;
  area: string | null;
  planning_area: string | null;
  featured_rank: number | null;
  is_sample: boolean;
  status: 'pending' | 'published' | 'rejected';
  verified_at: string | null;
  created_at: string;
};
type Member = { user_id: string; username: string; display_name: string; role: string };

const FILTERS = ['pending', 'published', 'rejected'] as const;

/**
 * Organisations and their members (spec 7.4, 14.15). "Verify" means you confirmed the people on
 * the account really run the organisation, e.g. by an email from its official domain or a post
 * on its official page. Only then does the app show "Verified organiser".
 */
export default function Organisations() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('pending');
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error: e } = await sb
      .from('organisations')
      .select(
        'id, name, kind, description, website_url, area, planning_area, featured_rank, is_sample, status, verified_at, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(500);
    if (e) setError(e.message);
    else setOrgs((data ?? []) as Org[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function act(id: string, action: 'publish' | 'verify' | 'unverify' | 'reject') {
    if (
      action === 'verify' &&
      !window.confirm('Have you confirmed the people on this account really run it?')
    )
      return;
    const { error: e } = await sb.rpc('admin_set_organisation', { p_org: id, p_action: action });
    if (e) return setError(e.message);
    void load();
  }

  const rows = (orgs ?? []).filter((o) => o.status === filter);
  return (
    <>
      <h1>Organisations</h1>
      <AddOrganisation onAdded={load} />
      <div className="chips">
        {FILTERS.map((f) => (
          <button
            key={f}
            className={`chip${filter === f ? ' on' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f} ({(orgs ?? []).filter((o) => o.status === f).length})
          </button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      {!orgs ? <p>Loading…</p> : null}
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Kind</th>
            <th>Website</th>
            <th>Registered</th>
            <th>Verified</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <Fragment key={o.id}>
              <tr>
                <td>
                  <strong>{o.name}</strong>
                  {o.description ? <div className="muted">{o.description}</div> : null}
                </td>
                <td>
                  {ORGANISATION_KIND_LABELS[o.kind]}
                  {o.planning_area ? <div className="muted">{o.planning_area}</div> : null}
                  {o.featured_rank ? (
                    <div className="muted">Explore position {o.featured_rank}</div>
                  ) : null}
                  {o.is_sample ? <div className="muted">SAMPLE</div> : null}
                </td>
                <td>
                  {o.website_url ? (
                    <a href={o.website_url} target="_blank" rel="noreferrer noopener">
                      {o.website_url.replace(/^https:\/\//, '')}
                    </a>
                  ) : (
                    <span className="muted">none</span>
                  )}
                </td>
                <td>{sgDateTime(o.created_at)}</td>
                <td>
                  {o.verified_at ? (
                    <span className="ok">{sgDateTime(o.verified_at)}</span>
                  ) : (
                    <span className="muted">no</span>
                  )}
                </td>
                <td>
                  <div className="chips">
                    {o.status !== 'published' ? (
                      <button onClick={() => act(o.id, 'publish')}>Publish</button>
                    ) : null}
                    {!o.verified_at && o.status !== 'rejected' ? (
                      <button className="signal" onClick={() => act(o.id, 'verify')}>
                        Verify
                      </button>
                    ) : null}
                    {o.verified_at ? (
                      <button className="ghost" onClick={() => act(o.id, 'unverify')}>
                        Withdraw verification
                      </button>
                    ) : null}
                    {o.status !== 'rejected' ? (
                      <button className="ghost" onClick={() => act(o.id, 'reject')}>
                        Reject
                      </button>
                    ) : null}
                    <button className="ghost" onClick={() => setOpen(open === o.id ? null : o.id)}>
                      Members
                    </button>
                  </div>
                </td>
              </tr>
              {open === o.id ? (
                <tr>
                  <td colSpan={6}>
                    <Members orgId={o.id} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          ))}
          {orgs && rows.length === 0 ? (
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

function Members({ orgId }: { orgId: string }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error: e } = await sb.rpc('admin_organisation_members', { p_org: orgId });
    if (e) setError(e.message);
    else setMembers((data ?? []) as Member[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function add() {
    setError(null);
    const { error: e } = await sb.rpc('admin_add_organisation_member', {
      p_org: orgId,
      p_username: username,
      p_role: role,
    });
    if (e) return setError(e.message);
    setUsername('');
    void load();
  }
  async function remove(userId: string) {
    const { error: e } = await sb
      .from('organisation_members')
      .delete()
      .eq('organisation_id', orgId)
      .eq('user_id', userId);
    if (e) return setError(e.message);
    void load();
  }

  return (
    <div className="card">
      {error ? <p className="error">{error}</p> : null}
      <table>
        <tbody>
          {(members ?? []).map((m) => (
            <tr key={m.user_id}>
              <td>
                {m.display_name} <span className="muted">@{m.username}</span>
              </td>
              <td>{m.role}</td>
              <td>
                <button className="ghost" onClick={() => remove(m.user_id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label style={{ flex: 1 }}>
          Add by exact username
          <input value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>
          Role
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">Editor (can post)</option>
            <option value="owner">Owner</option>
          </select>
        </label>
        <button onClick={add} disabled={!username.trim()}>
          Add
        </button>
      </div>
    </div>
  );
}

/**
 * Add an organisation directly (ADR-039): how Community Clubs and well-known organisations get a
 * page before anyone from them signs up. Use only facts from the organisation itself: no
 * invented descriptions, logos or partnerships. It is published but not verified; verify it once
 * someone who runs it is a member.
 */
function AddOrganisation({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<OrganisationKind>('community_club');
  const [area, setArea] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [rank, setRank] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || areas.length) return;
    void sb
      .from('planning_areas')
      .select('name')
      .order('name')
      .then(({ data }) => setAreas((data ?? []).map((a: { name: string }) => a.name)));
  }, [open, areas.length]);

  async function add() {
    setError(null);
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const { error: e } = await sb.from('organisations').insert({
      slug: `${base || 'organisation'}-${Math.random().toString(16).slice(2, 8)}`,
      name: name.trim(),
      kind,
      planning_area: area || null,
      area: area || null,
      description: description.trim() || null,
      website_url: website.trim() || null,
      featured_rank: rank ? Number(rank) : null,
      status: 'published',
    });
    if (e) return setError(e.message);
    setName('');
    setDescription('');
    setWebsite('');
    setRank('');
    setOpen(false);
    onAdded();
  }

  if (!open) {
    return (
      <p>
        <button onClick={() => setOpen(true)}>Add an organisation or Community Club</button>
      </p>
    );
  }
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Add an organisation</h2>
      {error ? <p className="error">{error}</p> : null}
      <div className="row">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </label>
        <label>
          Kind
          <select value={kind} onChange={(e) => setKind(e.target.value as OrganisationKind)}>
            {ORGANISATION_KINDS.map((k) => (
              <option key={k} value={k}>
                {ORGANISATION_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Planning area{kind === 'community_club' ? ' (required)' : ''}
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">None</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Description, in the organisation&apos;s own published words or your original summary
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="row">
        <label>
          Official website (https://)
          <input value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        <label>
          Position in Explore (1 to 100, blank for none)
          <input value={rank} onChange={(e) => setRank(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <div className="chips">
        <button
          className="signal"
          disabled={name.trim().length < 2 || (kind === 'community_club' && !area)}
          onClick={() => void add()}
        >
          Add and publish
        </button>
        <button className="ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
