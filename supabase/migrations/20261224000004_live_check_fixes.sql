-- Fixes found by the live check on 2026-12-18.
--
-- set_plan_role() silently changed nothing for someone invited who had not answered yet: a
-- role lives on plan_voters, and a person only gets that row when they answer. A role stays tied to having joined the plan (adding rows for
-- people who never answered would count them as taking part), so the function now says so.
create or replace function public.set_plan_role(p_plan uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_plan_creator(p_plan) then
    raise exception 'only the creator can change roles' using errcode = '42501';
  end if;
  if p_role not in ('collaborator', 'participant', 'viewer') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  update plan_voters set role = p_role
    where plan_id = p_plan and user_id = p_user and role <> 'creator';
  if not found then
    raise exception 'They can get a role once they answer the plan.' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function public.set_plan_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_plan_role(uuid, uuid, text) to authenticated;

-- Avatars: deleting a file through the Storage API also needs permission to see it, and the
-- bucket had no select policy (the public address serves pictures without one). So "Remove
-- picture" and replacing a picture left the old file behind. Owners may now see, and so
-- delete, the files in their own folder only. Found by the same live check.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute 'drop policy if exists avatars_select_own on storage.objects';
    execute $p$create policy avatars_select_own on storage.objects for select to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;
