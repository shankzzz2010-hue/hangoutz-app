-- Organisation discovery (ADR-039): planning areas, community clubs, organisation-to-listing links.
begin;

select tests.as_owner();
\ir ../seed/dev-sample-listings.sql
create temp table u on commit drop as select
  tests.make_user('org_eve') as eve,   -- admin
  tests.make_user('org_yan') as yan,   -- member of a verified organisation
  tests.make_user('org_una') as una,   -- member of an unverified organisation
  tests.make_user('org_sam') as sam,   -- submitted a community listing
  tests.make_user('org_zed') as zed;   -- nobody in particular
grant select on u to anon, authenticated;
insert into admins values ((select eve from u));

insert into organisations (id, slug, name, kind, status, verified_at) values
  ('00000000-0000-4000-b000-000000000001', 'verified-org', 'Verified Org', 'nonprofit', 'published', now()),
  ('00000000-0000-4000-b000-000000000002', 'plain-org', 'Plain Org', 'community_group', 'published', null),
  ('00000000-0000-4000-b000-000000000003', 'other-org', 'Other Org', 'nonprofit', 'published', now()),
  ('00000000-0000-4000-b000-000000000004', 'hidden-org', 'Hidden Org', 'nonprofit', 'pending', null);
insert into organisation_members (organisation_id, user_id, role) values
  ('00000000-0000-4000-b000-000000000001', (select yan from u), 'owner'),
  ('00000000-0000-4000-b000-000000000002', (select una from u), 'owner');
insert into opportunities (id, slug, title, type, category, description, organiser_name, source_type,
                           status, starts_at, created_by)
values
  ('00000000-0000-4000-c000-000000000001', 'org-clean-up', 'Canal clean-up', 'volunteering', 'environment',
   'Clearing litter along the canal.', 'Some Charity', 'community', 'published', now() + interval '5 days',
   (select sam from u)),
  ('00000000-0000-4000-c000-000000000002', 'org-past', 'An old talk', 'event', 'education',
   'A talk that already happened.', 'Some Charity', 'admin', 'published', now() - interval '20 days', null);

-- Reference data and constraints -------------------------------------------------------------
select tests.as_anon();
select tests.eq((select count(*) from planning_areas), 55, 'all 55 planning areas are readable signed out');
select tests.as_owner();
select tests.throws($$insert into organisations (slug, name, kind, status) values ('a-cc', 'A CC', 'community_club', 'published')$$,
  'a community club needs a planning area', '23514');
select tests.throws($$insert into organisations (slug, name, kind, status, planning_area)
  values ('b-cc', 'B CC', 'community_club', 'published', 'Atlantis')$$, 'and it must be a real one', '23503');
select tests.throws($$insert into organisations (slug, name, kind, status, is_sample) values ('x', 'Looks Real', 'other', 'published', true)$$,
  'sample organisations are always titled SAMPLE', '23514');
select tests.throws($$update organisations set verified_at = now() where is_sample$$,
  'and can never be verified', '23514');

-- Samples: one listing, many organisations ----------------------------------------------------
select tests.eq((select count(*) from organisations where is_sample), 8, 'sample organisations load');
select tests.eq((select count(*) from organisations where is_sample and kind = 'community_club'
                 and planning_area = 'Bukit Batok'), 2, 'two community clubs share one area');
select tests.as_anon();
select tests.eq((select count(*) from opportunities where slug = 'sample-beach-clean-up'), 1,
  'a listing with several organisations is still one row');
select tests.eq((select count(*) from opportunity_organisations
                 where opportunity_id = (select id from opportunities where slug = 'sample-beach-clean-up')), 2,
  'with one link per organisation and relation');
select tests.eq((select count(*) from opportunity_organisations where confirmed_at is null), 14,
  'unconfirmed links show only between sample organisations and sample listings');
select tests.ok((select open_count from organisation_directory() where slug = 'sample-youth-corps-singapore') >= 2,
  'the directory counts open listings from real rows');
select tests.eq((select open_count from organisation_directory() where slug = 'sample-punggol-21-cc'), 0,
  'a cancelled listing is not counted as open');
select tests.eq((select count(*) from organisation_directory() where slug = 'hidden-org'), 0,
  'pending organisations stay out of the directory');
select tests.throws('select created_by from opportunity_organisations', 'who made a link is private', '42501');
select tests.throws('select created_by from organisations', 'and so is who registered an organisation', '42501');
select tests.throws($$select public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'partner')$$, 'signed-out visitors cannot link', '42501');

-- Posting for an organisation keeps its organiser link in step ----------------------------------
-- (Posting needs the organisation's passkey: 99i covers it; here the unlock is given directly.)
select tests.as_owner();
insert into organisation_unlocks values ((select yan from u), '00000000-0000-4000-b000-000000000001', now() + interval '10 minutes');
select tests.login((select yan from u));
insert into opportunities (id, slug, title, type, category, description, organiser_name, source_type,
                           status, organisation_id)
values ('00000000-0000-4000-c000-000000000003', 'org-own', 'Verified Org fun run', 'event', 'sports_fitness',
        'A run around the reservoir.', 'Verified Org', 'organiser', 'pending', '00000000-0000-4000-b000-000000000001');
select tests.ok((select confirmed_at is not null from opportunity_organisations
                 where opportunity_id = '00000000-0000-4000-c000-000000000003' and relation = 'organiser'),
  'posting for an organisation makes it the confirmed organiser');
select tests.throws($$select public.unlink_listing_organisation('00000000-0000-4000-c000-000000000003',
  '00000000-0000-4000-b000-000000000001', 'organiser')$$, 'that link follows the listing, not a button', '22023');
select tests.as_anon();
select tests.eq((select count(*) from opportunity_organisations
                 where opportunity_id = '00000000-0000-4000-c000-000000000003'), 0,
  'links to a listing still in review are hidden');
select tests.as_owner();
update opportunities set organisation_id = '00000000-0000-4000-b000-000000000003'
where id = '00000000-0000-4000-c000-000000000003';
select tests.ok((select array_agg(organisation_id::text) from opportunity_organisations
                 where opportunity_id = '00000000-0000-4000-c000-000000000003')
                = array['00000000-0000-4000-b000-000000000003'], 'changing the organisation moves the link');

-- Linking ----------------------------------------------------------------------------------------
select tests.login((select zed from u));
select tests.throws($$select public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'supported_by')$$, 'strangers cannot link anyone', '42501');

select tests.login((select sam from u));
select tests.ok(public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'supported_by') = 'proposed',
  'a submitter naming a supporter only proposes it');
select tests.throws($$select public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000004', 'partner')$$, 'unpublished organisations cannot be linked', '22023');
select tests.throws($$select public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'sponsor')$$, 'relations come from a fixed list', '22023');
select tests.as_anon();
select tests.eq((select count(*) from opportunity_organisations
                 where opportunity_id = '00000000-0000-4000-c000-000000000001'), 0,
  'an unconfirmed claim is never shown as official');

select tests.login((select una from u));
select tests.ok(public.link_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000002', 'promoted_by') = 'proposed',
  'an unverified organisation naming itself only proposes');
select tests.throws($$select public.confirm_listing_link('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000002', 'promoted_by')$$, 'and cannot confirm itself', '42501');

select tests.login((select yan from u));
select tests.eq((select count(*) from opportunity_organisations
                 where organisation_id = '00000000-0000-4000-b000-000000000001' and confirmed_at is null), 1,
  'the named organisation sees the proposal');
select public.confirm_listing_link('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'supported_by');
select tests.ok(public.link_listing_organisation('00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-b000-000000000001', 'partner') = 'confirmed',
  'a verified organisation naming itself is confirmed at once');
select tests.ok(public.link_listing_organisation('00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-b000-000000000001', 'organiser') = 'proposed',
  'but claiming to organise someone else''s listing needs an admin');
select tests.as_anon();
select tests.eq((select count(*) from opportunity_organisations
                 where organisation_id = '00000000-0000-4000-b000-000000000001'), 2,
  'confirmed links are public, the organiser claim is not');
select tests.eq((select open_count from organisation_directory() where slug = 'verified-org'), 1,
  'past listings do not count as open');

select tests.login((select sam from u));
select tests.throws($$select public.unlink_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000001', 'supported_by')$$,
  'the listing side cannot remove a confirmed link', '42501');
select public.unlink_listing_organisation('00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-b000-000000000002', 'promoted_by');
select tests.eq((select count(*) from opportunity_organisations
                 where organisation_id = '00000000-0000-4000-b000-000000000002'), 0,
  'but can withdraw its own proposal');
select tests.ok((select (export_my_data())->'organisation_links'->0->>'relation') = 'supported_by',
  'the data export lists links a person proposed');

select tests.login((select eve from u));
select public.confirm_listing_link('00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-b000-000000000001', 'organiser');
select public.confirm_listing_link('00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-b000-000000000001', 'partner', false);
select tests.as_anon();
select tests.ok((select array_agg(relation) from opportunity_organisations
                 where opportunity_id = '00000000-0000-4000-c000-000000000002') = array['organiser'],
  'admins confirm and withdraw links');

-- Registering ------------------------------------------------------------------------------------
select tests.login((select zed from u));
select tests.throws($$select public.request_organisation(jsonb_build_object('name', 'My CC', 'kind', 'community_club'))$$,
  'community clubs are not self-registered', '22023');

rollback;
