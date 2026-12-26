-- Friends-only activities (founder request, 2026-12-08: "anybody can add activities, private
-- for friends or public for anyone").
--
--   * audience 'public' (default): as before, waits for the moderation team, then anyone sees it.
--   * audience 'friends': live at once, but only you and your accepted friends can see it. Never
--     for an organisation, never a sample, never linked to an organisation, so it cannot reach
--     an organisation page or a public count. Friendships are mutual and blocking ends them, so
--     a stranger never sees it. Still profanity-checked and rate-limited like every submission.
--   * The audience cannot be changed afterwards by its author: a public version is a new
--     submission, so nothing skips review.

alter table public.opportunities
  add column audience text not null default 'public' check (audience in ('public', 'friends')),
  add constraint opportunities_friends_only_community check (
    audience = 'public' or (source_type = 'community' and organisation_id is null and not is_sample));

grant select (audience) on public.opportunities to anon, authenticated;

-- Whether the caller may see a listing with this audience and author.
create or replace function public.listing_audience_ok(p_audience text, p_author uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_audience = 'public'
    or (auth.uid() is not null and p_author is not null
        and (p_author = auth.uid() or public.are_friends(auth.uid(), p_author)));
$$;
revoke execute on function public.listing_audience_ok(text, uuid) from public;
grant execute on function public.listing_audience_ok(text, uuid) to anon, authenticated, service_role;

drop policy opportunities_select on public.opportunities;
create policy opportunities_select on public.opportunities for select to anon, authenticated
  using ((status in ('published', 'cancelled', 'archived') and public.listing_audience_ok(audience, created_by))
         or (auth.uid() is not null and created_by = auth.uid())
         or public.is_org_member(organisation_id)
         or public.is_admin());

create or replace function public.can_see_opportunity(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from opportunities o
    where o.id = p_id
      and ((o.status in ('published', 'cancelled', 'archived')
            and public.listing_audience_ok(o.audience, o.created_by))
           or (auth.uid() is not null and o.created_by = auth.uid())
           or public.is_org_member(o.organisation_id)
           or public.is_admin()));
$$;

-- Authors edit and remove their own friends-only listings.
drop policy opportunities_update on public.opportunities;
create policy opportunities_update on public.opportunities for update to authenticated
  using (public.is_admin()
         or (created_by = auth.uid() and (status = 'pending' or audience = 'friends'))
         or public.is_org_member(organisation_id))
  with check (true);
drop policy opportunities_delete on public.opportunities;
create policy opportunities_delete on public.opportunities for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and (status = 'pending' or audience = 'friends')));

create or replace function public.guard_opportunity_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_admin();
  member boolean := public.is_org_member(new.organisation_id);
begin
  -- No user: seed scripts, migrations and the service role. anon has no write grants, so
  -- every request from the app carries a user and goes through the checks below.
  if auth.uid() is null then
    return new;
  end if;
  if admin then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
      new.published_at := now();
    end if;
    return new;
  end if;

  if new.source_type = 'admin' then
    raise exception 'only admins can add admin-curated listings' using errcode = '42501';
  end if;
  if new.source_type = 'organiser' and not member then
    raise exception 'only members of an organisation can list for it' using errcode = '42501';
  end if;
  if new.organisation_id is not null and not member then
    raise exception 'only members of an organisation can list for it' using errcode = '42501';
  end if;
  if new.is_sample then
    raise exception 'only admins can add sample listings' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.verified_at is not null or new.published_at is not null then
      raise exception 'that field is managed by the moderation team' using errcode = '42501';
    end if;
    new.created_by := auth.uid();
    new.rejection_reason := null;
    if new.audience = 'friends' then
      -- Only your friends see it, so it goes live straight away.
      if new.status not in ('pending', 'published') then
        raise exception 'new listings start pending or live' using errcode = '42501';
      end if;
      new.status := 'published';
      new.published_at := now();
      return new;
    end if;
    if new.status <> 'pending' then
      raise exception 'new listings wait for review' using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE by a non-admin.
  if new.verified_at is distinct from old.verified_at or new.published_at is distinct from old.published_at
     or new.created_by is distinct from old.created_by or new.rejection_reason is distinct from old.rejection_reason
     or new.is_sample is distinct from old.is_sample then
    raise exception 'that field is managed by the moderation team' using errcode = '42501';
  end if;
  if new.audience is distinct from old.audience then
    raise exception 'who can see a listing is set when it is added; add it again to change it'
      using errcode = '42501';
  end if;
  if old.audience = 'friends' and old.created_by = auth.uid() then
    if new.status not in ('published', 'cancelled') then
      raise exception 'a friends-only listing is live or cancelled' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'pending' then
    if new.status <> 'pending' then
      raise exception 'listings are published by the moderation team' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'published' and new.status in ('cancelled', 'archived') and member
     and (new.title, new.description, new.starts_at, new.ends_at, new.external_registration_url)
         is not distinct from (old.title, old.description, old.starts_at, old.ends_at, old.external_registration_url) then
    return new;
  end if;
  raise exception 'published listings are edited through the moderation team' using errcode = '42501';
end;
$$;

-- A friends-only listing never appears on an organisation's page or in its counts.
create or replace function public.reject_friends_only_org_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from opportunities where id = new.opportunity_id and audience = 'friends') then
    raise exception 'friends-only listings cannot be linked to an organisation' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.reject_friends_only_org_link() from public, anon, authenticated;
create trigger opportunity_organisations_public_only before insert or update on public.opportunity_organisations
  for each row execute function public.reject_friends_only_org_link();
