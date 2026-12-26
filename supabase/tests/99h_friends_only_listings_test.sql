-- Friends-only activities: live at once, seen only by the author and accepted friends.
begin;
select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('fo_ann') as ann,   -- posts
  tests.make_user('fo_bo') as bo,     -- Ann's friend
  tests.make_user('fo_cy') as cy,     -- a stranger
  tests.make_user('fo_di') as di;     -- asked Ann, not accepted
grant select on u to anon, authenticated;
insert into friendships values
  ((select ann from u), (select bo from u), 'accepted'),
  ((select di from u), (select ann from u), 'pending');

select tests.login((select ann from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
                           status, audience)
values ('ann-picnic', 'Picnic at the Botanic Gardens', 'event', 'other',
        'Bring a mat and some snacks, we sit by the lake.', 'Ann', 'community', 'pending', 'friends');
select tests.ok((select status = 'published' and audience = 'friends' from opportunities
  where slug = 'ann-picnic'), 'a friends-only listing goes live at once');
select tests.ok((select status = 'published' from my_submissions() limit 1), 'and shows as live to its author');
update opportunities set title = 'Picnic at the Botanic Gardens (Sunday)' where slug = 'ann-picnic';
select tests.ok((select title like '%Sunday%' from opportunities where slug = 'ann-picnic'),
  'its author can edit it');
select tests.throws(
  'update opportunities set audience = ''public'' where slug = ''ann-picnic''',
  'it cannot be switched to public without review', '42501');
select tests.throws(
  $$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, audience)
    values ('ann-pub', 'Straight to public', 'event', 'other', 'Trying to skip the review queue.', 'Ann', 'community', 'published', 'public')$$,
  'public listings still wait for review', '42501');
select tests.throws(
  $$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, audience, organisation_id)
    values ('ann-org', 'As an org', 'event', 'other', 'Organisation listings are always public.', 'Ann', 'community', 'pending', 'friends',
            (select id from organisations limit 1))$$,
  'an organisation listing cannot be friends-only');

select tests.login((select bo from u));
select tests.eq((select count(*) from opportunities where slug = 'ann-picnic'), 1, 'a friend sees it');
select tests.ok(public.can_see_opportunity((select id from opportunities where slug = 'ann-picnic')),
  'and can track it');
update opportunities set title = 'Hijacked' where slug = 'ann-picnic';
select tests.as_owner();
select tests.ok((select title <> 'Hijacked' from opportunities where slug = 'ann-picnic'),
  'a friend cannot edit it');

select tests.login((select cy from u));
select tests.eq((select count(*) from opportunities where slug = 'ann-picnic'), 0, 'a stranger does not');
select tests.ok(not public.can_see_opportunity((select id from opportunities where slug = 'ann-picnic')),
  'and cannot track it');
select tests.login((select di from u));
select tests.eq((select count(*) from opportunities where slug = 'ann-picnic'), 0,
  'nor does someone whose request is pending');
select tests.as_anon();
select tests.eq((select count(*) from opportunities where slug = 'ann-picnic'), 0,
  'nor a signed-out visitor');

select tests.as_owner();
select tests.throws(
  $$insert into opportunity_organisations (opportunity_id, organisation_id, relation)
    values ((select id from opportunities where slug = 'ann-picnic'), (select id from organisations limit 1), 'organiser')$$,
  'it can never be linked to an organisation', '42501');

select tests.login((select ann from u));
delete from opportunities where slug = 'ann-picnic';
select tests.eq((select count(*) from my_submissions()), 0, 'its author can delete it');

rollback;
