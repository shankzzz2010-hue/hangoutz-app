-- Adding photos without a release (ADR-076). Photos wait in photo_queue: ones somebody looked at, and
-- ones the weekly search is certain about. photo-import copies them into our storage and links them.
create table public.photo_queue (
  id uuid primary key default gen_random_uuid(),
  place_id uuid references public.places on delete cascade,
  opportunity_id uuid references public.opportunities on delete cascade,
  url text not null check (url ~ '^https://((upload|thumb)\.wikimedia\.org|live\.staticflickr\.com)/'),
  thumb_url text not null check (thumb_url ~ '^https://((upload|thumb)\.wikimedia\.org|live\.staticflickr\.com)/'),
  path text not null unique check (path ~ '^commons/[a-z0-9-]{1,150}\.(jpg|png)$'),
  credit text not null check (char_length(credit) between 5 and 300),
  source_url text not null check (source_url ~ '^https://(commons\.wikimedia\.org|www\.flickr\.com)/'
    and char_length(source_url) <= 500),
  is_primary boolean not null default false,
  tries int not null default 0,
  taken_at timestamptz,
  done_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  check ((place_id is null) <> (opportunity_id is null))
);
comment on table public.photo_queue is
  'Photos somebody has looked at and approved, waiting to be copied into storage by photo-import.';
create index photo_queue_waiting on public.photo_queue (created_at) where done_at is null;
create index photo_queue_place on public.photo_queue (place_id);
create index photo_queue_opportunity on public.photo_queue (opportunity_id);
alter table public.photo_queue enable row level security;
revoke all on public.photo_queue from public, anon, authenticated;
grant all on public.photo_queue to service_role;

-- When each place was last searched for.
create table public.photo_checks (
  place_id uuid primary key references public.places on delete cascade,
  checked_at timestamptz not null default now()
);
comment on table public.photo_checks is 'When the weekly photo search last looked for each place.';
alter table public.photo_checks enable row level security;
revoke all on public.photo_checks from public, anon, authenticated;
grant all on public.photo_checks to service_role;

-- For the SQL editor and photo-import only. Returns false when that photo is already
-- there. A place's or event's first photo of itself becomes its main one.
create or replace function public.queue_photo(
  p_kind text, p_slug text, p_url text, p_thumb text, p_credit text, p_source text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  pid uuid; oid uuid; main boolean; ext text := case when p_url ~* '\.png$' then 'png' else 'jpg' end;
begin
  if p_kind = 'place' then
    select id into strict pid from places where slug = p_slug;
    if exists (select 1 from place_images where place_id = pid and source_url = p_source and not representative)
      then return false; end if;
    main := not exists (select 1 from place_images where place_id = pid and not representative)
      and not exists (select 1 from photo_queue where place_id = pid and is_primary and error is null);
  elsif p_kind = 'event' then
    select id into strict oid from opportunities where slug = p_slug;
    main := true;
  else raise exception 'place or event' using errcode = '22023';
  end if;
  insert into photo_queue (place_id, opportunity_id, url, thumb_url, path, credit, source_url, is_primary)
    values (pid, oid, p_url, p_thumb,
      format('commons/%s-%s.%s', left(p_slug, 100), left(md5(p_source), 8), ext), p_credit, p_source, main)
    on conflict (path) do nothing;
  return found;
end $$;

create or replace function public.photo_queue_take(p_limit int)
returns table (id uuid, bucket text, path text, url text, thumb_url text)
language sql security definer set search_path = public as $$
  update photo_queue q set taken_at = now(), tries = q.tries + 1
  where q.id in (
    select w.id from photo_queue w
    where w.done_at is null and w.tries < 3 and (w.taken_at is null or w.taken_at < now() - interval '5 minutes')
    order by w.created_at limit least(greatest(p_limit, 1), 20) for update skip locked)
  returning q.id, case when q.place_id is null then 'listing-images' else 'place-photos' end,
    q.path, q.url, q.thumb_url;
$$;

create or replace function public.photo_queue_done(p_id uuid, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare q photo_queue;
begin
  update photo_queue set error = p_error, done_at = case when p_error is null then now() end
    where id = p_id and done_at is null returning * into q;
  if not found or p_error is not null then return; end if;
  if q.place_id is not null then
    insert into place_images (place_id, storage_path, is_primary, display_order, credit, source_url, representative, source)
      values (q.place_id, q.path,
        q.is_primary or not exists (select 1 from place_images where place_id = q.place_id and is_primary and not representative),
        least(99, (select coalesce(max(display_order), 0) + 1 from place_images where place_id = q.place_id)),
        q.credit, q.source_url, false,
        case when q.source_url like 'https://commons.%' then 'commons' else 'other' end)
      on conflict (place_id, storage_path) do nothing;
  else
    update opportunities set image_path = q.path, image_credit = q.credit,
      image_source_url = q.source_url, image_representative = false where id = q.opportunity_id;
  end if;
end $$;

-- Places to search for: fewer than three photos of their own, every week while there is none and
-- every month after that.
create or replace view public.photo_search_due with (security_invoker = true) as
  select p.id, p.slug, p.name, p.lat, p.lng, n.have, c.checked_at
  from public.places p
  left join public.photo_checks c on c.place_id = p.id
  cross join lateral (
    select (select count(*) from public.place_images i where i.place_id = p.id and not i.representative)
      + (select count(*) from public.photo_queue w where w.place_id = p.id and w.done_at is null and w.tries < 3) as have
  ) n
  where p.status = 'active' and p.lat is not null and p.lng is not null and p.name not like 'SAMPLE%'
    and n.have < 3
    -- Free storage is 1 GB: about 1,500 photos leaves plenty of room.
    and (select count(*) from public.place_images) < 1500
    and (c.checked_at is null or c.checked_at < now() - case when n.have = 0 then interval '7 days' else interval '30 days' end);
revoke all on public.photo_search_due from public, anon, authenticated;
grant select on public.photo_search_due to service_role;

create or replace function public.photo_search_take(p_limit int)
returns table (slug text, name text, lat double precision, lng double precision, wanted int)
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  -- One search at a time.
  if not pg_try_advisory_xact_lock(hashtext('photo_search')) then return; end if;
  for d in select * from photo_search_due order by checked_at nulls first, photo_search_due.slug
    limit least(greatest(p_limit, 1), 20)
  loop
    insert into photo_checks (place_id) values (d.id)
      on conflict (place_id) do update set checked_at = now();
    slug := d.slug; name := d.name; lat := d.lat; lng := d.lng; wanted := 3 - d.have;
    return next;
  end loop;
end $$;

-- Starts photo-import when there is something to copy or to search for; costs nothing otherwise.
create or replace function public.photo_import_start()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from photo_queue where done_at is null and tries < 3)
    and not exists (select 1 from photo_search_due) then return false; end if;
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    execute 'select net.http_post(url := $1, body := $2)'
      using 'https://zoperlheeybkwkvmbncj.supabase.co/functions/v1/photo-import', '{}'::jsonb;
  end if;
  return true;
end $$;

revoke all on function public.queue_photo(text, text, text, text, text, text),
  public.photo_queue_take(int), public.photo_queue_done(uuid, text), public.photo_search_take(int),
  public.photo_import_start()
  from public, anon, authenticated;
grant execute on function public.queue_photo(text, text, text, text, text, text),
  public.photo_queue_take(int), public.photo_queue_done(uuid, text), public.photo_search_take(int),
  public.photo_import_start()
  to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('photo-import', '*/10 * * * *', 'select public.photo_import_start()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;
