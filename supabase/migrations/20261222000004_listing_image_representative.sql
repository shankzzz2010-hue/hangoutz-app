-- A representative listing photo shows the kind of event (a dragon boat race, a book fair), not
-- this event or its venue. The founder chose (2026-12-14) to give every listing a photo; where no
-- freely licensed photo of the event or its venue exists, the app shows a representative one,
-- always labelled as such (ADR-046 addendum).
alter table public.opportunities
  add column if not exists image_representative boolean not null default false;
comment on column public.opportunities.image_representative is
  'True when the photo shows the kind of event, not this event or its venue; the app labels it "Representative photo".';
grant select (image_representative) on public.opportunities to anon, authenticated;
