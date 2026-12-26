-- Spec v2 Phase 6: community projects (spec 2.3, 3 journey C, 5.4, 10.4).
--
-- A project is a listing of type 'project' (ADR-031). It gains:
--   project_details       mission, stage, whether it is taking applications, how to apply, and
--                         private "next steps" that only the team and accepted applicants see
--   project_roles         the open roles: title, skills, commitment, how many people
--   project_applications  a person's application: one message, a status the team sets
--   project_updates       short progress notes from the team, public with the listing
--
-- Safety rules (ADR-036), enforced here and not only in the app:
--   * No messaging. An application carries one message (max 1000 characters). The team answers
--     by accepting or declining; accepted applicants then see the team's "next steps" text.
--   * Applications are visible to the applicant and the project team only, never to other
--     applicants, friends or the public. The team sees a display name, username and whether the
--     applicant is under 18, nothing else.
--   * Teens and adults are kept apart: an in-app application needs the applicant and the project's
--     creator to be in the same age band (both under 18, or both adults), unless the project
--     belongs to a verified organisation. Unknown age counts as under 18.
--   * Blocking either way stops applications. Rate limits stop spam.
--   * Writes to applications go through functions only; there is no direct table access.

-- Who runs a project: its creator, members of its organisation, and admins.
create or replace function public.can_manage_project(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.is_admin()
    or exists (select 1 from opportunities o where o.id = p_id and o.type = 'project'
               and (o.created_by = auth.uid() or public.is_org_member(o.organisation_id))));
$$;
revoke execute on function public.can_manage_project(uuid) from public, anon;
grant execute on function public.can_manage_project(uuid) to authenticated;

-- Details ------------------------------------------------------------------------------------------
create table public.project_details (
  opportunity_id uuid primary key references public.opportunities on delete cascade,
  mission text check (mission is null or char_length(btrim(mission)) between 10 and 500),
  stage text not null default 'starting'
    check (stage in ('idea', 'starting', 'running', 'wrapping_up', 'finished')),
  accepting boolean not null default true,
  how_to_apply text check (how_to_apply is null or char_length(how_to_apply) <= 500),
  -- Private: shown only to the team and to accepted applicants (project_next_steps()).
  next_steps text check (next_steps is null or char_length(btrim(next_steps)) between 10 and 500),
  updated_at timestamptz not null default now()
);
create trigger project_details_touch before update on public.project_details
  for each row execute function public.touch_updated_at();

create or replace function public.guard_project_details()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from opportunities where id = new.opportunity_id and type = 'project') then
    raise exception 'only projects have project details' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_project_details() from public, anon, authenticated;
create trigger project_details_guard before insert or update on public.project_details
  for each row execute function public.guard_project_details();

-- Roles --------------------------------------------------------------------------------------------
create table public.project_roles (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  skills text[] not null default '{}'
    check (cardinality(skills) <= 10 and array_to_string(skills, '') !~ '[\n\r]'),
  commitment text check (commitment is null or char_length(commitment) <= 120),
  slots smallint not null default 1 check (slots between 1 and 50),
  is_open boolean not null default true,
  sort smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index project_roles_opp_idx on public.project_roles (opportunity_id, sort);
create trigger project_roles_touch before update on public.project_roles
  for each row execute function public.touch_updated_at();

create or replace function public.guard_project_roles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from opportunities where id = new.opportunity_id and type = 'project') then
    raise exception 'only projects have roles' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.skills) s where char_length(btrim(s)) not between 1 and 40) then
    raise exception 'each skill is 1 to 40 characters' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and (select count(*) from project_roles where opportunity_id = new.opportunity_id) >= 12 then
    raise exception 'a project can list up to 12 roles' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_project_roles() from public, anon, authenticated;
create trigger project_roles_guard before insert or update on public.project_roles
  for each row execute function public.guard_project_roles();

-- Applications -------------------------------------------------------------------------------------
create table public.project_applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities on delete cascade,
  role_id uuid references public.project_roles on delete set null,
  applicant_id uuid not null references public.profiles on delete cascade,
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  status text not null default 'submitted'
    check (status in ('submitted', 'accepted', 'declined', 'withdrawn')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live application per person per project.
create unique index project_applications_live_idx on public.project_applications (opportunity_id, applicant_id)
  where status in ('submitted', 'accepted');
create index project_applications_applicant_idx on public.project_applications (applicant_id, created_at);
create trigger project_applications_touch before update on public.project_applications
  for each row execute function public.touch_updated_at();

-- Updates ------------------------------------------------------------------------------------------
create table public.project_updates (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 1000),
  -- Who on the team wrote it stays private (the listing shows "From the team").
  author_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index project_updates_opp_idx on public.project_updates (opportunity_id, created_at desc);

create or replace function public.guard_project_updates()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from opportunities where id = new.opportunity_id and type = 'project') then
    raise exception 'only projects have updates' using errcode = '23514';
  end if;
  new.author_id := auth.uid();
  new.created_at := now();
  if auth.uid() is not null and not public.is_admin() and (select count(*) from project_updates
      where opportunity_id = new.opportunity_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'that is 10 updates today; try again tomorrow' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_project_updates() from public, anon, authenticated;
create trigger project_updates_guard before insert on public.project_updates
  for each row execute function public.guard_project_updates();

-- RLS ----------------------------------------------------------------------------------------------
alter table public.project_details enable row level security;
alter table public.project_roles enable row level security;
alter table public.project_applications enable row level security;
alter table public.project_updates enable row level security;

create policy project_details_select on public.project_details for select to anon, authenticated
  using (public.can_see_opportunity(opportunity_id));
create policy project_details_write on public.project_details for all to authenticated
  using (public.can_manage_project(opportunity_id)) with check (public.can_manage_project(opportunity_id));

create policy project_roles_select on public.project_roles for select to anon, authenticated
  using (public.can_see_opportunity(opportunity_id));
create policy project_roles_write on public.project_roles for all to authenticated
  using (public.can_manage_project(opportunity_id)) with check (public.can_manage_project(opportunity_id));

create policy project_updates_select on public.project_updates for select to anon, authenticated
  using (public.can_see_opportunity(opportunity_id));
create policy project_updates_insert on public.project_updates for insert to authenticated
  with check (public.can_manage_project(opportunity_id));
create policy project_updates_delete on public.project_updates for delete to authenticated
  using (public.can_manage_project(opportunity_id));

-- Applications: read only through the functions below (no policy = no direct access).

revoke all on public.project_details, public.project_roles, public.project_applications,
  public.project_updates from anon, authenticated;
grant select (opportunity_id, mission, stage, accepting, how_to_apply, updated_at)
  on public.project_details to anon, authenticated;
grant insert, update on public.project_details to authenticated;
grant select on public.project_roles to anon, authenticated;
grant insert, update, delete on public.project_roles to authenticated;
grant select (id, opportunity_id, body, created_at) on public.project_updates to anon, authenticated;
grant insert (opportunity_id, body), delete on public.project_updates to authenticated;

-- Functions ----------------------------------------------------------------------------------------

-- Submit a project for review in one step: listing, details and roles (security invoker, so the
-- listing write guard, the submission rate limit and the policies above all apply).
create or replace function public.submit_project(p jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid;
  r jsonb;
  n int := 0;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if jsonb_typeof(p->'roles') <> 'array' or jsonb_array_length(p->'roles') not between 1 and 12 then
    raise exception 'list between 1 and 12 roles' using errcode = '23514';
  end if;
  insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
    status, area, location_name, address, lat, lng, is_online, starts_at, ends_at,
    commitment_type, commitment_description, required_skills, minimum_age, external_information_url)
  values (p->>'slug', p->>'title', 'project', p->>'category', p->>'description', p->>'organiserName',
    'community', 'pending', p->>'area', p->>'locationName', p->>'address',
    (p->>'lat')::double precision, (p->>'lng')::double precision, coalesce((p->>'isOnline')::boolean, false),
    (p->>'startsAt')::timestamptz, (p->>'endsAt')::timestamptz,
    p->>'commitmentType', p->>'commitmentDescription',
    coalesce(array(select jsonb_array_elements_text(p->'skills')), '{}'),
    (p->>'minimumAge')::smallint, nullif(p->>'infoUrl', ''))
  returning id into new_id;

  insert into project_details (opportunity_id, mission, stage, how_to_apply, next_steps)
  values (new_id, nullif(p->>'mission', ''), coalesce(p->>'stage', 'starting'),
          nullif(p->>'howToApply', ''), nullif(p->>'nextSteps', ''));

  for r in select * from jsonb_array_elements(p->'roles') loop
    insert into project_roles (opportunity_id, title, description, skills, commitment, slots, sort)
    values (new_id, r->>'title', nullif(r->>'description', ''),
            coalesce(array(select jsonb_array_elements_text(r->'skills')), '{}'),
            nullif(r->>'commitment', ''), coalesce((r->>'slots')::smallint, 1), n);
    n := n + 1;
  end loop;
  return new_id;
end;
$$;
revoke execute on function public.submit_project(jsonb) from public, anon;
grant execute on function public.submit_project(jsonb) to authenticated;

-- Why the current user can or cannot apply (null = they can). Shared by the app and apply_to_project.
create or replace function public.project_apply_block(p_opportunity uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o record;
  d record;
  my_band text;
  their_band text;
begin
  if me is null then return 'sign_in'; end if;
  select id, type, status, created_by, organisation_id, minimum_age, maximum_age into o
    from opportunities where id = p_opportunity;
  if o.id is null or o.type <> 'project' or o.status <> 'published' then return 'not_open'; end if;
  if o.created_by = me or public.is_org_member(o.organisation_id) then return 'own_project'; end if;
  select accepting, stage into d from project_details where opportunity_id = p_opportunity;
  if d is null or not d.accepting or d.stage = 'finished' then return 'not_open'; end if;
  if exists (select 1 from project_applications where opportunity_id = p_opportunity
             and applicant_id = me and status in ('submitted', 'accepted')) then
    return 'already_applied';
  end if;
  my_band := coalesce(public.age_band_of(me), 'teen');
  if o.minimum_age is not null and o.minimum_age >= 18 and my_band <> 'adult' then return 'too_young'; end if;
  if o.maximum_age is not null and o.maximum_age < 19 and my_band = 'adult' then return 'too_old'; end if;
  if not exists (select 1 from organisations g where g.id = o.organisation_id and g.verified_at is not null) then
    if o.created_by is null then return 'external'; end if;
    if public.is_blocked_between(me, o.created_by) then return 'not_open'; end if;
    their_band := coalesce(public.age_band_of(o.created_by), 'teen');
    if their_band <> my_band then return 'age_band'; end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.project_apply_block(uuid) from public, anon;
grant execute on function public.project_apply_block(uuid) to authenticated;

create or replace function public.apply_to_project(p_opportunity uuid, p_role uuid, p_message text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  why text := public.project_apply_block(p_opportunity);
  new_id uuid;
begin
  if why is not null then
    raise exception '%', case why
      when 'sign_in' then 'sign in to apply'
      when 'own_project' then 'this is your own project'
      when 'already_applied' then 'you have already applied to this project'
      when 'too_young' then 'this project is for people aged 18 and over'
      when 'too_old' then 'this project is for people under 18'
      when 'age_band' then 'for safety, applications in the app only go between people of the same age group; use the organiser''s own link instead'
      when 'external' then 'this project takes applications through its own link'
      else 'this project is not taking applications' end
      using errcode = case why when 'already_applied' then '23505' else '42501' end;
  end if;
  if p_role is not null and not exists (select 1 from project_roles where id = p_role
      and opportunity_id = p_opportunity and is_open) then
    raise exception 'that role is not open' using errcode = '42501';
  end if;
  if (select count(*) from project_applications where applicant_id = me and status = 'submitted') >= 10 then
    raise exception 'you have 10 applications waiting; wait for answers first' using errcode = '54000';
  end if;
  if (select count(*) from project_applications where applicant_id = me
      and created_at > now() - interval '1 day') >= 20 then
    raise exception 'that is 20 applications today; try again tomorrow' using errcode = '54000';
  end if;
  insert into project_applications (opportunity_id, role_id, applicant_id, message)
  values (p_opportunity, p_role, me, btrim(p_message))
  returning id into new_id;
  -- Keep the personal tracker in step: an application really was submitted.
  insert into opportunity_participation (user_id, opportunity_id, state)
  values (me, p_opportunity, 'applied')
  on conflict (user_id, opportunity_id) do update set state = 'applied'
    where opportunity_participation.state in ('saved', 'interested', 'link_opened');
  return new_id;
end;
$$;
revoke execute on function public.apply_to_project(uuid, uuid, text) from public, anon;
grant execute on function public.apply_to_project(uuid, uuid, text) to authenticated;

create or replace function public.withdraw_application(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update project_applications set status = 'withdrawn', decided_at = null
  where id = p_id and applicant_id = auth.uid() and status in ('submitted', 'accepted');
  if not found then
    raise exception 'application not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.withdraw_application(uuid) from public, anon;
grant execute on function public.withdraw_application(uuid) to authenticated;

create or replace function public.decide_application(p_id uuid, p_decision text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a record;
  taken int;
begin
  if p_decision not in ('accepted', 'declined') then
    raise exception 'decide accepted or declined' using errcode = '22023';
  end if;
  select * into a from project_applications where id = p_id for update;
  if a.id is null or not public.can_manage_project(a.opportunity_id) then
    raise exception 'application not found' using errcode = 'P0002';
  end if;
  if a.status = 'withdrawn' then
    raise exception 'they withdrew this application' using errcode = '22023';
  end if;
  if p_decision = 'accepted' and a.status <> 'accepted' and a.role_id is not null then
    select count(*) into taken from project_applications where role_id = a.role_id and status = 'accepted';
    if taken >= (select slots from project_roles where id = a.role_id) then
      raise exception 'that role is already full' using errcode = '54000';
    end if;
  end if;
  update project_applications set status = p_decision, decided_at = now() where id = p_id;
  -- A role closes itself when its last place is filled.
  if p_decision = 'accepted' and a.role_id is not null then
    update project_roles r set is_open = false where r.id = a.role_id
      and (select count(*) from project_applications where role_id = r.id and status = 'accepted') >= r.slots;
  end if;
end;
$$;
revoke execute on function public.decide_application(uuid, text) from public, anon;
grant execute on function public.decide_application(uuid, text) to authenticated;

-- For the team: who applied. Display name, username and an under-18 flag; nothing else.
create or replace function public.project_applicants(p_opportunity uuid)
returns table (id uuid, role_id uuid, role_title text, message text, status text,
               created_at timestamptz, decided_at timestamptz,
               display_name text, username text, is_under_18 boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.role_id, r.title, a.message, a.status, a.created_at, a.decided_at,
         p.display_name, p.username::text, coalesce(public.age_band_of(p.id), 'teen') <> 'adult'
  from project_applications a
  join profiles p on p.id = a.applicant_id
  left join project_roles r on r.id = a.role_id
  where a.opportunity_id = p_opportunity and public.can_manage_project(p_opportunity)
    and a.status <> 'withdrawn'
  order by (a.status = 'submitted') desc, a.created_at;
$$;
revoke execute on function public.project_applicants(uuid) from public, anon;
grant execute on function public.project_applicants(uuid) to authenticated;

-- For the applicant: their applications, and the team's next steps once accepted.
create or replace function public.my_project_applications()
returns table (id uuid, opportunity_id uuid, title text, role_title text, message text, status text,
               next_steps text, created_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.opportunity_id, o.title, r.title, a.message, a.status,
         case when a.status = 'accepted' then d.next_steps end,
         a.created_at, a.decided_at
  from project_applications a
  join opportunities o on o.id = a.opportunity_id
  left join project_roles r on r.id = a.role_id
  left join project_details d on d.opportunity_id = a.opportunity_id
  where auth.uid() is not null and a.applicant_id = auth.uid()
  order by a.created_at desc
  limit 200;
$$;
revoke execute on function public.my_project_applications() from public, anon;
grant execute on function public.my_project_applications() to authenticated;

-- The private next-steps text, for the team (to edit) and accepted applicants.
create or replace function public.project_next_steps(p_opportunity uuid)
returns text language sql stable security definer set search_path = public as $$
  select d.next_steps from project_details d
  where d.opportunity_id = p_opportunity and auth.uid() is not null
    and (public.can_manage_project(p_opportunity)
         or exists (select 1 from project_applications a where a.opportunity_id = p_opportunity
                    and a.applicant_id = auth.uid() and a.status = 'accepted'));
$$;
revoke execute on function public.project_next_steps(uuid) from public, anon;
grant execute on function public.project_next_steps(uuid) to authenticated;

-- Projects the current user runs (any status), for the "Your projects" list.
create or replace function public.my_projects()
returns table (id uuid, title text, status text, pending_applications bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, o.title, o.status,
         (select count(*) from project_applications a where a.opportunity_id = o.id and a.status = 'submitted'),
         o.created_at
  from opportunities o
  where auth.uid() is not null and o.type = 'project'
    and (o.created_by = auth.uid() or public.is_org_member(o.organisation_id))
  order by o.created_at desc
  limit 100;
$$;
revoke execute on function public.my_projects() from public, anon;
grant execute on function public.my_projects() to authenticated;

-- Data export (PDPA) gains projects -----------------------------------------------------------------
alter function public.export_my_data() rename to export_my_data_v5;
revoke execute on function public.export_my_data_v5() from public, anon, authenticated;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v5()
    || jsonb_build_object(
      'project_applications', (select coalesce(jsonb_agg(jsonb_build_object(
          'project', o.title, 'role', r.title, 'message', a.message, 'status', a.status,
          'created_at', a.created_at, 'decided_at', a.decided_at) order by a.created_at), '[]')
        from project_applications a join opportunities o on o.id = a.opportunity_id
        left join project_roles r on r.id = a.role_id
        where a.applicant_id = auth.uid()),
      'project_updates_written', (select coalesce(jsonb_agg(jsonb_build_object(
          'project', o.title, 'body', u.body, 'created_at', u.created_at) order by u.created_at), '[]')
        from project_updates u join opportunities o on o.id = u.opportunity_id
        where u.author_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
