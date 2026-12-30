-- Corrected pins for open places (ADR-095). Every correction keeps what it replaced, so it can be
-- undone, and a later data release that repeats the same wrong pin does not bring it back.
create table if not exists public.open_place_moves (
  id bigint generated always as identity primary key,
  open_place_id text not null,
  was_lat double precision not null, was_lng double precision not null,
  was_address text, was_postal text,
  lat double precision not null check (lat between 1.15 and 1.48),
  lng double precision not null check (lng between 103.6 and 104.1),
  address text, postal_code text,
  why text not null check (why in ('onemap', 'website', 'two_sources', 'checked')),
  source text check (source is null or char_length(source) <= 300),
  moved_at timestamptz not null default now(),
  undone_at timestamptz
);
create index if not exists open_place_moves_place_idx on public.open_place_moves (open_place_id, id desc);
alter table public.open_place_moves enable row level security;
revoke all on public.open_place_moves from public, anon, authenticated;
grant all on public.open_place_moves to service_role;

-- p_was_*: the pin the evidence was about. If it has changed since, nothing happens.
create or replace function public.move_open_place(p_id text, p_was_lat double precision, p_was_lng double precision,
  p_lat double precision, p_lng double precision, p_why text, p_source text default null,
  p_address text default null, p_postal text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare o open_places; a text; r text;
begin
  select * into o from open_places where id = p_id for update;
  if not found or abs(o.lat - p_was_lat) > 0.00002 or abs(o.lng - p_was_lng) > 0.00002 then return false; end if;
  insert into open_place_moves (open_place_id, was_lat, was_lng, was_address, was_postal, lat, lng, address, postal_code, why, source)
  values (p_id, o.lat, o.lng, o.address, o.postal_code, p_lat, p_lng, p_address, p_postal, p_why, p_source);
  update open_places set lat = p_lat, lng = p_lng, address = coalesce(p_address, address), postal_code = coalesce(p_postal, postal_code)
    where id = p_id;
  -- One somebody hearted or planned has its own copy under the same id. Its station follows by trigger.
  if p_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select area, region into a, r from places where id <> p_id::uuid and source is distinct from 'overture'
      order by power(lat - p_lat, 2) + power(lng - p_lng, 2) limit 1;
    update places set lat = p_lat, lng = p_lng, address = coalesce(p_address, address), postal_code = coalesce(p_postal, postal_code),
      area = coalesce(a, area), region = coalesce(r, region)
      where id = p_id::uuid and source = 'overture';
  end if;
  return true;
end $$;
revoke execute on function public.move_open_place(text, double precision, double precision, double precision, double precision, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.move_open_place(text, double precision, double precision, double precision, double precision, text, text, text, text)
  to service_role;

-- A new release that says the same wrong thing again keeps our correction; one that says something new wins.
create or replace function public.keep_open_place_move() returns trigger
language plpgsql security definer set search_path = public as $$
declare m open_place_moves;
begin
  select * into m from open_place_moves where open_place_id = new.id and undone_at is null order by id desc limit 1;
  if found and ((abs(new.lat - m.was_lat) < 0.00002 and abs(new.lng - m.was_lng) < 0.00002)
                or lower(new.address) = lower(m.was_address))
     and new.release is distinct from (case when tg_op = 'UPDATE' then old.release end) then
    new.lat := m.lat; new.lng := m.lng;
    new.address := coalesce(m.address, new.address); new.postal_code := coalesce(m.postal_code, new.postal_code);
  end if;
  return new;
end $$;
revoke execute on function public.keep_open_place_move() from public, anon, authenticated;
grant execute on function public.keep_open_place_move() to service_role;
drop trigger if exists keep_open_place_move on public.open_places;
create trigger keep_open_place_move before insert or update of release on public.open_places
  for each row execute function public.keep_open_place_move();
