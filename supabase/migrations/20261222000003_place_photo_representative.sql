-- A representative photo shows the kind of place (an allotment garden, a fitness corner, a cafe),
-- not that exact place. The founder chose (2026-12-14) to give every curated place a photo; where
-- no photo of the exact place exists, the app shows a representative one, always labelled as such.
alter table public.places
  add column if not exists photo_representative boolean not null default false;
comment on column public.places.photo_representative is
  'True when the photo shows the kind of place, not this exact place; the app labels it "Representative photo".';
grant select (photo_representative) on public.places to anon, authenticated;
