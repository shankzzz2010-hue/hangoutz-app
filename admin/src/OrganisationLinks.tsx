'use client';
import { ORGANISATION_RELATIONS, RELATION_PHRASE, type OrganisationRelation } from '@kaki/shared';
import { useEffect, useState } from 'react';

import { sb } from '@/supabase';

type Org = { id: string; name: string; verified_at: string | null; status: string };
type Link = {
  organisation_id: string;
  relation: OrganisationRelation;
  confirmed_at: string | null;
};

/**
 * The organisations linked to a listing and how (ADR-039). One listing, many links: add a
 * supporter or promoter here instead of copying the listing. Links you add are confirmed; only
 * confirm someone else's proposal once the organisation has told you it is true. The organiser
 * link of the listing's own organisation follows the Organisation field above.
 */
export function OrganisationLinks({ listingId, orgs }: { listingId: string; orgs: Org[] }) {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [org, setOrg] = useState('');
  const [relation, setRelation] = useState<OrganisationRelation>('supported_by');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error: e } = await sb
      .from('opportunity_organisations')
      .select('organisation_id, relation, confirmed_at')
      .eq('opportunity_id', listingId);
    if (e) setError(e.message);
    else setLinks((data ?? []) as Link[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingId]);

  async function call(fn: string, args: Record<string, unknown>) {
    setError(null);
    const { error: e } = await sb.rpc(fn, { p_listing: listingId, ...args });
    if (e) setError(e.message);
    void load();
  }

  const name = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;
  const published = orgs.filter((o) => o.status === 'published');
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Organisations involved</h3>
      {error ? <p className="error">{error}</p> : null}
      {!links ? <p>Loading…</p> : null}
      {links && links.length === 0 ? <p className="muted">None linked yet.</p> : null}
      {links?.length ? (
        <table>
          <tbody>
            {links.map((l) => (
              <tr key={`${l.organisation_id}-${l.relation}`}>
                <td>{RELATION_PHRASE[l.relation]}</td>
                <td>
                  <strong>{name(l.organisation_id)}</strong>
                </td>
                <td>
                  {l.confirmed_at ? (
                    <span className="ok">confirmed</span>
                  ) : (
                    <span className="muted">proposed, not public</span>
                  )}
                </td>
                <td>
                  <div className="chips">
                    {l.confirmed_at ? (
                      <button
                        className="ghost"
                        onClick={() =>
                          call('confirm_listing_link', {
                            p_org: l.organisation_id,
                            p_relation: l.relation,
                            p_confirmed: false,
                          })
                        }
                      >
                        Withdraw confirmation
                      </button>
                    ) : (
                      <button
                        className="signal"
                        onClick={() => {
                          if (
                            window.confirm(
                              'Has the organisation confirmed it is involved like this?',
                            )
                          )
                            void call('confirm_listing_link', {
                              p_org: l.organisation_id,
                              p_relation: l.relation,
                              p_confirmed: true,
                            });
                        }}
                      >
                        Confirm
                      </button>
                    )}
                    <button
                      className="ghost"
                      onClick={() =>
                        call('unlink_listing_organisation', {
                          p_org: l.organisation_id,
                          p_relation: l.relation,
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="row">
        <label>
          Organisation
          <select value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Choose…</option>
            {published.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          How it is involved
          <select
            value={relation}
            onChange={(e) => setRelation(e.target.value as OrganisationRelation)}
          >
            {ORGANISATION_RELATIONS.map((r) => (
              <option key={r} value={r}>
                {RELATION_PHRASE[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        disabled={!org}
        onClick={() => {
          if (window.confirm('Only add a link the organisation has confirmed. Add it?'))
            void call('link_listing_organisation', { p_org: org, p_relation: relation });
        }}
      >
        Link organisation
      </button>
    </div>
  );
}
