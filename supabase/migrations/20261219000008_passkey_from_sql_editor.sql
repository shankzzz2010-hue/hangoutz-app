-- Let the founder set passkeys from the Supabase SQL editor, where there is no signed-in user.
-- Through the API only signed-in users can call it (anon has no execute), so a null auth.uid()
-- means the SQL editor or the service role; signed-in users must still be admins.
create or replace function public.admin_set_organisation_passkey(p_org uuid, p_passkey text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if not exists (select 1 from organisations where id = p_org) then
    raise exception 'no such organisation' using errcode = 'P0002';
  end if;
  if p_passkey is null then
    delete from organisation_passkeys where organisation_id = p_org;
    return;
  end if;
  if char_length(p_passkey) not between 8 and 64 then
    raise exception 'a passkey is 8 to 64 characters' using errcode = '22023';
  end if;
  insert into organisation_passkeys (organisation_id, hash)
  values (p_org, extensions.crypt(p_passkey, extensions.gen_salt('bf', 10)))
  on conflict (organisation_id) do update set hash = excluded.hash, updated_at = now();
end;
$$;
revoke execute on function public.admin_set_organisation_passkey(uuid, text) from public, anon;
grant execute on function public.admin_set_organisation_passkey(uuid, text) to authenticated, service_role;
