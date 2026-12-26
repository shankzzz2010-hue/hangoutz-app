-- v4 release 4: checked facts, ratings and comments, Popular, and private drafts.
\set ON_ERROR_STOP on
begin;
select tests.as_owner();
select tests.activate_samples(8);
create temp table u on commit drop as select n, tests.make_user('ex_' || n) as id from generate_series(1, 9) n;
create temp table pl on commit drop as
  select row_number() over (order by id) n, id from places where status = 'active' order by id limit 8;
-- SAMPLE places never count as popular.
update places set name = 'Real ' || pl.n from pl where places.id = pl.id;
grant select on u, pl to authenticated, anon, service_role;
-- 1 and 2 are friends. 3 blocked 1. Everyone else is a stranger.
insert into friendships (requester_id, addressee_id, status)
  select a.id, b.id, case when b.n = 2 then 'accepted' else 'blocked' end from u a, u b
  where (a.n, b.n) in ((1, 2), (3, 1));

-- Facts need a source
insert into discovery_facts (place_id, common) select id, false from pl where n = 1;
select tests.throws($$insert into discovery_facts (place_id, why) select id, 'Nobody knows about it' from pl where n = 2$$, 'a claim needs its source', '23514');
select tests.throws($$insert into discovery_facts (place_id, hidden_gem, source_url) select id, true, 'https://a.example' from pl where n = 2$$, 'a hidden gem needs its reason', '23514');
select tests.as_anon();
select tests.eq((select count(*) from discovery_facts), 1, 'visitors read the facts');
select tests.login((select id from u where n = 1));
select tests.throws($$insert into discovery_facts (place_id, common) select id, true from pl where n = 3$$, 'only admins write them', '42501');

-- A value of every checked shape is really accepted (a pattern Postgres cannot read fails only then).
select tests.as_owner();
insert into discovery_facts (place_id, why, source_url, hidden_gem) select id, 'Nobody knows about it', 'https://example.com/why', true from pl where n = 2;
insert into place_ratings (user_id, google_place_id, rating) select id, 'ChIJabcdefghij_-0123', 4 from u where n = 9;
insert into visit_answers (user_id, google_place_id, question, answer, weekend) select id, 'ChIJabcdefghij_-0123', 'crowded', true, true from u where n = 9;
select tests.throws($$insert into place_ratings (user_id, google_place_id, rating) select id, 'not an id', 4 from u where n = 8$$, 'a place id looks like one', '23514');
select tests.eq((select count(*) from place_ratings where google_place_id is not null), 1, 'one for a place only Google lists');
delete from discovery_facts where why is not null;
delete from place_ratings;
delete from visit_answers;
select tests.login((select id from u where n = 1));

-- Rating
select tests.throws($$select rate_place(5, 'Lovely', 'friends', (select id from pl where n = 1))$$, 'you must have been', '42501');
insert into visits (user_id, place_id) select auth.uid(), id from pl;
select tests.ok(rate_place(5, '  Go   early, the light is best ', null, (select id from pl where n = 1)) is not null, 'now they can');
select tests.ok((select comment = 'Go early, the light is best' and audience = 'friends' from place_ratings), 'friends only unless they say otherwise');
select rate_place(4, 'Go early', 'friends', (select id from pl where n = 1));
select tests.eq((select count(*) from place_ratings), 1, 'one each, and it can be changed');
select tests.throws($$select rate_place(6, null, 'friends', (select id from pl where n = 1))$$, 'one to five', '23514');
select tests.throws($$select rate_place(4, repeat('a ', 151), 'friends', (select id from pl where n = 1))$$, '300 characters', '23514');
select tests.throws($$select rate_place(4, 'text me at 9123 4567', 'friends', (select id from pl where n = 1))$$, 'no phone numbers', '22023');
select tests.throws($$select rate_place(4, 'add me @someone_nice', 'friends', (select id from pl where n = 1))$$, 'no usernames', '22023');
select tests.throws($$select rate_place(4, 'see www.example.com', 'friends', (select id from pl where n = 1))$$, 'no links', '22023');
select tests.throws($$select rate_place(4, 'fuck this', 'friends', (select id from pl where n = 1))$$, 'the profanity filter reads it');
select tests.throws($$update place_ratings set audience = 'everyone'$$, 'no writing round the function', '42501');
select tests.throws($$select rate_place(4, null, 'friends', null, 'ChIJabcdefghijklmnop')$$, 'nor for a Google place without a plan there', '42501');

-- Who reads it
select tests.login((select id from u where n = 2));
select tests.eq((select count(*) from place_ratings), 0, 'a friend cannot read the table');
select tests.ok((select friend_id = (select id from u where n = 1) and comment = 'Go early' and audience is null
  from place_reviews((select id from pl where n = 1))), 'a friend sees who wrote it');
select tests.eq((select count(*) from friend_ratings()), 1, 'and it counts as something a friend likes');
select tests.login((select id from u where n = 4));
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1))), 0, 'a stranger sees nothing');
select tests.login((select id from u where n = 1));
select rate_place(4, 'Go early', 'everyone', (select id from pl where n = 1));
select tests.login((select id from u where n = 4));
select tests.ok((select comment = 'Go early' and friend_id is null and not mine and extract(day from month) = 1
  from place_reviews((select id from pl where n = 1))), 'for everyone, a stranger reads the words and not who');
select tests.ok((select to_jsonb(r)::text not like '%' || (select id from u where n = 1) || '%'
  from place_reviews((select id from pl where n = 1)) r), 'there is no trace of the author');
select tests.eq((select count(*) from friend_ratings()), 0, 'a stranger is not a friend');
select tests.login((select id from u where n = 3));
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1))), 0, 'blocked people see nothing');
select tests.as_anon();
select tests.throws($$select * from place_reviews((select id from pl where n = 1))$$, 'comments are for people with an account', '42501');

-- Averages need five people
select tests.as_owner();
insert into place_ratings (user_id, place_id, rating) select id, (select id from pl where n = 1), 5 from u where n between 4 and 6;
select tests.as_anon();
select tests.eq((select count(*) from place_signals()), 0, 'four ratings give no average');
select tests.as_owner();
insert into place_ratings (user_id, place_id, rating) select id, (select id from pl where n = 1), 5 from u where n in (7, 8);
select tests.as_anon();
select tests.ok((select average = 4.8 and people = 5 from place_signals()), 'six do, rounded down to five people');

-- Popular needs three
select tests.as_owner();
insert into hearts (user_id, place_id) select u.id, pl.id from u, pl where pl.n = 1 and u.n in (1, 2) or pl.n = 2 and u.n in (1, 2, 4, 5, 6);
select tests.as_anon();
select tests.eq((select count(*) from trending_ids()), 1, 'two hearts are not popular, five are');
select tests.eq((select max(hearts) from place_signals()), 5, 'a visitor counts everyone');
select tests.login((select id from u where n = 1));
select tests.eq((select max(hearts) from place_signals()), 3, 'you and your friends never count for you');

-- Reports, hiding, and an admin
select tests.login((select id from u where n = 4));
create temp table c on commit drop as select id from place_reviews((select id from pl where n = 1)) where not mine;
grant select on c to authenticated;
select tests.throws($$select report_rating((select id from c), 'boring')$$, 'a listed reason', '23514');
select report_rating((select id from c), 'spam');
select report_rating((select id from c), 'spam');
select tests.login((select id from u where n = 5));
select report_rating((select id from c), 'untrue');
select tests.login((select id from u where n = 6));
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1)) where not mine), 1, 'two people are not enough');
select report_rating((select id from c), 'spam');
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1)) where not mine), 0, 'three hide it');
select tests.throws('select * from rating_reports', 'nobody reads who reported', '42501');
select tests.throws('select * from admin_rating_reports()', 'only an admin reviews', '42501');
select tests.throws($$select moderate_rating((select id from c), true)$$, 'or decides', '42501');
select tests.login((select id from u where n = 1));
select tests.ok((select hidden from place_reviews((select id from pl where n = 1)) where mine), 'the author is told');
select rate_place(4, 'Go early', 'everyone', (select id from pl where n = 1));
select tests.ok((select hidden_at is not null from place_ratings where place_id = (select id from pl where n = 1)), 'saving again does not bring it back');
select tests.as_owner();
insert into admins (user_id) select id from u where n = 9;
select tests.login((select id from u where n = 9));
select tests.ok((select reports = 3 and hidden from admin_rating_reports()), 'an admin sees one card for the three');
select moderate_rating((select id from c), true);
select tests.eq((select count(*) from admin_rating_reports()), 0, 'and it leaves the queue');
select tests.login((select id from u where n = 7));
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1)) where not mine), 1, 'kept, so it shows again');
select mute_rating_author((select id from c));
select tests.eq((select count(*) from place_reviews((select id from pl where n = 1)) where not mine), 0, 'you can hide an author without learning who');
select tests.throws('select * from rating_mutes', 'and nothing lists them', '42501');
select tests.eq((select clear_rating_mutes()), 1, 'or bring everyone back');

-- Drafts
select tests.login((select id from u where n = 1));
with made as (insert into plan_drafts default values returning id)
  select tests.ok((select id from made) is not null, 'a draft');
insert into plan_draft_items (draft_id, place_id) select (select id from plan_drafts), id from pl where n <= 6;
select tests.throws($$insert into plan_draft_items (draft_id, place_id) select (select id from plan_drafts), id from pl where n = 7$$, 'holds six', '54000');
select tests.login((select id from u where n = 2));
select tests.eq((select count(*) from plan_drafts) + (select count(*) from plan_draft_items), 0, 'nobody else sees it, not even a friend');
select tests.as_owner();
create temp table d on commit drop as select id from plan_drafts;
grant select on d to authenticated;
select tests.login((select id from u where n = 2));
select tests.throws($$insert into plan_draft_items (draft_id, place_id) select (select id from d), id from pl where n = 8$$, 'or adds to it', '42501');
select tests.login((select id from u where n = 1));
select tests.ok((select jsonb_array_length(export_my_data() -> 'ratings') = 1
  and jsonb_array_length(export_my_data() -> 'plan_drafts' -> 0 -> 'places') = 6
  and export_my_data() ? 'not_for_me' and export_my_data() ? 'hearts'), 'all of it is in your data');
delete from place_ratings;
select tests.eq((select count(*) from place_ratings), 0, 'a rating can be deleted');

-- Functions the API may not call
select tests.as_owner();
select tests.ok(not has_function_privilege('authenticated', 'public.rating_shown(public.place_ratings, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.rate_place(int, text, text, uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.rate_place(int, text, text, uuid, text)', 'execute'), 'grants are as meant');
rollback;
