-- Test-only stand-in for what Supabase provides, so migrations and RLS tests run on plain
-- Postgres (local or CI). NEVER run this against a real Supabase project: there, these
-- objects already exist. scripts/db-test.sh loads it into a throwaway database only.

create schema if not exists extensions;
create schema if not exists auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end;
$$;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);

-- Same contract as Supabase: the JWT "sub" claim of the current request.
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

grant usage on schema public, auth, extensions to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase no longer gives the API roles default privileges on new public objects (new projects
-- since 30 May 2026, all projects from 30 October 2026). The shim matches that: every migration
-- must grant access to what it creates (migration 20261218000001, ADR-041).
