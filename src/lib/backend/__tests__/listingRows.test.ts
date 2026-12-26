import { LISTING_COLUMNS } from '../listingRows';

/**
 * opportunities reaches organisations two ways (organisation_id and the opportunity_organisations
 * link table), so PostgREST rejects a bare `organisations(...)` embed with PGRST201 and the
 * listing page cannot load. The database tests cannot see this; this guards it.
 */
describe('LISTING_COLUMNS', () => {
  it('names which relationship to organisations it embeds', () => {
    expect(LISTING_COLUMNS).toContain('organisations!opportunities_organisation_id_fkey(');
    expect(LISTING_COLUMNS).not.toMatch(/organisations\(/);
  });
});
