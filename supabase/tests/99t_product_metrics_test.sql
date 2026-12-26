-- Product metrics without trackers (migration 20261223000005, ADR-053).
begin;

select tests.as_owner();
select tests.activate_samples(2);
create temp table u on commit drop as select
  tests.make_user('pm_aisha') as aisha,
  tests.make_user('pm_ben') as ben,
  tests.make_user('pm_eve') as eve;
grant select on u to authenticated, anon;
insert into admins values ((select eve from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
                           status, external_registration_url)
values ('pm-walk', 'Heritage walk', 'event', 'environment', 'A walk through the old town.',
        'Walkers', 'admin', 'published', 'https://example.org/walk'),
       ('pm-hidden', 'Not yet out', 'event', 'environment', 'Waiting for review.',
        'Walkers', 'admin', 'pending', null);
create temp table l on commit drop as select
  (select id from opportunities where slug = 'pm-walk') as walk,
  (select id from opportunities where slug = 'pm-hidden') as hidden;
grant select on l to authenticated, anon;

-- Active days --------------------------------------------------------------------------
select tests.login((select aisha from u));
select note_active();
select note_active();
select tests.throws('select * from activity_days', 'people cannot read active days', '42501');
select tests.throws($$insert into activity_days values (auth.uid(), current_date - 3)$$,
  'people cannot write active days directly', '42501');
select tests.ok((export_my_data() -> 'days_you_opened_the_app') = jsonb_build_array(
  (now() at time zone 'Asia/Singapore')::date), 'your data export lists the days you opened the app');

select tests.as_anon();
select tests.throws('select note_active()', 'signed-out visitors are not counted as active', '42501');

select tests.as_owner();
select tests.eq((select count(*) from activity_days), 1::bigint,
  'one row per person per day, however often they open the app');

-- Listing counts -----------------------------------------------------------------------
select tests.as_anon();
select count_listing((select walk from l), 'view');
select count_listing((select walk from l), 'link');
select tests.login((select ben from u));
select count_listing((select walk from l), 'view');
select count_listing((select hidden from l), 'view');
select tests.throws($$select count_listing((select walk from l), 'nope')$$,
  'only views and link taps are counted', '22023');
select tests.throws('select * from listing_daily_counts', 'people cannot read listing counts', '42501');

select tests.as_owner();
select tests.eq((select views from listing_daily_counts where opportunity_id = (select walk from l)), 2,
  'views count signed in and signed out');
select tests.eq((select link_clicks from listing_daily_counts where opportunity_id = (select walk from l)), 1,
  'registration link taps are counted separately');
select tests.eq((select count(*) from listing_daily_counts where opportunity_id = (select hidden from l)), 0::bigint,
  'a listing the caller cannot see is not counted');
select tests.ok(not exists (select 1 from information_schema.columns
                            where table_name = 'listing_daily_counts' and column_name like '%user%'),
  'listing counts hold no person');

-- Repeat planning ----------------------------------------------------------------------
-- Ben planned three weeks ago and again this week; Aisha only this week.
insert into plans (creator_id, title, share_code, created_at)
values ((select ben from u), 'Old plan', 'PMold001', now() - interval '21 days'),
       ((select ben from u), 'New plan', 'PMnew001', now()),
       ((select aisha from u), 'First plan', 'PMfst001', now());
insert into activity_days values ((select ben from u), (now() at time zone 'Asia/Singapore')::date - 21);
insert into activity_days values ((select ben from u), (now() at time zone 'Asia/Singapore')::date);

select tests.login((select aisha from u));
select tests.throws('select admin_product_metrics()', 'non-admins cannot read metrics', '42501');
select tests.as_anon();
select tests.throws('select admin_product_metrics()', 'signed-out visitors cannot read metrics', '42501');

select tests.login((select eve from u));
create temp table m on commit drop as select admin_product_metrics(4) -> 'weeks' -> 0 as w;
select tests.eq((select jsonb_array_length(admin_product_metrics(4) -> 'weeks')), 4,
  'one row per week asked for');
select tests.eq((select (w ->> 'planners')::int from m), 2, 'two people planned this week');
select tests.eq((select (w ->> 'repeat_planners')::int from m), 1,
  'one of them had planned in an earlier week');
select tests.eq((select (w ->> 'active_people')::int from m), 2, 'two people were active this week');
select tests.eq((select (w ->> 'returning_people')::int from m), 1,
  'one of them had been active in an earlier week');
select tests.eq((select (w ->> 'listing_views')::int from m), 2, 'weekly listing views');
select tests.eq((select (w ->> 'registration_link_taps')::int from m), 1, 'weekly registration link taps');
select tests.eq((select (w ->> 'new_accounts')::int from m), 3, 'weekly new accounts');

-- Grants -------------------------------------------------------------------------------
select tests.ok(not has_function_privilege('anon', 'public.note_active()', 'execute'),
  'signed-out visitors cannot call note_active');
select tests.ok(has_function_privilege('anon', 'public.count_listing(uuid, text)', 'execute'),
  'signed-out visitors can count a listing view');
select tests.ok(not has_function_privilege('authenticated', 'public.purge_activity_days()', 'execute'),
  'only the server purges old active days');
select tests.ok(not has_function_privilege('authenticated', 'public.export_my_data_v8()', 'execute'),
  'the previous export is not callable directly');

rollback;
