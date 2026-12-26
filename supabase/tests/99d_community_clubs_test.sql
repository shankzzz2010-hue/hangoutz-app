-- Community Club directory from People's Association open data (ADR-040).
begin;

select tests.as_anon();
select tests.ok((select count(*) from organisations where data_source = 'pa_open_data') >= 100,
  'every Community Club from the open dataset is loaded and readable signed out');
select tests.ok(not exists (select 1 from organisations where data_source = 'pa_open_data'
    and (kind <> 'community_club' or status <> 'published' or verified_at is not null
         or is_sample or planning_area is null or lat is null or lng is null or address is null)),
  'each is a published, unverified, real club in a planning area with an address and location');
select tests.ok(not exists (select 1 from organisations where data_source = 'pa_open_data'
    and (description is not null or logo_path is not null)),
  'the load attaches no description or logo');
select tests.ok(not exists (select 1 from organisations where data_source = 'pa_open_data'
    and website_url is not null and website_url !~ '^https://www\.onepa\.gov\.sg/'),
  'website links only ever point to the official onePA page');
select tests.eq((select count(*) from public.organisation_directory() d where d.data_source = 'pa_open_data' and d.lat is not null),
  (select count(*) from organisations where data_source = 'pa_open_data'), 'the directory returns every club with its location');
select tests.eq((select open_count from public.organisation_directory() d where d.slug = 'cc-bukit-batok-cc'), 0,
  'a club with no linked listings shows none: counts come only from real links');

select tests.as_owner();
select tests.throws($$update organisations set is_sample = true, name = 'SAMPLE · x' where slug = 'cc-bukit-batok-cc'$$,
  'an open-data record can never become a sample', '23514');
select tests.throws($$update organisations set lat = null where slug = 'cc-bukit-batok-cc'$$,
  'latitude and longitude come as a pair', '23514');
select tests.throws($$update organisations set postal_code = '12' where slug = 'cc-bukit-batok-cc'$$,
  'postal codes are six digits', '23514');

-- Re-running the load is idempotent and keeps what admins added.
update organisations set description = 'Written by the club.', verified_at = now() where slug = 'cc-bukit-batok-cc';
create temp table before_count on commit drop as select count(*) n from organisations;
\ir ../seed/community-clubs.sql
select tests.eq((select count(*) from organisations), (select n from before_count), 're-running the load adds no rows');
select tests.ok((select description = 'Written by the club.' and verified_at is not null
  from organisations where slug = 'cc-bukit-batok-cc'), 'and never overwrites a description or verification');

select tests.as_anon();
select tests.throws($$select created_by from organisations limit 1$$, 'who added a club stays private', '42501');

rollback;
