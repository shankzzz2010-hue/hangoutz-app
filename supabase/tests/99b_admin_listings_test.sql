-- Organiser and admin infrastructure (Phase 7, ADR-038): reports, moderation, expiry, organisations.
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('adm_eve') as eve,   -- admin
  tests.make_user('adm_amy') as amy,   -- submits a listing
  tests.make_user('adm_bob') as bob;   -- reports listings, registers an organisation
grant select on u to anon, authenticated;
insert into admins values ((select eve from u));

-- Fixtures, inserted with no user (like the seed) -------------------------------------------------
insert into opportunities (id, slug, title, type, category, description, organiser_name, source_type,
                           status, starts_at, ends_at, registration_deadline, source_url)
values
  ('00000000-0000-4000-a000-000000000001', 'adm-past-talk', 'A talk last month', 'event', 'education',
   'A public lecture that already happened.', 'Library', 'admin', 'published',
   now() - interval '30 days', now() - interval '30 days' + interval '2 hours', null, null),
  ('00000000-0000-4000-a000-000000000002', 'adm-future-talk', 'A talk next week', 'event', 'education',
   'A public lecture coming up soon.', 'Library', 'admin', 'published',
   now() + interval '7 days', null, null, null),
  ('00000000-0000-4000-a000-000000000003', 'adm-old-project', 'An old project', 'project', 'community',
   'A project whose dates passed but whose history should stay.', 'Team', 'admin', 'published',
   now() - interval '90 days', now() - interval '60 days', null, null),
  ('00000000-0000-4000-a000-000000000004', 'adm-closed-programme', 'A closed programme', 'programme',
   'education', 'Applications closed long ago and it has no dates.', 'Council', 'admin', 'published',
   null, null, now() - interval '45 days', null),
  ('00000000-0000-4000-a000-000000000005', 'adm-recent-deadline', 'A just-closed programme', 'programme',
   'education', 'Applications closed last week; keep it for now.', 'Council', 'admin', 'published',
   null, null, now() - interval '7 days', null),
  ('00000000-0000-4000-a000-000000000006', 'adm-recurring', 'A weekly class', 'workshop', 'education',
   'First session passed, more sessions are coming up.', 'CC', 'admin', 'published',
   now() - interval '20 days', null, null, null);
insert into opportunity_occurrences (opportunity_id, starts_at)
values ('00000000-0000-4000-a000-000000000006', now() + interval '5 days');

select tests.login((select amy from u));
insert into opportunities (id, slug, title, type, category, description, organiser_name, source_type,
                           status, source_url)
values ('00000000-0000-4000-a000-000000000010', 'adm-amy-sub', 'Amy''s clean-up', 'volunteering',
        'environment', 'Beach clean-up every first Sunday.', 'Amy', 'community', 'pending',
        'https://example.org/cleanup');

-- Reports ----------------------------------------------------------------------------------------
select tests.login((select bob from u));
select public.report_listing('00000000-0000-4000-a000-000000000002', 'wrong_info', 'The date is wrong');
select tests.throws($$select public.report_listing('00000000-0000-4000-a000-000000000002', 'expired')$$,
  'one open report per person per listing', '23505');
select tests.throws($$select public.report_listing('00000000-0000-4000-a000-000000000002', 'rude')$$,
  'reasons come from a fixed list', '22023');
select tests.throws($$select public.report_listing('00000000-0000-4000-a000-000000000010', 'scam')$$,
  'nobody can report a listing they cannot see', 'P0002');
select tests.eq((select count(*) from listing_reports), 0, 'reporters cannot read reports back');
select tests.throws($$insert into listing_reports (opportunity_id, reason) values
  ('00000000-0000-4000-a000-000000000002', 'other')$$, 'reports are only sent through report_listing', '42501');
select tests.as_anon();
select tests.throws($$select public.report_listing('00000000-0000-4000-a000-000000000002', 'other')$$,
  'signed-out visitors cannot report', '42501');

select tests.login((select eve from u));
select tests.eq((select count(*) from listing_reports where resolved_at is null), 1, 'admins read open reports');
select tests.throws('select reporter_id from listing_reports', 'but never who sent them', '42501');
select tests.eq(((select public.admin_listing('00000000-0000-4000-a000-000000000002'))->>'open_reports')::int, 1,
  'the listing shows its open report count');

-- Moderation ----------------------------------------------------------------------------------------
select tests.login((select amy from u));
select tests.throws($$select public.moderate_listing('00000000-0000-4000-a000-000000000010', 'publish')$$,
  'only admins moderate', '42501');
select tests.throws('select public.admin_listings()', 'only admins read the queue', '42501');
select tests.throws('select public.admin_listing_stats()', 'only admins read the stats', '42501');

select tests.login((select eve from u));
select tests.ok(jsonb_array_length(public.admin_listings('pending')) >= 1, 'the queue shows pending listings');
select tests.ok(not (public.admin_listing('00000000-0000-4000-a000-000000000010') ? 'created_by'),
  'the queue never says who sent a listing');
select tests.throws($$select public.moderate_listing('00000000-0000-4000-a000-000000000010', 'reject', '')$$,
  'a rejection needs a reason', '22023');
select public.moderate_listing('00000000-0000-4000-a000-000000000010', 'reject', 'Please add the date');
select tests.ok((public.admin_listing('00000000-0000-4000-a000-000000000010'))->>'rejection_reason'
  = 'Please add the date', 'admins read the reason');
select tests.login((select amy from u));
select tests.ok((select rejection_reason from my_submissions() where id = '00000000-0000-4000-a000-000000000010')
  = 'Please add the date', 'and the submitter sees it');
select tests.login((select eve from u));
select tests.throws($$select public.moderate_listing('00000000-0000-4000-a000-000000000010', 'cancel')$$,
  'a rejected listing cannot be cancelled', '22023');
select tests.ok(public.moderate_listing('00000000-0000-4000-a000-000000000010', 'restore') = 'pending',
  'restoring a rejected listing sends it back to the queue');
select tests.ok(public.moderate_listing('00000000-0000-4000-a000-000000000010', 'publish') = 'published',
  'publishing it');
select tests.ok((select verified_at is not null and published_at is not null from opportunities
  where id = '00000000-0000-4000-a000-000000000010'), 'stamps when it was checked and published');
select tests.ok(((public.admin_listing('00000000-0000-4000-a000-000000000010'))->>'rejection_reason') is null,
  'and clears the old reason');
select tests.ok(public.moderate_listing('00000000-0000-4000-a000-000000000010', 'cancel') = 'cancelled',
  'cancelling it');
select tests.as_anon();
select tests.eq((select count(*) from opportunities where id = '00000000-0000-4000-a000-000000000010'), 1,
  'a cancelled listing stays visible so saved items can explain it');

-- Resolving a report, acting on its listing ------------------------------------------------------
select tests.login((select eve from u));
select public.resolve_listing_report((select id from listing_reports limit 1), 'none', 'Date fixed');
select tests.eq((select count(*) from listing_reports where resolved_at is null), 0, 'resolving closes it');
select tests.throws($$select public.resolve_listing_report((select id from listing_reports limit 1))$$,
  'a closed report cannot be closed again', 'P0002');
select tests.login((select bob from u));
select public.report_listing('00000000-0000-4000-a000-000000000002', 'scam');
select tests.login((select eve from u));
select public.resolve_listing_report((select id from listing_reports where resolved_at is null), 'archive', 'Fake');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000002') = 'archived',
  'resolving can archive the listing in the same step');
select public.moderate_listing('00000000-0000-4000-a000-000000000002', 'restore');

-- Expiry ------------------------------------------------------------------------------------------
select tests.login((select amy from u));
select tests.throws('select public.expire_listings()', 'only admins run expiry by hand', '42501');
select tests.login((select eve from u));
select tests.ok((public.admin_listing_stats())->>'over' is not null, 'the stats count what is over');
select public.expire_listings();
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000001') = 'archived',
  'a past event is archived');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000002') = 'published',
  'a future event is not');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000003') = 'published',
  'projects are never archived automatically');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000004') = 'archived',
  'a programme whose deadline passed over 30 days ago is archived');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000005') = 'published',
  'one that closed last week is kept');
select tests.ok((select status from opportunities where id = '00000000-0000-4000-a000-000000000006') = 'published',
  'a listing with a session still to come is kept');
select tests.as_anon();
select tests.eq((select count(*) from opportunities where id = '00000000-0000-4000-a000-000000000001'), 1,
  'archived listings stay readable, nothing is deleted');

-- Organisations ---------------------------------------------------------------------------------
select tests.login((select bob from u));
create temp table g on commit drop as select public.request_organisation(jsonb_build_object(
  'name', 'Bishan Beach Crew', 'kind', 'community_group', 'websiteUrl', 'https://example.org/crew')) as id;
grant select on g to anon, authenticated;
select tests.ok((select status from my_organisations()) = 'pending', 'a new organisation waits for review');
select tests.ok((select role from my_organisations()) = 'owner', 'and its requester owns it');
select tests.throws($$select public.request_organisation(jsonb_build_object('name', 'bishan beach crew', 'kind', 'other'))$$,
  'names are unique, ignoring case', '23505');
update organisations set verified_at = now(), status = 'published' where id = (select id from g);
select tests.ok((select status = 'pending' and verified_at is null from organisations where id = (select id from g)),
  'members cannot verify their own organisation');
select tests.throws($$select public.admin_set_organisation((select id from g), 'verify')$$,
  'only admins verify', '42501');
select tests.as_anon();
select tests.eq((select count(*) from organisations where name = 'Bishan Beach Crew'), 0,
  'pending organisations are hidden from the public');

select tests.login((select eve from u));
select tests.ok((public.admin_listing_stats())->>'pending_organisations' = '1', 'the dashboard counts it');
select public.admin_set_organisation((select id from g), 'verify');
select tests.throws('select verified_by from organisations', 'who verified is not readable through the API', '42501');
select tests.as_owner();
select tests.ok((select status = 'published' and verified_at is not null and verified_by = (select eve from u)
  from organisations where id = (select id from g)), 'verifying publishes and records who checked');
select tests.login((select eve from u));
select public.admin_add_organisation_member((select id from g), 'adm_amy', 'editor');
select tests.eq((select count(*) from admin_organisation_members((select id from g))), 2, 'admins add members by username');
select tests.throws($$select public.admin_add_organisation_member((select id from g), 'nobody_here')$$,
  'an unknown username is an error', 'P0002');
select public.admin_set_organisation((select id from g), 'unverify');
select tests.ok((select verified_at is null from organisations where id = (select id from g)), 'verification can be withdrawn');

select tests.login((select bob from u));
select tests.ok((select (export_my_data())->'organisations'->0->>'name') = 'Bishan Beach Crew',
  'the data export includes organisations');
select tests.ok(jsonb_array_length((export_my_data())->'listing_reports') = 2, 'and reports sent');

rollback;
