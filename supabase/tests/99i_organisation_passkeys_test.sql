-- Organisation passkeys: a correct passkey unlocks one post for 10 minutes; guesses are limited.
begin;
select tests.as_owner();
create temp table u on commit drop as select
  tests.make_user('pk_admin') as admin,
  tests.make_user('pk_vol') as vol,     -- not a member, knows the passkey
  tests.make_user('pk_eve') as eve;     -- guesses
grant select on u to anon, authenticated;
insert into admins values ((select admin from u));
insert into organisations (slug, name, kind, status)
values ('pk-org', 'Passkey Org', 'nonprofit', 'published'),
       ('pk-nokey', 'No Key Org', 'nonprofit', 'published');
create temp table o on commit drop as
  select (select id from organisations where slug = 'pk-org') as org,
         (select id from organisations where slug = 'pk-nokey') as nokey;
grant select on o to anon, authenticated;

select tests.login((select vol from u));
select tests.throws($$select admin_set_organisation_passkey((select org from o), 'hunter2-hunter2')$$,
  'only admins set passkeys', '42501');
select tests.throws('select * from organisation_passkeys', 'passkey hashes are not readable', '42501');

select tests.as_anon();
select tests.throws($$select admin_set_organisation_passkey((select org from o), 'hunter2-hunter2')$$,
  'signed-out visitors cannot set passkeys', '42501');
select tests.as_owner();
select admin_set_organisation_passkey((select nokey from o), 'from-the-sql-editor');
select tests.ok(organisation_has_passkey((select nokey from o)), 'the SQL editor (no user) can set one');
select admin_set_organisation_passkey((select nokey from o), null);
select tests.login((select admin from u));
select admin_set_organisation_passkey((select org from o), 'blue-tiger-42');
select tests.throws($$select admin_set_organisation_passkey((select org from o), 'short')$$,
  'passkeys are at least 8 characters', '22023');
select tests.as_owner();
select tests.ok((select hash <> 'blue-tiger-42' and hash like '$2%' from organisation_passkeys
  where organisation_id = (select org from o)), 'only a bcrypt hash is stored');

select tests.login((select vol from u));
select tests.ok(organisation_has_passkey((select org from o)), 'you can tell an organisation takes posts');
select tests.ok(not organisation_has_passkey((select nokey from o)), 'and when it does not');
select tests.ok(not unlock_organisation_posting((select org from o), 'wrong-guess'), 'a wrong passkey fails');
select tests.ok(not unlock_organisation_posting((select nokey from o), 'anything'), 'no passkey set: nothing unlocks');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('pk-1', 'Beach clean-up', 'volunteering', 'environment', 'Pick up litter on the shore.', 'Passkey Org', 'organiser', (select org from o))$$,
  'posting without unlocking is refused', '42501');
select tests.ok(unlock_organisation_posting((select org from o), 'blue-tiger-42'), 'the right passkey works');
insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
values ('pk-1', 'Beach clean-up', 'volunteering', 'environment', 'Pick up litter on the shore.', 'Passkey Org',
        'organiser', (select org from o));
select tests.ok((select status = 'pending' from opportunities where slug = 'pk-1'),
  'the organisation listing still waits for review');
select tests.ok(not is_org_member((select org from o)), 'a passkey does not make you a member');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('pk-2', 'Second one', 'volunteering', 'environment', 'Trying to reuse the unlock.', 'Passkey Org', 'organiser', (select org from o))$$,
  'an unlock is used up by one post', '42501');
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('pk-3', 'Other org', 'volunteering', 'environment', 'Unlocking one org does not open another.', 'No Key Org', 'organiser', (select nokey from o))$$,
  'an unlock is only for its own organisation', '42501');

select tests.as_owner();
update organisation_unlocks set expires_at = now() - interval '1 second';
insert into organisation_unlocks values ((select vol from u), (select org from o), now() - interval '1 minute');
select tests.login((select vol from u));
select tests.throws($$insert into opportunities (slug, title, type, category, description, organiser_name, source_type, organisation_id)
  values ('pk-4', 'Expired', 'volunteering', 'environment', 'An old unlock does not count.', 'Passkey Org', 'organiser', (select org from o))$$,
  'an expired unlock does not count', '42501');

select tests.login((select eve from u));
select unlock_organisation_posting((select org from o), 'guess-' || g) from generate_series(1, 5) g;
select tests.throws($$select unlock_organisation_posting((select org from o), 'blue-tiger-42')$$,
  'after 5 wrong guesses in an hour, even the right one is refused', '54000');

rollback;
