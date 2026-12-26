-- Explicit Data API grants (ADR-041): Supabase gives new objects no default privileges.
begin;
select tests.as_owner();

select tests.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not has_table_privilege('service_role', c.oid, 'select')),
  'every public table is reachable by the server (service_role)');
select tests.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v')
      and (has_table_privilege('anon', c.oid, 'truncate')
        or has_table_privilege('authenticated', c.oid, 'truncate'))),
  'no app user can truncate a table (truncate ignores row-level security)');
select tests.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  'every public table has row-level security on');
select tests.ok(has_any_column_privilege('anon', 'public.opportunities', 'select')
    and has_function_privilege('anon', 'public.organisation_directory()', 'execute'),
  'signed-out visitors can still browse listings and the organisation directory');

rollback;
