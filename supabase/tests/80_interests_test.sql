begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('aisha') as aisha,
  tests.make_user('ben') as ben,
  tests.make_user('teo') as teo;
grant select on u to authenticated;
insert into friendships values ((select aisha from u), (select ben from u), 'accepted');

-- Interests: mine to set, friends can see them --------------------------------------------
select tests.login((select aisha from u));
update profiles set interests = array['climbing', 'board_games'] where id = auth.uid();
select tests.ok((select interests from profiles where id = auth.uid()) = array['climbing', 'board_games'],
  'I can set my interests');
select tests.throws($$update profiles set interests = array['Bad Key!'] where id = auth.uid()$$,
  'interest keys are validated', '23514');
select tests.throws($$update profiles set interests = array['gym', 'gym'] where id = auth.uid()$$,
  'interest keys cannot repeat', '23514');
select tests.throws($$update profiles set interests = array(select 'k' || translate(n::text, '0123456789', 'abcdefghij') || 'k' from generate_series(1, 51) n) where id = auth.uid()$$,
  'at most 50 interests (v4)', '23514');

select tests.login((select ben from u));
select tests.ok((select interests from profiles where id = (select aisha from u)) = array['climbing', 'board_games'],
  'friends see my interests');
update profiles set interests = array['gym'] where id = (select aisha from u);
select tests.login((select aisha from u));
select tests.ok((select interests from profiles where id = auth.uid()) = array['climbing', 'board_games'],
  'nobody else can change my interests');

-- Birth year: private, set once, only the band is exposed ---------------------------------
select tests.throws('select set_my_birth_year(1800)', 'implausible years are refused', '22023');
select tests.throws(format('select set_my_birth_year(%s)', extract(year from now())::int - 10),
  'under-13 years are refused', '22023');
select tests.ok(set_my_birth_year(extract(year from now())::int - 25) = 'adult',
  'a 24-25 year old is an adult');
select tests.ok(my_age_band() = 'adult', 'my_age_band reports my band');
select tests.throws('select set_my_birth_year(2010)', 'birth year is set once', '23505');
select tests.throws('insert into profile_private values (auth.uid(), 2000)',
  'profile_private cannot be written directly', '42501');
select tests.eq((select count(*) from profile_private), 1, 'I can read my own birth year');

select tests.login((select teo from u));
select tests.ok(set_my_birth_year(extract(year from now())::int - 18) = 'teen',
  'someone who could still be 17 is a teen');
select tests.eq((select count(*) from profile_private), 1, 'others cannot read my birth year');
select tests.throws(format('select age_band_of(%L)', (select aisha from u)),
  'nobody can look up another person''s band directly', '42501');

select tests.login((select ben from u));
select tests.ok(my_age_band() is null, 'no band until a birth year is given');

-- Export ----------------------------------------------------------------------------------
select tests.login((select aisha from u));
select tests.ok((select export_my_data() -> 'interests') = '["climbing", "board_games"]'::jsonb,
  'export includes interests');
select tests.ok((select (export_my_data() ->> 'birth_year')::int) = extract(year from now())::int - 25,
  'export includes birth year');
select tests.ok((select export_my_data() -> 'account' ->> 'username') = 'aisha',
  'export still includes the account');

rollback;
