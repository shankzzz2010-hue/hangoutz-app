-- Master overhaul, phase 1 (2026-12-18): photo licence columns.
-- Additive only. The licence is read from the credit line we already store ("Author, CC BY-SA 4.0,
-- via Wikimedia Commons"), so it can never disagree with the credit people see. Where the credit
-- names no recognised licence the column is null, and reports/photo_rights_unknown.csv lists it
-- for review: unknown rights are flagged, never assumed cleared.

create or replace function public.licence_from_credit(credit text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when credit is null then null
    when credit ~* '\mpublic domain\M' then 'Public domain'
    when credit ~* '\mCC0\M' then 'CC0'
    else (regexp_match(credit, '\m(CC BY(?:-SA|-ND|-NC|-NC-SA|-NC-ND)? [0-9]\.[0-9])\M'))[1]
  end
$$;
comment on function public.licence_from_credit(text) is
  'The licence named in a photo credit line (CC BY 4.0, CC BY-SA 3.0, CC0, Public domain), or null.';
grant execute on function public.licence_from_credit(text) to anon, authenticated, service_role;

alter table public.places
  add column if not exists photo_licence text
  generated always as (public.licence_from_credit(photo_credit)) stored;
alter table public.place_images
  add column if not exists licence text
  generated always as (public.licence_from_credit(credit)) stored;
alter table public.opportunities
  add column if not exists image_licence text
  generated always as (public.licence_from_credit(image_credit)) stored;

comment on column public.places.photo_licence is 'From photo_credit; null = not stated, needs review.';
comment on column public.place_images.licence is 'From credit; null = not stated, needs review.';
comment on column public.opportunities.image_licence is 'From image_credit; null = not stated.';

grant select (photo_licence) on public.places to anon, authenticated;
grant select (licence) on public.place_images to anon, authenticated;
grant select (image_licence) on public.opportunities to anon, authenticated;
grant select (photo_licence) on public.places to service_role;
grant select (licence) on public.place_images to service_role;
grant select (image_licence) on public.opportunities to service_role;
