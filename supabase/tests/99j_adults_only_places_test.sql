-- Adults-only places: seen only by signed-in users who are definitely 18+, and by admins.
begin;
select tests.as_owner();
insert into places (id, name, slug, category, description, address, area, region, lat, lng,
  price_band, adults_only, status) values
  ('00000000-0000-4000-8000-0000000a0001', 'Test Bar', 'test-bar-99j', 'other', 'Bar. Adults only.',
   '1 Test Street', 'Downtown Core', 'central', 1.28, 103.85, 3, true, 'active'),
  ('00000000-0000-4000-8000-0000000a0002', 'Test Park', 'test-park-99j', 'outdoor', 'Park.',
   '2 Test Street', 'Downtown Core', 'central', 1.28, 103.85, 0, false, 'active');
create temp table u on commit drop as
  select tests.make_user('adultj') as adult, tests.make_user('teenj') as teen,
         tests.make_user('unsetj') as unset;
grant select on u to anon, authenticated;
insert into profile_private (user_id, birth_year) values
  ((select adult from u), extract(year from now())::int - 25),
  ((select teen from u), extract(year from now())::int - 15);

select tests.as_anon();
select tests.ok(not exists (select 1 from places where slug = 'test-bar-99j'), 'anon cannot see the bar');
select tests.ok(exists (select 1 from places where slug = 'test-park-99j'), 'anon still sees normal places');

select tests.login((select teen from u));
select tests.ok(not exists (select 1 from places where slug = 'test-bar-99j'), 'a teen cannot see the bar');

select tests.login((select unset from u));
select tests.ok(not exists (select 1 from places where slug = 'test-bar-99j'),
  'no birth year: cannot see the bar');

select tests.login((select adult from u));
select tests.ok(exists (select 1 from places where slug = 'test-bar-99j'), 'an adult sees the bar');
select tests.ok(not exists (select 1 from places where slug = 'test-bar-99j' and status <> 'active'),
  'still only active places');
rollback;
