-- Plan kinds, richer answers, group decisions, archive, blocked people and account reports
-- (migration 20261223000002).
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('pl_amy') as amy,
  tests.make_user('pl_bob') as bob,
  tests.make_user('pl_cat') as cat,
  tests.make_user('pl_dee') as dee;
grant select on u to authenticated, anon;
insert into friendships (requester_id, addressee_id, status) values
  ((select amy from u), (select bob from u), 'accepted'),
  ((select amy from u), (select cat from u), 'accepted');
-- Dee blocked Amy.
insert into friendships (requester_id, addressee_id, status) values
  ((select dee from u), (select amy from u), 'blocked');
insert into places (id, name, slug, category, description, address, area, region, lat, lng, price_band, status)
values ('00000000-0000-4000-8000-0000000d0001', 'Climb Spot', 'pl-climb-spot', 'sport', 'Test.',
        '1 Test Road', 'Queenstown', 'central', 1.29, 103.80, 2, 'active');

select tests.ok(
  (select column_default from information_schema.columns
   where table_name = 'profiles' and column_name = 'hearts_visibility') like '%private%',
  'new accounts keep saved places private until they choose');

-- A spontaneous plan with no deadline ----------------------------------------------------------
select tests.login((select amy from u));
create temp table p1 on commit drop as
  select * from create_timeline_plan('Supper?', null, null, null,
    array[(select bob from u), (select cat from u)],
    '[{"location": {"name": "Somewhere for supper"}}]'::jsonb, 'creator', 'spontaneous');
grant select on p1 to authenticated;
select tests.ok((select kind = 'spontaneous' and vote_deadline is null from plans where id = (select id from p1)),
  'a spontaneous plan keeps its kind and has no automatic deadline');

select tests.login((select bob from u));
select respond_to_plan((select share_code from p1), 'interested');
select tests.ok((select value from plan_responses r join plan_voters v on v.id = r.voter_id
                 where v.user_id = (select bob from u)) = 'interested', 'people can answer Interested');
select respond_to_plan((select share_code from p1), 'maybe');
select tests.ok((select value from plan_responses r join plan_voters v on v.id = r.voter_id
                 where v.user_id = (select bob from u)) = 'maybe', 'and change it to Maybe');
select tests.throws(format('select respond_to_plan(%L, %L)', (select share_code from p1), 'sure'),
  'unknown answers are refused', '22023');

-- A blocked person can't join through the link.
select tests.login((select dee from u));
select tests.throws(format('select respond_to_plan(%L, %L)', (select share_code from p1), 'yes'),
  'someone who blocked the organiser cannot join through the share link', 'P0002');

-- Archive: organiser only ----------------------------------------------------------------------
select tests.login((select bob from u));
select tests.throws(format('select archive_plan(%L, true)', (select id from p1)),
  'only the organiser can archive', '42501');
select tests.login((select amy from u));
select archive_plan((select id from p1), true);
select tests.ok((select archived_at is not null from plans where id = (select id from p1)), 'the organiser can archive');
select archive_plan((select id from p1), false);
select tests.ok((select archived_at is null from plans where id = (select id from p1)), 'and bring it back');
select tests.throws(format('select set_plan_deadline(%L, now() - interval ''1 hour'')', (select id from p1)),
  'a deadline in the past is refused', '22023');
select set_plan_deadline((select id from p1), now() + interval '2 days');
select tests.ok((select vote_deadline > now() from plans where id = (select id from p1)), 'the organiser can extend the deadline');

-- Group decision --------------------------------------------------------------------------------
select tests.throws($$select * from create_timeline_plan('Saturday', null, null, null, '{}',
  '[{"location": {"name": "To be decided"}}]'::jsonb, 'creator', 'decide', '[{"label": "Bowling"}]'::jsonb)$$,
  'a decision needs at least two options', '22023');
create temp table p2 on commit drop as
  select * from create_timeline_plan('Saturday', null, null, null, array[(select bob from u)],
    '[{"location": {"name": "To be decided"}}]'::jsonb, 'creator', 'decide',
    '[{"label": "Climbing", "place_id": "00000000-0000-4000-8000-0000000d0001"}, {"label": "Bowling"}]'::jsonb);
grant select on p2 to authenticated;
select tests.ok((select count(*) from plan_choices where plan_id = (select id from p2)) = 2, 'the options are stored');

select tests.login((select bob from u));
select vote_plan_choice((select id from plan_choices where plan_id = (select id from p2) and position = 1), true);
select tests.ok((select count(*) from plan_choice_votes where plan_id = (select id from p2)) = 1, 'an invited friend can vote');
select tests.throws(format('select pick_plan_choice(%L)', (select id from plan_choices where plan_id = (select id from p2) and position = 1)),
  'only the organiser decides', '42501');

select tests.login((select cat from u));
select tests.ok((select count(*) from plan_choices where plan_id = (select id from p2)) = 0,
  'someone not in the plan cannot see its options');
select tests.throws(format('select vote_plan_choice(%L, true)', '00000000-0000-4000-8000-000000000000'),
  'or vote', 'P0002');

select tests.login((select amy from u));
select pick_plan_choice((select id from plan_choices where plan_id = (select id from p2) and position = 1));
select tests.ok((select status = 'locked' from plans where id = (select id from p2)), 'picking an option confirms the plan');
select tests.ok((select name = 'Climb Spot' and place_id is not null from plan_stops where plan_id = (select id from p2)),
  'and makes it the first stop');
select cancel_plan((select id from p2));
select tests.ok((select status = 'cancelled' from plans where id = (select id from p2)), 'a confirmed plan can be called off');

-- Account reports --------------------------------------------------------------------------------
select tests.login((select bob from u));
select report_user((select cat from u), 'harassment', 'test');
select tests.ok((select count(*) from user_reports) = 0, 'reporters cannot read reports back');
select tests.throws(format('select report_user(%L, %L)', (select bob from u), 'spam'), 'you cannot report yourself', '22023');
select tests.ok((select count(*) from admin_user_reports()) = 0, 'non-admins get no reports');
select tests.throws(format('select admin_resolve_user_report(%L, %L)', '00000000-0000-4000-8000-000000000000', 'dismissed'),
  'non-admins cannot resolve', '42501');

select tests.as_owner();
insert into admins (user_id) values ((select amy from u));
select tests.login((select amy from u));
select tests.ok((select count(*) = 1 and bool_and(reason = 'harassment') from admin_user_reports()), 'admins see open reports');
select admin_resolve_user_report((select id from admin_user_reports() limit 1), 'warned', 'spoke to them');
select tests.ok((select count(*) from admin_user_reports()) = 0, 'a resolved report leaves the queue');
select tests.ok((select count(*) from moderation_actions) = 1, 'and the action is logged');

select tests.as_anon();
select tests.throws(format('select report_user(%L, %L)', (select cat from u), 'spam'), 'signed-out visitors cannot report', '42501');

select tests.as_owner();
select tests.ok(has_function_privilege('authenticated', 'public.vote_plan_choice(uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.vote_plan_choice(uuid, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.report_user(uuid, text, text)', 'execute'),
  'function privileges are as intended');

rollback;
