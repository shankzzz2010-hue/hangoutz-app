-- Where a listing's photo comes from (its Wikimedia Commons file page), shown as a link with
-- image_credit, the same as places.photo_source_url (ADR-046).
alter table public.opportunities
  add column if not exists image_source_url text
    check (image_source_url is null or (image_source_url ~ '^https://' and char_length(image_source_url) <= 500));
comment on column public.opportunities.image_source_url is
  'Where the photo comes from (its Wikimedia Commons file page), shown as a link with image_credit.';
grant select (image_source_url) on public.opportunities to anon, authenticated;
