-- Row Level Security on every table (spec section 7.1). Plain-English version: docs/database.md.
-- Supabase grants table privileges to anon/authenticated by default; these policies are what
-- actually decide access. Anything not allowed here is denied.

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.mrt_stations enable row level security;
alter table public.places enable row level security;
alter table public.hearts enable row level security;
alter table public.visits enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.plans enable row level security;
alter table public.plan_invitees enable row level security;
alter table public.plan_options enable row level security;
alter table public.plan_voters enable row level security;
alter table public.votes enable row level security;
alter table public.guest_hearts enable row level security;
alter table public.reports enable row level security;
alter table public.admins enable row level security;
alter table public.events enable row level security;
alter table public.rate_limits enable row level security;

-- profiles ------------------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (public.can_see_profile(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Username and age confirmation are set once; display name, avatar and privacy can change.
revoke update on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, hearts_visibility) on public.profiles to authenticated;

-- friendships ---------------------------------------------------------------------------------
create policy friendships_select on public.friendships for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy friendships_insert on public.friendships for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and not public.is_blocked_between(requester_id, addressee_id)
  );
-- The addressee accepts. (Decline and remove are deletes.)
create policy friendships_accept on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid() and status = 'accepted');
-- Either side can remove a friendship or request; only the blocker can lift a block.
create policy friendships_delete on public.friendships for delete to authenticated
  using (
    (status <> 'blocked' and (requester_id = auth.uid() or addressee_id = auth.uid()))
    or (status = 'blocked' and requester_id = auth.uid())
  );
revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

-- mrt_stations and places ---------------------------------------------------------------------
create policy mrt_select on public.mrt_stations for select to anon, authenticated using (true);
create policy mrt_admin on public.mrt_stations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy places_select on public.places for select to anon, authenticated
  using (status = 'active' or public.is_admin());
create policy places_admin_insert on public.places for insert to authenticated
  with check (public.is_admin());
create policy places_admin_update on public.places for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy places_admin_delete on public.places for delete to authenticated
  using (public.is_admin());

-- hearts and visits ---------------------------------------------------------------------------
create policy hearts_select on public.hearts for select to authenticated
  using (public.can_see_activity_of(user_id));
create policy hearts_insert on public.hearts for insert to authenticated
  with check (user_id = auth.uid());
create policy hearts_delete on public.hearts for delete to authenticated
  using (user_id = auth.uid());

create policy visits_select on public.visits for select to authenticated
  using (public.can_see_activity_of(user_id));
create policy visits_insert on public.visits for insert to authenticated
  with check (user_id = auth.uid());
create policy visits_update on public.visits for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy visits_delete on public.visits for delete to authenticated
  using (user_id = auth.uid());

-- groups --------------------------------------------------------------------------------------
create policy groups_select on public.groups for select to authenticated
  using (public.is_group_member(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (owner_id = auth.uid());
create policy groups_update on public.groups for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy groups_delete on public.groups for delete to authenticated
  using (owner_id = auth.uid());

create policy group_members_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
-- The owner adds members, and only their friends.
create policy group_members_insert on public.group_members for insert to authenticated
  with check (public.is_group_owner(group_id) and public.are_friends(auth.uid(), user_id));
-- The owner removes anyone; members can leave.
create policy group_members_delete on public.group_members for delete to authenticated
  using (public.is_group_owner(group_id) or user_id = auth.uid());

-- plans ---------------------------------------------------------------------------------------
-- No anon access at all: guests read a plan only through get_plan_public (edge function).
create policy plans_select on public.plans for select to authenticated
  using (public.is_plan_participant(id));
-- Plans are created by create_plan() (generates the share code). Creators may edit a few
-- fields directly; status changes go through lock_plan() / cancel_plan().
create policy plans_update on public.plans for update to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());
revoke insert, update, delete on public.plans from anon, authenticated;
grant update (title, starts_at, vote_deadline) on public.plans to authenticated;

create policy plan_invitees_select on public.plan_invitees for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_invitees_delete on public.plan_invitees for delete to authenticated
  using (public.is_plan_creator(plan_id) or user_id = auth.uid());

create policy plan_options_select on public.plan_options for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy plan_options_insert on public.plan_options for insert to authenticated
  with check (
    public.is_plan_creator(plan_id)
    and exists (select 1 from public.plans where id = plan_id and status = 'voting')
    and exists (select 1 from public.places where id = place_id and status = 'active')
  );
create policy plan_options_delete on public.plan_options for delete to authenticated
  using (
    public.is_plan_creator(plan_id)
    and exists (select 1 from public.plans where id = plan_id and status = 'voting')
  );

-- Voters and votes: readable by participants (live tally). Written only by cast_vote_* RPCs.
create policy plan_voters_select on public.plan_voters for select to authenticated
  using (public.is_plan_participant(plan_id));
create policy votes_select on public.votes for select to authenticated
  using (public.is_plan_participant(plan_id));
revoke insert, update, delete on public.plan_voters, public.votes from anon, authenticated;

-- guest_hearts, rate_limits: service role only (no policies = no access for anyone else).
revoke all on public.guest_hearts, public.rate_limits from anon, authenticated;

-- reports -------------------------------------------------------------------------------------
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and resolved = false);
create policy reports_admin_select on public.reports for select to authenticated
  using (public.is_admin());
create policy reports_admin_update on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- admins and events: admins read; nobody writes through the API.
create policy admins_select on public.admins for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.admins from anon, authenticated;
create policy events_admin_select on public.events for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.events from anon, authenticated;
