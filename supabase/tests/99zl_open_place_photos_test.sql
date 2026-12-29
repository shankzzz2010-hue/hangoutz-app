-- Linked photos for open places: everyone reads verified ones, nobody but the server writes.
begin;
select tests.as_owner();
select tests.ok(has_table_privilege('anon', 'public.open_place_photos', 'select'), 'guests read');
select tests.ok(not has_table_privilege('anon', 'public.open_place_photos', 'insert')
  and not has_table_privilege('authenticated', 'public.open_place_photos', 'insert')
  and not has_table_privilege('authenticated', 'public.open_place_photos', 'update')
  and not has_table_privilege('authenticated', 'public.open_place_photos', 'delete'), 'no writes');
select tests.ok((select relrowsecurity from pg_class where oid = 'public.open_place_photos'::regclass),
  'row security on');
rollback;
