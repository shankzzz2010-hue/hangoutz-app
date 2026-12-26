-- Community projects (Phase 6, ADR-036): roles, applications, updates, and who sees what.
begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('pj_amy') as amy,     -- adult, runs a project
  tests.make_user('pj_bob') as bob,     -- adult, applies
  tests.make_user('pj_cat') as cat,     -- adult, applies too
  tests.make_user('pj_tia') as tia,     -- 15, applies
  tests.make_user('pj_ted') as ted,     -- 16, runs a teen project
  tests.make_user('pj_nob') as nob,     -- no birth year recorded
  tests.make_user('pj_org') as org;     -- member of a verified organisation
grant select on u to anon, authenticated;
insert into profile_private values
  ((select amy from u), extract(year from now())::int - 30),
  ((select bob from u), extract(year from now())::int - 24),
  ((select cat from u), extract(year from now())::int - 41),
  ((select tia from u), extract(year from now())::int - 15),
  ((select ted from u), extract(year from now())::int - 16),
  ((select org from u), extract(year from now())::int - 35);

-- Creating a project: one call, pending, with its roles ------------------------------------------
select tests.login((select amy from u));
create temp table p on commit drop as select public.submit_project(jsonb_build_object(
  'slug', 'amy-garden', 'title', 'Rooftop garden', 'category', 'environment',
  'description', 'We are turning an empty rooftop into a shared vegetable garden.',
  'organiserName', 'Amy', 'isOnline', false, 'area', 'Bishan', 'locationName', 'Block 123 rooftop',
  'commitmentType', 'recurring', 'commitmentDescription', 'Saturday mornings',
  'skills', jsonb_build_array('Gardening'),
  'mission', 'Grow food together and meet the neighbours.', 'stage', 'starting',
  'howToApply', 'Tell us when you are free.',
  'nextSteps', 'Join our Saturday group chat: https://example.org/garden-chat',
  'roles', jsonb_build_array(
     jsonb_build_object('title', 'Planter', 'skills', jsonb_build_array('Gardening'), 'slots', 1),
     jsonb_build_object('title', 'Carpenter', 'commitment', 'Two weekends', 'slots', 2)))) as id;
grant select on p to anon, authenticated;
select tests.ok((select status from opportunities where id = (select id from p)) = 'pending', 'a new project waits for review');
select tests.ok((select type from opportunities where id = (select id from p)) = 'project', 'as a project');
select tests.eq((select count(*) from project_roles where opportunity_id = (select id from p)), 2, 'with its roles');
select tests.eq((select count(*) from my_projects()), 1, 'and shows in my projects');
select tests.throws(
  $$select public.submit_project('{"slug":"x-no-roles","title":"No roles","category":"other","description":"Nothing to apply for here.","organiserName":"Amy","roles":[]}'::jsonb)$$,
  'a project needs at least one role', '23514');
select tests.ok(public.project_next_steps((select id from p)) like 'Join our%', 'the creator can read the next steps');
-- Nobody else sees a pending project or can apply to it.
select tests.login((select bob from u));
select tests.eq((select count(*) from project_roles where opportunity_id = (select id from p)), 0, 'pending roles are hidden');
select tests.ok(public.project_apply_block((select id from p)) = 'not_open', 'pending projects take no applications');

select tests.as_owner();
update opportunities set status = 'published' where id = (select id from p);

-- Columns kept private -------------------------------------------------------------------------
select tests.as_anon();
select tests.eq((select count(*) from project_roles where opportunity_id = (select id from p)), 2, 'published roles are public');
select tests.eq((select count(*) from project_details where opportunity_id = (select id from p)), 1, 'details too');
select tests.throws('select next_steps from project_details', 'next steps are never public', '42501');
select tests.throws('select author_id from project_updates', 'who wrote an update is private', '42501');
select tests.throws('select * from project_applications', 'applications are not readable directly', '42501');
select tests.throws(format('select public.apply_to_project(%L, null, %L)', (select id from p), 'Hello there, I would like to help'),
  'signed-out visitors cannot apply', '42501');

-- Applying --------------------------------------------------------------------------------------
select tests.login((select bob from u));
select tests.ok(public.project_apply_block((select id from p)) is null, 'an adult may apply to an adult''s project');
select tests.ok(public.project_next_steps((select id from p)) is null, 'next steps stay hidden before acceptance');
create temp table a on commit drop as select public.apply_to_project((select id from p),
  (select id from project_roles where title = 'Planter'), 'I grow chillies on my balcony and love it.') as id;
grant select on a to anon, authenticated;
select tests.eq((select count(*) from my_project_applications()), 1, 'the applicant sees their application');
select tests.ok((select state from opportunity_participation where user_id = (select bob from u)
                 and opportunity_id = (select id from p)) = 'applied', 'and their tracker says applied');
select tests.throws(format('select public.apply_to_project(%L, null, %L)', (select id from p), 'Applying a second time now'),
  'one live application per project', '23505');
select tests.eq((select count(*) from project_applicants((select id from p))), 0, 'they see no applicant list');
select tests.throws(format('update project_applications set status = %L', 'accepted'),
  'applicants cannot set their own status', '42501');
select tests.throws(format('select public.decide_application(%L, %L)', (select id from a), 'accepted'),
  'nor accept themselves', 'P0002');
select tests.throws(format('select public.apply_to_project(%L, null, %L)', (select id from p), 'short'),
  'messages are at least 10 characters', null);

select tests.login((select cat from u));
select tests.throws(format('select public.apply_to_project(%L, gen_random_uuid(), %L)', (select id from p), 'Wrong role id here though'),
  'a role must belong to the project', '42501');
select public.apply_to_project((select id from p), (select id from project_roles where title = 'Planter'),
  'I have run a community garden before.');
select tests.eq((select count(*) from my_project_applications()), 1, 'each applicant sees only their own');

-- Teens and adults are kept apart -----------------------------------------------------------------
select tests.login((select tia from u));
select tests.ok(public.project_apply_block((select id from p)) = 'age_band', 'a teen cannot apply to an adult''s project');
select tests.throws(format('select public.apply_to_project(%L, null, %L)', (select id from p), 'I am 15 and would like to join'),
  'and the database refuses it', '42501');
select tests.login((select nob from u));
select tests.ok(public.project_apply_block((select id from p)) = 'age_band', 'unknown age counts as under 18');

select tests.login((select ted from u));
create temp table tp on commit drop as select public.submit_project(jsonb_build_object(
  'slug', 'ted-zine', 'title', 'School zine', 'category', 'arts_culture',
  'description', 'A zine about our neighbourhood, by students.', 'organiserName', 'Ted', 'isOnline', true,
  'roles', jsonb_build_array(jsonb_build_object('title', 'Writer', 'slots', 3)))) as id;
grant select on tp to anon, authenticated;
select tests.as_owner();
update opportunities set status = 'published' where id = (select id from tp);
select tests.login((select tia from u));
select tests.ok(public.project_apply_block((select id from tp)) is null, 'a teen may apply to a teen''s project');
select public.apply_to_project((select id from tp), null, 'I like drawing comics, can I help?');
select tests.login((select bob from u));
select tests.ok(public.project_apply_block((select id from tp)) = 'age_band', 'an adult cannot apply to a teen''s project');

-- A verified organisation's project is open to both, with the under-18 flag shown to the team.
select tests.as_owner();
insert into organisations (slug, name, kind, status, verified_at) values ('green-sg', 'Green SG', 'nonprofit', 'published', now());
insert into organisation_members values ((select id from organisations where slug = 'green-sg'), (select org from u), 'owner');
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status,
                           organisation_id, created_by)
values ('green-clean', 'River clean-up crew', 'project', 'environment', 'Monthly clean-ups along the river.',
        'Green SG', 'organiser', 'published', (select id from organisations where slug = 'green-sg'), (select org from u));
insert into project_details (opportunity_id) select id from opportunities where slug = 'green-clean';
select tests.login((select tia from u));
select tests.ok(public.project_apply_block((select id from opportunities where slug = 'green-clean')) is null,
  'a teen may apply to a verified organisation''s project');
select public.apply_to_project((select id from opportunities where slug = 'green-clean'), null, 'I would love to help clean the river.');
select tests.login((select org from u));
select tests.ok((select bool_and(is_under_18) from project_applicants((select id from opportunities where slug = 'green-clean'))),
  'the organisation sees that the applicant is under 18');

-- Age limits and blocking.
select tests.as_owner();
update opportunities set minimum_age = 18 where slug = 'green-clean';
select tests.login((select tia from u));
select tests.ok(public.project_apply_block((select id from opportunities where slug = 'green-clean')) = 'already_applied',
  'an existing application is reported first');
select tests.as_owner();
insert into friendships values ((select amy from u), (select bob from u), 'blocked');
select tests.login((select bob from u));
-- bob already applied; check a fresh project instead.
select tests.as_owner();
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, created_by)
values ('amy-two', 'Second project', 'project', 'other', 'Another thing Amy is running.', 'Amy', 'community', 'published', (select amy from u));
insert into project_details (opportunity_id) select id from opportunities where slug = 'amy-two';
select tests.login((select bob from u));
select tests.ok(public.project_apply_block((select id from opportunities where slug = 'amy-two')) = 'not_open',
  'blocking stops applications');
select tests.as_owner();
delete from friendships where requester_id = (select amy from u) and addressee_id = (select bob from u);

-- The team decides ------------------------------------------------------------------------------
select tests.login((select amy from u));
select tests.eq((select count(*) from project_applicants((select id from p))), 2, 'the creator sees both applicants');
select tests.ok((select bool_and(not is_under_18) from project_applicants((select id from p))), 'both adults');
select tests.eq((select pending_applications from my_projects() where id = (select id from p)), 2, 'my projects counts what is waiting');
select public.decide_application((select id from a), 'accepted');
select tests.ok((select not is_open from project_roles where title = 'Planter' and opportunity_id = (select id from p)),
  'a role closes when its last place is filled');
select tests.throws(format('select public.decide_application(%L, %L)',
  (select id from project_applicants((select id from p)) where status = 'submitted'), 'accepted'),
  'a full role cannot take more', '54000');
select public.decide_application((select id from project_applicants((select id from p)) where status = 'submitted'), 'declined');
select tests.throws(format('select public.decide_application(%L, %L)', (select id from a), 'maybe'),
  'only accept or decline', '22023');

select tests.login((select bob from u));
select tests.ok((select status from my_project_applications()) = 'accepted', 'the applicant sees they were accepted');
select tests.ok((select next_steps from my_project_applications()) like 'Join our%', 'and now sees the next steps');
select tests.ok(public.project_next_steps((select id from p)) like 'Join our%', 'through either function');
select tests.login((select cat from u));
select tests.ok((select status from my_project_applications()) = 'declined', 'a declined applicant sees that');
select tests.ok((select next_steps from my_project_applications()) is null, 'but never the next steps');

-- Other people cannot manage the project.
update project_roles set is_open = true where opportunity_id = (select id from p);
select tests.ok((select not is_open from project_roles where title = 'Planter' and opportunity_id = (select id from p)),
  'only the team edits roles');
select tests.throws(format('insert into project_updates (opportunity_id, body) values (%L, %L)', (select id from p), 'Hijack'),
  'only the team posts updates', '42501');

-- Withdrawing.
select tests.login((select bob from u));
select public.withdraw_application((select id from a));
select tests.ok((select status from my_project_applications()) = 'withdrawn', 'applicants can withdraw');
select tests.ok(public.project_next_steps((select id from p)) is null, 'which hides the next steps again');
select tests.login((select amy from u));
select tests.eq((select count(*) from project_applicants((select id from p))), 1, 'withdrawn applications leave the team''s list');
select tests.throws(format('select public.decide_application(%L, %L)', (select id from a), 'accepted'),
  'and cannot be accepted', '22023');

-- Updates ---------------------------------------------------------------------------------------
insert into project_updates (opportunity_id, body) values ((select id from p), 'The first seedlings are in.');
select tests.as_anon();
select tests.eq((select count(*) from project_updates where opportunity_id = (select id from p)), 1, 'updates are public');
select tests.login((select amy from u));
insert into project_updates (opportunity_id, body)
  select (select id from p), 'Update ' || i from generate_series(1, 9) i;
select tests.throws(format('insert into project_updates (opportunity_id, body) values (%L, %L)', (select id from p), 'Eleventh'),
  'at most 10 updates a day', '54000');

-- Closing applications.
update project_details set accepting = false where opportunity_id = (select id from p);
select tests.login((select cat from u));
select tests.ok(public.project_apply_block((select id from p)) = 'not_open', 'a project can stop taking applications');

-- Rate limit: 10 waiting applications.
select tests.as_owner();
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, created_by)
select 'many-' || i, 'Project ' || i, 'project', 'other', 'One of many open projects.', 'Amy', 'community', 'published', (select amy from u)
from generate_series(1, 11) i;
insert into project_details (opportunity_id) select id from opportunities where slug like 'many-%';
select tests.login((select cat from u));
select public.apply_to_project(id, null, 'Count me in for this one.') from opportunities where slug like 'many-%' and slug <> 'many-11'
  order by slug limit 10;
select tests.throws(format('select public.apply_to_project(%L, null, %L)', (select id from opportunities where slug = 'many-11'), 'One more please'),
  'at most 10 waiting applications', '54000');

-- Export and deletion ---------------------------------------------------------------------------
select tests.login((select cat from u));
select tests.ok(jsonb_array_length(public.export_my_data()->'project_applications') = 11, 'applications are in the data export');
select tests.as_owner();
delete from auth.users where id = (select cat from u);
select tests.eq((select count(*) from project_applications where applicant_id = (select cat from u)), 0,
  'deleting an account deletes its applications');

rollback;
