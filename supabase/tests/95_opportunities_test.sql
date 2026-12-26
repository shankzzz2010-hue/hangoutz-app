begin;

select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('admin') as admin,
  tests.make_user('orla') as orla,     -- member of a verified organisation
  tests.make_user('sam') as sam,       -- community member who submits listings
  tests.make_user('tina') as tina;     -- someone else
grant select on u to anon, authenticated;
insert into admins values ((select admin from u));

insert into organisations (slug, name, kind, status, verified_at)
values ('green-hands', 'Green Hands', 'nonprofit', 'published', now()),
       ('quiet-club', 'Quiet Club', 'community_group', 'published', null);
insert into organisation_members values
  ((select id from organisations where slug = 'green-hands'), (select orla from u), 'owner', now());

-- Seeded as the owner: one published, one pending (submitted by sam), one published for org.
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
                           status, created_by, registration_deadline, external_registration_url)
values ('beach-cleanup', 'Beach clean-up', 'volunteering', 'environment',
        'Pick up litter along the shore.', 'Green Hands', 'admin', 'published', null,
        now() + interval '10 days', 'https://example.org/register'),
       ('sams-idea', 'Board game night', 'event', 'games_hobbies',
        'Bring a game, meet neighbours.', 'Sam', 'community', 'pending', (select sam from u), null, null);
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
                           status, organisation_id)
values ('tree-planting', 'Tree planting', 'volunteering', 'environment', 'Plant saplings with us.',
        'Green Hands', 'organiser', 'published', (select id from organisations where slug = 'green-hands'));

-- Constraints ---------------------------------------------------------------------------------
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, external_registration_url)
  values ('bad-link', 'Bad link', 'event', 'other', 'A listing with an unsafe link.', 'Someone', 'admin', 'javascript:alert(1)')$$,
  'registration links must be https', '23514');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type)
  values ('bad-type', 'Bad type', 'party', 'other', 'A listing with an unknown type.', 'Someone', 'admin')$$,
  'listing types are controlled', '23514');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type)
  values ('bad-cat', 'Bad category', 'event', 'nonsense', 'A listing with an unknown category.', 'Someone', 'admin')$$,
  'categories come from opportunity_categories', '23503');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, starts_at, ends_at)
  values ('bad-time', 'Bad time', 'event', 'other', 'Ends before it starts.', 'Someone', 'admin', now(), now() - interval '1 hour')$$,
  'a listing cannot end before it starts', '23514');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type)
  values ('no-org', 'Organiser listing', 'event', 'other', 'Claims an organiser without one.', 'Someone', 'organiser')$$,
  'an organiser listing needs an organisation', '23514');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type)
  values ('no-src', 'External listing', 'event', 'other', 'External with no source link.', 'Someone', 'external')$$,
  'an external listing needs its source link', '23514');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, is_sample)
  values ('fake', 'Looks real', 'event', 'other', 'Sample data without the label.', 'Someone', 'admin', true)$$,
  'sample listings must be titled SAMPLE', '23514');

-- Public visibility ---------------------------------------------------------------------------
select tests.as_anon();
select tests.eq((select count(*) from opportunities), 2, 'anyone sees only published listings');
select tests.ok(not exists (select 1 from opportunities where slug = 'sams-idea'), 'pending listings are not public');
select tests.eq((select count(*) from opportunity_categories), 15, 'categories are public');
select tests.throws($$insert into opportunity_participation (user_id, opportunity_id, state)
  select (select tina from u), id, 'saved' from opportunities limit 1$$, 'signed-out visitors cannot track', '42501');

select tests.login((select tina from u));
select tests.eq((select count(*) from opportunities), 2, 'other members do not see pending submissions');

-- Community submission ------------------------------------------------------------------------
select tests.login((select sam from u));
select tests.ok(exists (select 1 from opportunities where slug = 'sams-idea'), 'I see my own pending submission');
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, source_url)
values ('poetry-open-mic', 'Poetry open mic', 'event', 'arts_culture', 'Five-minute slots for anyone.',
        'Bras Basah poets', 'community', 'https://example.org/open-mic');
-- created_by is not readable through the API (20261213 migration); the submitter sees theirs here.
select tests.ok(exists (select 1 from my_submissions() where title = 'Poetry open mic'),
  'a submission is credited to its submitter');
select tests.ok((select status from opportunities where slug = 'poetry-open-mic') = 'pending',
  'a submission waits for review');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, status)
  values ('sneaky', 'Self-published', 'event', 'other', 'Tries to skip review.', 'Sam', 'community', 'published')$$,
  'members cannot publish their own submissions', '42501');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type)
  values ('fake-admin', 'Fake curated', 'event', 'other', 'Pretends to be curated.', 'Sam', 'admin')$$,
  'members cannot label a listing admin-curated', '42501');
select tests.throws(format($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('fake-org', 'Fake organiser', 'event', 'other', 'Claims a verified organisation.', 'Green Hands', 'organiser', %L)$$,
  (select id from organisations where slug = 'green-hands')),
  'members cannot list for an organisation they do not belong to', '42501');
select tests.throws($$update opportunities set status = 'published' where slug = 'sams-idea'$$,
  'members cannot publish by editing', '42501');
select tests.throws($$update opportunities set verified_at = now() where slug = 'sams-idea'$$,
  'members cannot mark their listing verified', '42501');
update opportunities set description = 'Bring a game, meet neighbours, snacks provided.' where slug = 'sams-idea';
select tests.ok((select description from opportunities where slug = 'sams-idea') like '%snacks%',
  'I can edit my pending submission');
update opportunities set title = 'Hijacked' where slug = 'beach-cleanup';
select tests.ok((select title from opportunities where slug = 'beach-cleanup') = 'Beach clean-up',
  'members cannot edit published listings');
delete from opportunities where slug = 'beach-cleanup';
select tests.ok(exists (select 1 from opportunities where slug = 'beach-cleanup'), 'members cannot delete published listings');

-- Organisation members ------------------------------------------------------------------------
select tests.as_owner();
insert into organisation_passkeys (organisation_id, hash)
select id, extensions.crypt('green-hands-key', extensions.gen_salt('bf')) from organisations where slug = 'green-hands';
select tests.login((select orla from u));
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('no-key', 'No key', 'event', 'outdoors', 'Posting without the passkey.', 'Green Hands', 'organiser',
          (select id from organisations where slug = 'green-hands'))$$,
  'even members need the organisation passkey to post', '42501');
select tests.ok(public.unlock_organisation_posting((select id from organisations where slug = 'green-hands'), 'green-hands-key'),
  'the right passkey unlocks posting');
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
values ('mangrove-walk', 'Mangrove walk', 'event', 'outdoors', 'A guided walk at low tide.', 'Green Hands',
        'organiser', (select id from organisations where slug = 'green-hands'));
select tests.ok((select status from opportunities where slug = 'mangrove-walk') = 'pending',
  'organiser listings are reviewed too');
update opportunities set status = 'cancelled' where slug = 'tree-planting';
select tests.ok((select status from opportunities where slug = 'tree-planting') = 'cancelled',
  'an organiser can cancel their own published listing');
select tests.throws($$update opportunities set status = 'published' where slug = 'tree-planting'$$,
  'an organiser cannot republish without review', '42501');
update organisations set verified_at = now() where slug = 'quiet-club';
select tests.ok((select verified_at from organisations where slug = 'quiet-club') is null,
  'members cannot verify organisations');

-- Admin moderation ----------------------------------------------------------------------------
select tests.login((select admin from u));
update opportunities set status = 'published' where slug = 'poetry-open-mic';
select tests.ok((select published_at from opportunities where slug = 'poetry-open-mic') is not null,
  'publishing stamps published_at');
update opportunities set status = 'rejected', rejection_reason = 'Duplicate' where slug = 'sams-idea';
select tests.ok((select status from opportunities where slug = 'sams-idea') = 'rejected', 'admins can reject');
select tests.eq((select count(*) from opportunities), 5, 'admins see every listing');

-- Participation -------------------------------------------------------------------------------
select tests.as_owner();
create temp table hidden on commit drop as select id from opportunities where slug = 'mangrove-walk';
grant select on hidden to authenticated;
select tests.login((select tina from u));
insert into opportunity_participation (user_id, opportunity_id, state)
select auth.uid(), id, 'saved' from opportunities where slug = 'beach-cleanup';
select tests.ok(record_link_opened((select id from opportunities where slug = 'beach-cleanup')) = 'link_opened',
  'opening a registration link is recorded as link opened');
select tests.ok((select state from opportunity_participation) <> 'registered',
  'opening a link never counts as registering');
update opportunity_participation set state = 'registered', calendar_added = true;
select tests.ok(record_link_opened((select id from opportunities where slug = 'beach-cleanup')) = 'registered',
  'reopening the link never downgrades a confirmed registration');
select tests.throws($$insert into opportunity_participation (user_id, opportunity_id, state)
  select auth.uid(), id, 'saved' from hidden$$,
  'cannot track a listing I cannot see', 'P0002');
select tests.throws(format($$insert into opportunity_participation (user_id, opportunity_id, state)
  select %L, id, 'saved' from opportunities where slug = 'poetry-open-mic'$$, (select sam from u)),
  'cannot write someone else''s tracker', '42501');
select tests.throws($$select record_link_opened(gen_random_uuid())$$, 'unknown listings are refused', 'P0002');
select tests.ok((select export_my_data() -> 'opportunity_activity' -> 0 ->> 'state') = 'registered',
  'my export includes my listings activity');

select tests.login((select admin from u));
select tests.eq((select count(*) from opportunity_participation), 0, 'even admins cannot read anyone''s tracker');
select tests.login((select orla from u));
select tests.eq((select count(*) from opportunity_participation), 0, 'organisers cannot read who saved their listings');

-- Account deletion ----------------------------------------------------------------------------
select tests.as_owner();
delete from auth.users where id = (select tina from u);
select tests.eq((select count(*) from opportunity_participation), 0, 'deleting an account removes its tracker');
delete from auth.users where id = (select sam from u);
select tests.ok((select created_by from opportunities where slug = 'poetry-open-mic') is null,
  'deleting an account keeps published listings but forgets the submitter');

rollback;
