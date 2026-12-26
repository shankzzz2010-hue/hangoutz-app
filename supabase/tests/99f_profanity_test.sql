-- No profanity anywhere (founder rule, 2026-12-08): the database mirrors the app's filter.
begin;
select tests.as_owner();

select tests.ok(public.contains_profanity(x), 'blocks: ' || x) from unnest(array[
  'fuck this', 'FUCK', 'fuuuuck', 'f u c k', 'f*ck off', 'sh1t', 'what the $hit',
  'bullshit event', 'knn', 'cb lah', 'CHIBAI', 'pukimak', 'lanjiao', 'kanina',
  'you are a b!tch', 'motherfucker', 'chee bye']) x;
select tests.ok(not public.contains_profanity(x), 'allows: ' || x) from unnest(array[
  'class', 'assess the situation', 'passion', 'cocktail workshop', 'Charles Dickens reading',
  'shiitake mushrooms', 'Titanic exhibition', 'Sussex University talk', 'therapist', 'Hancock',
  'babi pongteh cooking class', 'magna cum laude', 'Bishan CC', 'Sex education talk', '',
  '30 Yishun Street 81, Singapore 768455', 'Call 91234567 or 6345 5455']) x;
select tests.ok(not exists (select 1 from organisations where public.contains_profanity(name)),
  'no existing organisation name is caught (all 113 Community Clubs pass)');

-- The check runs as the caller, so the API roles must be able to run both functions (a missing
-- grant broke every signed-in write in production; local roles did not show it).
select tests.ok(has_function_privilege(r, 'public.' || f, 'execute'), r || ' can run ' || f)
from unnest(array['authenticated', 'anon']) r,
     unnest(array['contains_profanity(text)', 'profanity_words(text)']) f;

create temp table u on commit drop as select tests.make_user('aisha') as aisha;
grant select on u to authenticated;
select tests.login((select aisha from u));
select tests.throws(
  'update profiles set display_name = ''Big Shit'' where id = auth.uid()',
  'a vulgar display name is refused', '22023');
select tests.throws(
  'update profiles set interests = array[''board_games'', ''wtf''] where id = auth.uid()',
  'a vulgar custom interest is refused', '22023');
select tests.throws(
  format('insert into groups (owner_id, name) values (%L, %L)', (select aisha from u), 'KNN gang'),
  'a vulgar group name is refused', '22023');
with made as (
  insert into groups (owner_id, name) values ((select aisha from u), 'Supper crew') returning id)
select tests.eq((select count(*) from made), 1::bigint, 'a clean group name is fine');

-- Reports may quote what they report.
select tests.ok(not exists (
    select 1 from pg_trigger where tgname in ('reports_no_profanity', 'listing_reports_no_profanity',
      'message_reports_no_profanity')),
  'report tables are not filtered, so people can quote what they report');

-- Real place names (ALLOWED_NAMES in profanity.ts) pass; anything beside them is still checked.
select tests.ok(not public.contains_profanity('Fuk Tak Chi Museum'), 'allows: Fuk Tak Chi Museum');
select tests.ok(public.contains_profanity('Fuk Tak Chi Museum shit'), 'still blocks a word beside it');
select tests.ok(public.contains_profanity('fuk tak'), 'still blocks part of the name');

rollback;
