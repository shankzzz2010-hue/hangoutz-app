begin;

select tests.as_owner();
select tests.activate_samples(4);
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('eve') as eve;
grant select on u to authenticated;
insert into admins values ((select eve from u));

select tests.login((select aisha from u));
select create_plan('Stats plan', null, null, null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('place_id', tests.place(1)),
                    jsonb_build_object('place_id', tests.place(2))));
select tests.eq((select count(*) from events), 0, 'users cannot read analytics events');
select tests.throws('select admin_stats()', 'non-admins cannot read stats', '42501');
select tests.throws('select * from analytics.weekly_plans', 'the analytics schema is not exposed', '42501');

select tests.as_owner();
select tests.eq((select count(*) from events where name = 'signup'), 2,
  'sign-ups are logged by trigger');
select tests.eq((select count(*) from events where name = 'plan_created'), 1,
  'plan creation is logged by trigger');

select tests.login((select eve from u));
select tests.eq((admin_stats() -> 'weekly_plans' -> 0 ->> 'plans_created')::int, 1,
  'admins read weekly plans created');
select tests.eq((admin_stats() -> 'totals' ->> 'active_places')::int, 4,
  'admin totals count active places');
select tests.eq((admin_stats() -> 'totals' ->> 'stale_places')::int, 4,
  'never-verified active places count as needing verification');

rollback;
