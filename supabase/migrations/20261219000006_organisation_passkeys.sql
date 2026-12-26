-- Organisation passkeys (founder request, 2026-12-08: "organisational activities are different,
-- a passkey is required to add one").
--
-- Each organisation can have a passkey, set by an admin and stored only as a bcrypt hash in a
-- table the API cannot read. To post an activity for an organisation, anyone who is not an admin
-- (members included) first calls unlock_organisation_posting(org, passkey). A correct passkey
-- gives a single-use unlock that lasts 10 minutes; the insert consumes it. Organisation listings
-- still wait for review like every public listing. Wrong guesses are limited to 5 an hour per
-- person. An organisation without a passkey cannot be posted for, except by admins.

create table public.organisation_passkeys (
  organisation_id uuid primary key references public.organisations on delete cascade,
  hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.organisation_passkeys enable row level security; -- no policies: API cannot read
revoke all on public.organisation_passkeys from anon, authenticated;

create table public.organisation_unlocks (
  user_id uuid not null references public.profiles on delete cascade,
  organisation_id uuid not null references public.organisations on delete cascade,
  expires_at timestamptz not null,
  primary key (user_id, organisation_id)
);
alter table public.organisation_unlocks enable row level security;
revoke all on public.organisation_unlocks from anon, authenticated;

create table public.organisation_passkey_attempts (
  user_id uuid not null references public.profiles on delete cascade,
  organisation_id uuid not null references public.organisations on delete cascade,
  at timestamptz not null default now()
);
create index organisation_passkey_attempts_user_idx on public.organisation_passkey_attempts (user_id, at);
alter table public.organisation_passkey_attempts enable row level security;
revoke all on public.organisation_passkey_attempts from anon, authenticated;

grant all on public.organisation_passkeys, public.organisation_unlocks,
  public.organisation_passkey_attempts to service_role;

-- Admins set or clear an organisation's passkey (8 to 64 characters).
create or replace function public.admin_set_organisation_passkey(p_org uuid, p_passkey text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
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

-- Whether an organisation takes posts at all (it has a passkey). Readable by anyone signed in.
create or replace function public.organisation_has_passkey(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from organisation_passkeys where organisation_id = p_org);
$$;
revoke execute on function public.organisation_has_passkey(uuid) from public, anon;
grant execute on function public.organisation_has_passkey(uuid) to authenticated, service_role;

-- Check a passkey. True and a 10-minute single-use unlock when right; false when wrong.
create or replace function public.unlock_organisation_posting(p_org uuid, p_passkey text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  h text;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if (select count(*) from organisation_passkey_attempts
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 5 then
    raise exception 'too many wrong passkeys; try again in an hour' using errcode = '54000';
  end if;
  select k.hash into h from organisation_passkeys k
    join organisations g on g.id = k.organisation_id
    where k.organisation_id = p_org and g.status = 'published';
  if h is null or p_passkey is null or extensions.crypt(p_passkey, h) <> h then
    insert into organisation_passkey_attempts (user_id, organisation_id)
    select auth.uid(), p_org where exists (select 1 from organisations where id = p_org);
    return false;
  end if;
  insert into organisation_unlocks (user_id, organisation_id, expires_at)
  values (auth.uid(), p_org, now() + interval '10 minutes')
  on conflict (user_id, organisation_id) do update set expires_at = excluded.expires_at;
  return true;
end;
$$;
revoke execute on function public.unlock_organisation_posting(uuid, text) from public, anon;
grant execute on function public.unlock_organisation_posting(uuid, text) to authenticated, service_role;

-- Posting for an organisation needs a fresh unlock (consumed here). Runs before the main guard
-- (triggers fire in name order: "opportunities_a_..." before "opportunities_guard").
create or replace function public.require_organisation_unlock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() or new.organisation_id is null then
    return new;
  end if;
  delete from organisation_unlocks
    where user_id = auth.uid() and organisation_id = new.organisation_id and expires_at > now();
  if not found then
    raise exception 'enter the organisation''s passkey to post for it' using errcode = '42501';
  end if;
  -- The passkey stands in for membership for this one listing.
  perform set_config('hangoutz.org_unlocked', new.organisation_id::text, true);
  return new;
end;
$$;
revoke execute on function public.require_organisation_unlock() from public, anon, authenticated;
create trigger opportunities_a_org_passkey before insert on public.opportunities
  for each row execute function public.require_organisation_unlock();

-- The main guard: an unlocked organisation counts as membership for the insert.
create or replace function public.guard_opportunity_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_admin();
  member boolean := public.is_org_member(new.organisation_id)
    or (tg_op = 'INSERT' and new.organisation_id is not null
        and current_setting('hangoutz.org_unlocked', true) = new.organisation_id::text);
begin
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
    perform set_config('hangoutz.org_unlocked', '', true);
    if new.verified_at is not null or new.published_at is not null then
      raise exception 'that field is managed by the moderation team' using errcode = '42501';
    end if;
    new.created_by := auth.uid();
    new.rejection_reason := null;
    if new.audience = 'friends' then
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

  if new.verified_at is distinct from old.verified_at or new.published_at is distinct from old.published_at
     or new.created_by is distinct from old.created_by or new.rejection_reason is distinct from old.rejection_reason
     or new.is_sample is distinct from old.is_sample then
    raise exception 'that field is managed by the moderation team' using errcode = '42501';
  end if;
  if new.audience is distinct from old.audience then
    raise exception 'who can see a listing is set when it is added; add it again to change it'
      using errcode = '42501';
  end if;
  if new.organisation_id is distinct from old.organisation_id and not public.is_org_member(new.organisation_id)
     and new.organisation_id is not null then
    raise exception 'only members of an organisation can list for it' using errcode = '42501';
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
