-- Anyone signed in can add a photo to any place, open-data ones included (ADR-093). An open place
-- becomes one of ours, with the same id, the moment its first photo is accepted; every other rule
-- (their own upload, 20 a day, 30 a place, doubtful ones wait for an admin, reports) is unchanged.
create or replace function public.add_place_photo(p_place uuid, p_path text, p_doubt boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid; mine boolean := true;
begin
  if me is null or not exists (select 1 from profiles where id = me) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_path is null or p_path !~ '^community/[0-9a-f-]{36}\.jpg$' then
    raise exception 'unknown photo' using errcode = '22023';
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'select exists (select 1 from storage.objects where bucket_id = ''place-photos'' and name = $1 and owner_id = $2)'
      into mine using p_path, me::text;
  end if;
  if not mine then raise exception 'unknown photo' using errcode = '22023'; end if;
  if (select count(*) from place_images where uploaded_by = me and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'That is 20 photos today. Thank you! More tomorrow.' using errcode = 'P0001';
  end if;
  -- After the checks above, so nobody can fill our own list without a real photo.
  perform keep_open_place(p_place);
  if not exists (select 1 from places where id = p_place and status = 'active') then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if (select count(*) from place_images where place_id = p_place and hidden_at is null) >= 30 then
    raise exception 'This place has plenty of photos already' using errcode = 'P0001';
  end if;
  insert into place_images (place_id, storage_path, is_primary, display_order, credit, source, uploaded_by, hidden_at)
  values (p_place, p_path, false,
          least(99, 1 + coalesce((select max(display_order) from place_images where place_id = p_place), 0)),
          'Added by someone on Hangoutz', 'community', me, case when p_doubt then now() end)
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.add_place_photo(uuid, text, boolean) from public, anon;
grant execute on function public.add_place_photo(uuid, text, boolean) to authenticated, service_role;
