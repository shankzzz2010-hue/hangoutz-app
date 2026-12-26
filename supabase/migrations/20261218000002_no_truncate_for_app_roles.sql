-- No app role may truncate, reference or add triggers to public tables (ADR-041).
--
-- Projects that still carry Supabase's old default privileges give anon and authenticated ALL on
-- every new table, including TRUNCATE, which ignores row-level security. The API never uses these
-- three privileges, so they are removed from every existing table and from tables created later
-- by the migration role. Projects without the old defaults are unaffected.
do $$
declare t record;
begin
  for t in select c.oid::regclass as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    execute format('revoke truncate, references, trigger on %s from anon, authenticated', t.name);
  end loop;
end $$;

alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
