-- The dev-only sample seed must load cleanly against every constraint, and stay recognisable.
begin;

select tests.as_owner();
\ir ../seed/dev-sample-listings.sql
select tests.eq((select count(*) from opportunities where is_sample), 15, 'all sample listings load');
select tests.ok((select bool_and(title like 'SAMPLE · %') from opportunities where is_sample),
  'every sample is titled SAMPLE');
select tests.ok((select bool_and(organisation_id is null and source_type in ('admin', 'community'))
                 from opportunities where is_sample), 'no sample claims a verified organisation');
\ir ../seed/dev-sample-listings.sql
select tests.eq((select count(*) from opportunities where is_sample), 15, 're-running refreshes instead of duplicating');
select tests.eq((select count(*) from opportunity_organisations l join organisations g on g.id = l.organisation_id
  where g.is_sample), 14, 'and sample organisation links are not duplicated either');

select tests.eq((select count(*) from project_roles r join opportunities o on o.id = r.opportunity_id
  where o.is_sample), 5, 'sample projects come with their roles');
select tests.eq((select count(*) from project_updates u join opportunities o on o.id = u.opportunity_id
  where o.is_sample), 3, 'and their updates, once each after a re-run');
select tests.ok((select bool_and(created_at < now() - interval '1 day') from project_updates),
  'sample updates are backdated');

select tests.as_anon();
select tests.eq((select count(*) from opportunities), 15, 'published and cancelled samples are visible');
select tests.eq((select count(*) from project_roles), 5, 'anyone can read a published project''s roles');

rollback;
