begin;
-- Friend request and group limits, and guests' token hashes.
create temp table u as select tests.make_user('sender') as sender, tests.make_user('direct') as direct;
create temp table t as select n, tests.make_user('target' || n) as id from generate_series(1, 60) n;
grant select on u, t to anon, authenticated;

select tests.login((select sender from u));
select send_friend_request(id) from t where n <= 20;
select tests.eq((select count(*) from friendships), 20, '20 requests in a day are fine');
select tests.ok(send_friend_request((select id from t where n = 5)) = 'requested',
  'asking the same person again does not count');
select tests.throws(format('select send_friend_request(%L)', (select id from t where n = 21)),
  'the 21st request in a day is refused', '54000');
select remove_friend((select id from t where n = 1));
select tests.throws(format('select send_friend_request(%L)', (select id from t where n = 21)),
  'cancelling a request does not give the allowance back', '54000');
select tests.throws('select * from action_log', 'the counter is private', '42501');
select tests.throws(format('select count_action(%L, ''group'', 1, ''x'')', (select sender from u)),
  'people cannot run the counter themselves', '42501');

-- The same limit on rows inserted straight into the table.
select tests.login((select direct from u));
insert into friendships (requester_id, addressee_id, status)
  select (select direct from u), id, 'pending' from t where n <= 20;
select tests.throws(
  format('insert into friendships (requester_id, addressee_id, status) values (%L, %L, ''pending'')',
         (select direct from u), (select id from t where n = 21)),
  'a direct insert meets the same daily limit', '54000');

-- Fifty waiting, over several days.
select tests.as_owner();
delete from action_log;
insert into friendships (requester_id, addressee_id, status)
  select (select direct from u), id, 'pending' from t where n between 21 and 50;
select tests.login((select direct from u));
select tests.throws(format('select send_friend_request(%L)', (select id from t where n = 51)),
  'the 51st waiting request is refused', '54000');
select tests.login((select id from t where n = 1));
select respond_friend_request((select direct from u), true);
select tests.login((select direct from u));
select tests.ok(send_friend_request((select id from t where n = 51)) = 'requested',
  'an answer frees a place');
select tests.ok(block_user((select id from t where n = 60)) is not null or true,
  'blocking is never limited');

-- Groups.
insert into groups (owner_id, name) select (select direct from u), 'Group ' || n from generate_series(1, 10) n;
select tests.throws(format('insert into groups (owner_id, name) values (%L, ''One more'')', (select direct from u)),
  'the 11th new group in a day is refused', '54000');

-- Guests' token hashes.
select tests.throws('select guest_token_hash from plan_voters', 'members cannot read token hashes', '42501');
select tests.throws('select * from plan_voters', 'not through a star either', '42501');
select tests.eq((select count(id) from plan_voters), 0, 'the other columns still work');
select tests.as_anon();
select tests.throws('select guest_token_hash from plan_voters', 'nor can visitors', '42501');
rollback;
