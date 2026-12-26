-- Photos on events from the person who posted them, and "Added by @username" on every photo people
-- add (founder, 2026-12-26, ADR-079). Photos added before today keep "Added by someone on Hangoutz":
-- the people who added them were told their name would not show.

-- 1. The byline ---------------------------------------------------------------------------------------------
alter table public.place_images add column if not exists named boolean not null default false;

create or replace function public.photo_byline(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select 'Added by @' || username::text from profiles where id = p_user;
$$;
revoke execute on function public.photo_byline(uuid) from public, anon, authenticated;
grant execute on function public.photo_byline(uuid) to service_role;

create or replace function public.name_place_photo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'community' and new.uploaded_by is not null then
    new.named := true;
    new.credit := coalesce(public.photo_byline(new.uploaded_by), new.credit);
  end if;
  return new;
end $$;
revoke execute on function public.name_place_photo() from public, anon, authenticated;
drop trigger if exists place_images_byline on public.place_images;
create trigger place_images_byline before insert on public.place_images
  for each row execute function public.name_place_photo();

-- 2. A photo for a listing ----------------------------------------------------------------------------------
create table if not exists public.listing_photos (
  opportunity_id uuid primary key references public.opportunities on delete cascade,
  path text not null check (path ~ '^community/[0-9a-f-]{36}\.jpg$'),
  uploaded_by uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  checked_at timestamptz
);
create index if not exists listing_photos_uploader_idx on public.listing_photos (uploaded_by);
create table if not exists public.listing_photo_reports (
  opportunity_id uuid not null references public.listing_photos on delete cascade,
  reporter_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('sexual', 'violent', 'person', 'wrong', 'other')),
  created_at timestamptz not null default now(),
  primary key (opportunity_id, reporter_id)
);
alter table public.listing_photos enable row level security;
alter table public.listing_photo_reports enable row level security;
revoke all on public.listing_photos, public.listing_photo_reports from public, anon, authenticated;
grant all on public.listing_photos, public.listing_photo_reports to service_role;

create or replace function public.guard_opportunity_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_admin();
  member boolean := public.is_org_member(new.organisation_id)
    or (tg_op = 'INSERT' and new.organisation_id is not null
        and current_setting('hangoutz.org_unlocked', true) = new.organisation_id::text);
  -- And the columns the database works out by itself, which are still empty at this point.
  photo_columns text[] := array['image_path', 'image_credit', 'image_source_url', 'image_representative', 'updated_at']
    || array(select attname::text from pg_attribute
             where attrelid = 'public.opportunities'::regclass and attgenerated <> '');
begin
  if auth.uid() is null then
    return new;
  end if;
  -- set_listing_photo() below, for this one listing: only the picture and its byline may differ.
  if tg_op = 'UPDATE' and current_setting('hangoutz.listing_photo', true) = new.id::text
     and to_jsonb(new) - photo_columns = to_jsonb(old) - photo_columns then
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

-- The one way a listing's own picture changes outside the admin's editor. Null takes it down.
create or replace function public.set_listing_photo(p_listing uuid, p_path text, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('hangoutz.listing_photo', p_listing::text, true);
  update opportunities set
    image_path = p_path,
    image_credit = case when p_path is null then null else public.photo_byline(p_user) end,
    image_source_url = null,
    image_representative = false
  where id = p_listing;
  perform set_config('hangoutz.listing_photo', '', true);
end $$;
revoke execute on function public.set_listing_photo(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.set_listing_photo(uuid, text, uuid) to service_role;

create or replace function public.listing_photo_gone()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from opportunities where id = old.opportunity_id and image_path = old.path) then
    perform public.set_listing_photo(old.opportunity_id, null, null);
  end if;
  return null;
end $$;
revoke execute on function public.listing_photo_gone() from public, anon, authenticated;
drop trigger if exists listing_photos_gone on public.listing_photos;
create trigger listing_photos_gone after delete on public.listing_photos
  for each row execute function public.listing_photo_gone();

-- A new username moves with every photo that carries the old one.
create or replace function public.rename_photo_bylines()
returns trigger language plpgsql security definer set search_path = public as $$
declare l record;
begin
  update place_images set credit = public.photo_byline(new.id) where uploaded_by = new.id and named;
  for l in select p.opportunity_id, p.path from listing_photos p join opportunities o on o.id = p.opportunity_id
           where p.uploaded_by = new.id and o.image_path = p.path loop
    perform public.set_listing_photo(l.opportunity_id, l.path, new.id);
  end loop;
  return null;
end $$;
revoke execute on function public.rename_photo_bylines() from public, anon, authenticated;
drop trigger if exists profiles_photo_bylines on public.profiles;
create trigger profiles_photo_bylines after update of username on public.profiles
  for each row when (old.username is distinct from new.username) execute function public.rename_photo_bylines();

-- 20 files a day each (a photo is two: the picture and its small copy).
create or replace function public.may_upload_listing_photo()
returns boolean language sql volatile security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from profiles where id = auth.uid())
    and public.hit_rate_limit('listing-photo-file:' || auth.uid()::text, 20, 86400);
$$;
revoke execute on function public.may_upload_listing_photo() from public, anon;
grant execute on function public.may_upload_listing_photo() to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists listing_images_community_insert on storage.objects';
    execute 'drop policy if exists listing_images_community_select_own on storage.objects';
    execute 'drop policy if exists listing_images_community_delete_own on storage.objects';
    execute 'drop policy if exists listing_images_admin_select on storage.objects';
    execute $p$create policy listing_images_admin_select on storage.objects for select to authenticated
      using (bucket_id = 'listing-images' and public.is_admin())$p$;
    execute $p$create policy listing_images_community_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'listing-images' and name ~ '^(thumbs/)?community/[0-9a-f-]{36}\.jpg$'
                  and public.may_upload_listing_photo())$p$;
    execute $p$create policy listing_images_community_select_own on storage.objects for select to authenticated
      using (bucket_id = 'listing-images' and name ~ '^(thumbs/)?community/' and owner_id = auth.uid()::text)$p$;
    execute $p$create policy listing_images_community_delete_own on storage.objects for delete to authenticated
      using (bucket_id = 'listing-images' and name ~ '^(thumbs/)?community/' and owner_id = auth.uid()::text)$p$;
  end if;
end $$;

-- Yours to add to: you posted it, and it has no picture but one of yours. Says nothing to anyone else.
create or replace function public.my_listing_photo(p_listing uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when p.hidden_at is not null then 'waiting'
    when p.opportunity_id is not null then 'up'
    when o.image_path is null or o.image_representative then 'none'
  end
  from opportunities o left join listing_photos p on p.opportunity_id = o.id
  where o.id = p_listing and auth.uid() is not null and o.created_by = auth.uid()
    and o.status in ('pending', 'published');
$$;
revoke execute on function public.my_listing_photo(uuid) from public, anon;
grant execute on function public.my_listing_photo(uuid) to authenticated, service_role;

-- Returns the file it takes the place of, for the app to delete.
create or replace function public.add_listing_photo(p_listing uuid, p_path text, p_doubt boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean := true; was text;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_path is null or p_path !~ '^community/[0-9a-f-]{36}\.jpg$' then
    raise exception 'unknown photo' using errcode = '22023';
  end if;
  if public.my_listing_photo(p_listing) is null then
    raise exception 'only the person who posted it can add its photo' using errcode = '42501';
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'select exists (select 1 from storage.objects where bucket_id = ''listing-images'' and name = $1 and owner_id = $2)'
      into mine using p_path, me::text;
  end if;
  if not mine then raise exception 'unknown photo' using errcode = '22023'; end if;
  -- One an admin hid stays hidden: a new one goes in the same queue.
  select path into was from listing_photos where opportunity_id = p_listing;
  delete from listing_photos where opportunity_id = p_listing;
  insert into listing_photos (opportunity_id, path, uploaded_by, hidden_at)
    values (p_listing, p_path, me, case when p_doubt then now() end);
  if not p_doubt then perform public.set_listing_photo(p_listing, p_path, me); end if;
  return was;
end $$;
revoke execute on function public.add_listing_photo(uuid, text, boolean) from public, anon;
grant execute on function public.add_listing_photo(uuid, text, boolean) to authenticated, service_role;

create or replace function public.remove_listing_photo(p_listing uuid)
returns text language plpgsql security definer set search_path = public as $$
declare was text;
begin
  delete from listing_photos where opportunity_id = p_listing and uploaded_by = auth.uid() returning path into was;
  if was is null then raise exception 'photo not found' using errcode = 'P0002'; end if;
  return was;
end $$;
revoke execute on function public.remove_listing_photo(uuid) from public, anon;
grant execute on function public.remove_listing_photo(uuid) to authenticated, service_role;

-- Same rules as photos of places: the worst kinds go at the first report, anything else at the second.
create or replace function public.report_listing_photo(p_listing uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); img listing_photos;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_reason is null or p_reason not in ('sexual', 'violent', 'person', 'wrong', 'other') then
    raise exception 'say what is wrong with it' using errcode = '22023';
  end if;
  if not public.hit_rate_limit('photo-report:' || me::text, 20, 86400) then
    raise exception 'That is a lot of reports today. Try again tomorrow.' using errcode = 'P0001';
  end if;
  select * into img from listing_photos where opportunity_id = p_listing and hidden_at is null;
  if img.opportunity_id is null or not public.can_see_opportunity(p_listing) then return; end if;
  insert into listing_photo_reports (opportunity_id, reporter_id, reason) values (p_listing, me, p_reason)
    on conflict (opportunity_id, reporter_id) do update set reason = excluded.reason;
  if img.checked_at is null and (p_reason in ('sexual', 'violent')
       or (select count(*) from listing_photo_reports where opportunity_id = p_listing) >= 2) then
    update listing_photos set hidden_at = now() where opportunity_id = p_listing;
    perform public.set_listing_photo(p_listing, null, null);
  end if;
end $$;
revoke execute on function public.report_listing_photo(uuid, text) from public, anon;
grant execute on function public.report_listing_photo(uuid, text) to authenticated, service_role;

create or replace function public.admin_listing_photo_reports()
returns table (id uuid, title text, path text, hidden boolean, reasons text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.opportunity_id, o.title, p.path, p.hidden_at is not null,
         array(select distinct r.reason from listing_photo_reports r where r.opportunity_id = p.opportunity_id), p.created_at
  from listing_photos p join opportunities o on o.id = p.opportunity_id
  where public.is_admin() and p.checked_at is null
    and (p.hidden_at is not null or exists (select 1 from listing_photo_reports r where r.opportunity_id = p.opportunity_id))
  order by p.created_at limit 100;
$$;
revoke execute on function public.admin_listing_photo_reports() from public, anon;
grant execute on function public.admin_listing_photo_reports() to authenticated, service_role;

create or replace function public.admin_listing_photo_decide(p_listing uuid, p_keep boolean)
returns void language plpgsql security definer set search_path = public as $$
declare img listing_photos;
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not p_keep then delete from listing_photos where opportunity_id = p_listing; return; end if;
  update listing_photos set hidden_at = null, checked_at = now() where opportunity_id = p_listing returning * into img;
  if img.opportunity_id is not null then perform public.set_listing_photo(p_listing, img.path, img.uploaded_by); end if;
end $$;
revoke execute on function public.admin_listing_photo_decide(uuid, boolean) from public, anon;
grant execute on function public.admin_listing_photo_decide(uuid, boolean) to authenticated, service_role;

-- Every file a person added, for delete-account: storage does not go with the account by itself.
create or replace function public.photo_files_of(p_user uuid)
returns table (bucket text, path text) language sql stable security definer set search_path = public as $$
  select 'place-photos', storage_path from place_images where uploaded_by = p_user
  union all select 'listing-images', path from listing_photos where uploaded_by = p_user;
$$;
revoke execute on function public.photo_files_of(uuid) from public, anon, authenticated;
grant execute on function public.photo_files_of(uuid) to service_role;

alter function public.export_my_data() rename to export_my_data_v17;
revoke execute on function public.export_my_data_v17() from public, anon, authenticated;
grant execute on function public.export_my_data_v17() to service_role;
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.export_my_data_v17() || jsonb_build_object(
    'event_photos', (select coalesce(jsonb_agg(jsonb_build_object('event', o.title, 'file', p.path,
         'on', p.created_at::date) order by p.created_at), '[]')
       from listing_photos p join opportunities o on o.id = p.opportunity_id where p.uploaded_by = auth.uid()),
    'event_photo_reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason,
         'on', r.created_at::date) order by r.created_at), '[]')
       from listing_photo_reports r where r.reporter_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;

-- 3. A way to write to us, signed in or not (ADR-079) --------------------------------------------------------
-- Singapore's privacy, online-safety and copyright rules all need one that anybody can use, including
-- someone who has no account. Only admins read it; a dealt-with message goes after a year.
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  about text not null check (about in ('privacy', 'harm', 'copyright', 'other')),
  body text not null check (char_length(btrim(body)) between 10 and 4000),
  reply_to text not null check (char_length(reply_to) <= 200 and reply_to ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  link text check (link is null or char_length(link) <= 500),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from public, anon, authenticated;
grant all on public.contact_messages to service_role;
create index if not exists contact_messages_open_idx on public.contact_messages (created_at) where done_at is null;

create or replace function public.send_contact_message(p_about text, p_body text, p_reply_to text, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  -- Counted, never kept with the message: a one-way code that changes every day.
  who text := md5(coalesce(auth.uid()::text,
    nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', 'unknown') || current_date::text);
begin
  if not public.hit_rate_limit('contact:' || who, 5, 86400) or not public.hit_rate_limit('contact:all', 300, 86400) then
    raise exception 'That is a lot of messages today. Try again tomorrow.' using errcode = 'P0001';
  end if;
  insert into contact_messages (about, body, reply_to, link)
    values (p_about, btrim(p_body), btrim(p_reply_to), nullif(btrim(p_link), ''));
end $$;
revoke execute on function public.send_contact_message(text, text, text, text) from public;
grant execute on function public.send_contact_message(text, text, text, text) to anon, authenticated, service_role;

create or replace function public.admin_contact_messages()
returns table (id uuid, about text, body text, reply_to text, link text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.about, m.body, m.reply_to, m.link, m.created_at from contact_messages m
  where public.is_admin() and m.done_at is null
  -- Harm first: those have a clock on them.
  order by m.about <> 'harm', m.created_at limit 100;
$$;
revoke execute on function public.admin_contact_messages() from public, anon;
grant execute on function public.admin_contact_messages() to authenticated, service_role;

create or replace function public.admin_contact_done(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update contact_messages set done_at = now() where id = p_id;
  delete from contact_messages where done_at < now() - interval '1 year';
end $$;
revoke execute on function public.admin_contact_done(uuid) from public, anon;
grant execute on function public.admin_contact_done(uuid) to authenticated, service_role;
