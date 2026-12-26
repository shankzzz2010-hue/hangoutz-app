begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('sub_amy') as amy,   -- submits listings
  tests.make_user('sub_bob') as bob;   -- someone else
grant select on u to anon, authenticated;

-- A submission is pending, owned by the submitter, and never published by its author ------------
select tests.login((select amy from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
                           status, external_registration_url)
values ('amy-print-1', 'Screen printing basics', 'workshop', 'arts_culture',
        'Learn to print a tote bag, materials provided.', 'Print Collective', 'community', 'pending',
        'https://example.org/signup');
select tests.eq((select count(*) from my_submissions()), 1, 'the submitter sees their submission');
select tests.ok((select status from my_submissions() limit 1) = 'pending', 'and it waits for review');
select tests.throws(
  'update opportunities set status = ''published'' where slug = ''amy-print-1''',
  'authors cannot publish their own listing', '42501');
select tests.throws(
  $$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status)
    values ('amy-live', 'Straight to live', 'event', 'other', 'Trying to skip the review queue.', 'Amy', 'community', 'published')$$,
  'new listings cannot start published', '42501');
select tests.throws(
  'select created_by from opportunities',
  'who submitted a listing is not readable through the API', '42501');
select tests.throws(
  'select * from opportunities',
  'not even through select *', '42501');

-- Others cannot see a pending listing or anyone's submissions ------------------------------------
select tests.login((select bob from u));
select tests.eq((select count(*) from opportunities where slug = 'amy-print-1'), 0,
  'pending listings are hidden from others');
select tests.eq((select count(*) from my_submissions()), 0, 'my_submissions only returns your own');
select tests.as_anon();
select tests.throws('select * from my_submissions()', 'signed-out visitors cannot call it', '42501');

-- Once published, the listing is public but the submitter stays anonymous --------------------------
select tests.as_owner();
update opportunities set status = 'published' where slug = 'amy-print-1';
select tests.as_anon();
select tests.eq((select count(*) from opportunities where slug = 'amy-print-1'), 1,
  'published submissions are public');
select tests.throws('select created_by from opportunities', 'anon cannot read the submitter', '42501');

-- Occurrences: the author may edit while pending, nobody else ------------------------------------
select tests.login((select amy from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status,
                           source_url)
values ('amy-series', 'Weekly sketch club', 'community', 'arts_culture',
        'Draw together every Saturday morning.', 'Sketchers', 'community', 'pending',
        'https://example.org/post');
insert into opportunity_occurrences (opportunity_id, starts_at)
  select id, now() + interval '7 days' from opportunities where slug = 'amy-series';
select tests.eq((select count(*) from opportunity_occurrences o join opportunities l on l.id = o.opportunity_id
  where l.slug = 'amy-series'), 1, 'the author can add dates to a pending listing');
select tests.login((select bob from u));
select tests.throws(
  format('insert into opportunity_occurrences (opportunity_id, starts_at) values (%L, now())',
    (select id from opportunities where slug = 'amy-print-1')),
  'others cannot add dates', '42501');

-- Rate limit: 5 waiting at once -------------------------------------------------------------------
select tests.login((select amy from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, source_url)
select 'amy-more-' || i, 'Another listing ' || i, 'event', 'other', 'Something else happening soon.',
       'Amy', 'community', 'pending', 'https://example.org/p'
from generate_series(1, 4) i;   -- amy-series + 4 = 5 pending
select tests.throws(
  $$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, source_url)
    values ('amy-sixth', 'One too many', 'event', 'other', 'This should wait for the queue.', 'Amy', 'community', 'pending', 'https://example.org/p')$$,
  'at most 5 pending submissions', '54000');

-- Withdrawing a pending submission frees a slot.
delete from opportunities where slug = 'amy-more-1';
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, source_url)
values ('amy-sixth', 'Now there is room', 'event', 'other', 'This one fits after a withdrawal.', 'Amy', 'community', 'pending', 'https://example.org/p');
select tests.eq((select count(*) from my_submissions() where status = 'pending'), 5, 'withdrawing frees a slot');

-- Rate limit: 10 a day (published ones still count toward the day) --------------------------------
select tests.as_owner();
update opportunities set status = 'published' where slug like 'amy-more-%' or slug = 'amy-series';
select tests.login((select amy from u));
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, source_url)
select 'amy-day-' || i, 'Day listing ' || i, 'event', 'other', 'Yet another thing to do today.',
       'Amy', 'community', 'pending', 'https://example.org/p'
from generate_series(1, 4) i;   -- 10 created today (the withdrawn one no longer counts)
select tests.as_owner();
update opportunities set status = 'published' where slug like 'amy-%';  -- nothing left pending
select tests.login((select amy from u));
select tests.throws(
  $$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status, source_url)
    values ('amy-day-x', 'Eleventh', 'event', 'other', 'Over the daily limit for submissions.', 'Amy', 'community', 'pending', 'https://example.org/p')$$,
  'at most 10 submissions a day', '54000');

rollback;
