-- Photos for open-data places. Linked, not stored: Wikimedia permits hotlinking its thumbnails
-- with attribution, so this costs no Storage. Curated places keep using place_images.
create table if not exists public.open_place_photos (
  open_place_id text not null references public.open_places on delete cascade,
  photo_url text not null check (photo_url ~ '^https://(thumb|upload)\.wikimedia\.org/'),
  thumb_url text not null check (thumb_url ~ '^https://(thumb|upload)\.wikimedia\.org/'),
  photo_source text not null check (photo_source ~ '^https://commons\.wikimedia\.org/'),
  photo_attribution text not null check (char_length(photo_attribution) between 3 and 300),
  photo_license text not null check (photo_license ~ '^(CC0|Public domain|CC BY(-SA)? [0-9]\.[0-9])$'),
  photo_verified boolean not null default false,
  is_primary boolean not null default true,
  photo_updated_at timestamptz not null default now(),
  primary key (open_place_id, photo_url)
);
create unique index if not exists open_place_photos_primary
  on public.open_place_photos (open_place_id) where is_primary;
alter table public.open_place_photos enable row level security;
revoke all on public.open_place_photos from public, anon, authenticated;
grant select on public.open_place_photos to anon, authenticated;
grant all on public.open_place_photos to service_role;
create policy open_place_photos_read on public.open_place_photos
  for select to anon, authenticated using (photo_verified);
