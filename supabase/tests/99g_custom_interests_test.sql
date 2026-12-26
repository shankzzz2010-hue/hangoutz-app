-- Interests of your own ("Other"): up to 5, 2 to 30 characters, no duplicates, no profanity.
begin;
select tests.as_owner();

select tests.ok(public.custom_interests_ok(array['Origami', 'Birdwatching']), 'two normal ones pass');
select tests.ok(public.custom_interests_ok('{}'), 'none passes');
select tests.ok(not public.custom_interests_ok(array(select 'own ' || n from generate_series(1, 21) n)), 'twenty-one fail (v4: 20 typed, 50 in all)');
select tests.ok(not public.custom_interests_ok(array['x']), 'one letter fails');
select tests.ok(not public.custom_interests_ok(array[repeat('a', 31)]), '31 letters fail');
select tests.ok(not public.custom_interests_ok(array['Origami', 'origami']), 'duplicates fail');
select tests.ok(not public.custom_interests_ok(array[' Origami']), 'untrimmed fails');

create temp table u on commit drop as select tests.make_user('ravi') as ravi;
grant select on u to authenticated;
select tests.login((select ravi from u));
update profiles set custom_interests = array['Origami', 'Birdwatching'] where id = auth.uid();
select tests.ok((select custom_interests = array['Origami', 'Birdwatching'] from profiles
  where id = auth.uid()), 'you can set your own interests');
select tests.throws(
  'update profiles set custom_interests = array[''Shitposting''] where id = auth.uid()',
  'a vulgar custom interest is refused', '22023');
select tests.throws(
  'update profiles set custom_interests = array[''a'',''bb'',''cc'',''dd'',''ee'',''ff''] where id = auth.uid()',
  'more than five is refused', '23514');

rollback;
