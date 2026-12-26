-- Test helpers: switch identity like a Supabase request would, and assert.
-- Each *_test.sql file runs inside BEGIN ... ROLLBACK, so tests never affect each other.

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Creates an auth user + profile (as the superuser running the tests). Returns the id.
create or replace function tests.make_user(p_username text, p_visibility text default 'friends')
returns uuid language plpgsql as $$
declare uid uuid;
begin
  insert into auth.users (email) values (p_username || '@example.test') returning id into uid;
  insert into public.profiles (id, username, display_name, hearts_visibility, age_confirmed_at)
  values (uid, p_username, initcap(p_username), p_visibility, now());
  return uid;
end;
$$;

create or replace function tests.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
end;
$$;

create or replace function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

create or replace function tests.as_service() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

create or replace function tests.as_owner() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

create or replace function tests.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'not ok - %', msg; end if;
  raise notice 'ok - %', msg;
end;
$$;

create or replace function tests.eq(actual bigint, expected bigint, msg text)
returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'not ok - % (expected %, got %)', msg, expected, actual;
  end if;
  raise notice 'ok - %', msg;
end;
$$;

-- Runs `sql` and passes only if it raises. Optional SQLSTATE check (e.g. '42501').
create or replace function tests.throws(sql text, msg text, errcode text default null)
returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if errcode is not null and sqlstate <> errcode then
      raise exception 'not ok - % (expected error %, got % %)', msg, errcode, sqlstate, sqlerrm;
    end if;
    raise notice 'ok - %', msg;
    return;
  end;
  raise exception 'not ok - % (expected an error, none raised)', msg;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

-- Fixture: the sample places are 'hidden' in the seed; most tests need some active.
create or replace function tests.activate_samples(n int default 10) returns void
language sql as $$
  update public.places set status = 'active'
  where id in (select id from public.places order by id limit n);
$$;

create or replace function tests.place(n int) returns uuid language sql stable as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
$$;
