-- Anyone signed in can add a place that is missing (founder request 2026-12-09, ADR-044).
-- The name comes from the user and the address and pin from OneMap (our map provider), never
-- from Google: Google's terms forbid storing its place data. Community places go live at once,
-- can be reported like any place, and are rate limited. Who added a place is kept in
-- place_additions, which the API cannot read.
alter table public.places add column source text not null default 'admin'
  check (source in ('admin', 'community'));
-- Who added a community place: for moderation only, never readable through the API.
create table public.place_additions (
  place_id uuid primary key references public.places on delete cascade,
  added_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index place_additions_by_idx on public.place_additions (added_by, created_at);
alter table public.place_additions enable row level security;
revoke all on public.place_additions from anon, authenticated;
grant select, insert, update, delete on public.place_additions to service_role;

create or replace function public.add_place(
  p_name text,
  p_category text,
  p_address text,
  p_postal_code text,
  p_lat double precision,
  p_lng double precision,
  p_area text,
  p_region text,
  p_price_band int
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  addr text := btrim(coalesce(p_address, ''));
  base text;
  s text;
  existing uuid;
  new_id uuid;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(nm) not between 2 and 80 then
    raise exception 'a place name must be 2 to 80 characters' using errcode = '22023';
  end if;
  if char_length(addr) not between 3 and 200 then
    raise exception 'pick the address from the list' using errcode = '22023';
  end if;
  if p_category not in ('cafe', 'hawker', 'restaurant', 'dessert', 'workshop', 'outdoor',
                        'museum', 'sport', 'shopping', 'event', 'other') then
    raise exception 'pick what kind of place it is' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null or p_lat not between 1.15 and 1.48
     or p_lng not between 103.59 and 104.1 then
    raise exception 'that location is not in Singapore' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_area, ''))) not between 2 and 40
     or p_region not in ('central', 'east', 'north', 'north-east', 'west') then
    raise exception 'that location is not in Singapore' using errcode = '22023';
  end if;
  if p_price_band is null or p_price_band not between 0 and 5 then
    raise exception 'pick a price range' using errcode = '22023';
  end if;
  if public.contains_profanity(nm) then
    raise exception 'that name has a word Hangoutz does not allow' using errcode = '22023';
  end if;
  -- Already here? Same name within about 150 m.
  select id into existing from places
  where lower(name) = lower(nm) and status = 'active'
    and abs(lat - p_lat) < 0.0015 and abs(lng - p_lng) < 0.0015
  limit 1;
  if existing is not null then return existing; end if;
  if (select count(*) from place_additions where added_by = me
      and created_at > now() - interval '1 day') >= 10 then
    raise exception 'that is 10 places today; try again tomorrow' using errcode = '54000';
  end if;

  base := trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g'));
  if base = '' then base := 'place'; end if;
  s := left(base, 60);
  while exists (select 1 from places where slug = s) loop
    s := left(base, 60) || '-' || substr(md5(random()::text), 1, 5);
  end loop;

  insert into places (name, slug, category, description, address, postal_code, area, region,
    lat, lng, price_band, status, source)
  values (nm, s, p_category, 'Added by the Hangoutz community.', addr,
    case when p_postal_code ~ '^\d{6}$' then p_postal_code end, btrim(p_area), p_region,
    p_lat, p_lng, p_price_band, 'active', 'community')
  returning id into new_id;
  insert into place_additions (place_id, added_by) values (new_id, me);
  return new_id;
end $$;
revoke execute on function public.add_place(text, text, text, text, double precision,
  double precision, text, text, int) from public, anon;
grant execute on function public.add_place(text, text, text, text, double precision,
  double precision, text, text, int) to authenticated, service_role;
