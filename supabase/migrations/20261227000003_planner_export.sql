-- "Download my data" now covers the planner: what a person kept or swapped, and the area they chose
-- to share for meeting up.
alter function public.export_my_data() rename to export_my_data_v9;
revoke execute on function public.export_my_data_v9() from public, anon, authenticated;
grant execute on function public.export_my_data_v9() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v9()
    || jsonb_build_object(
      'planner_choices', (select coalesce(jsonb_agg(jsonb_build_object('action', action, 'tags', tags, 'at', created_at) order by created_at), '[]')
                          from planner_feedback where user_id = auth.uid()),
      'meeting_area', (select area from meeting_areas where user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;
