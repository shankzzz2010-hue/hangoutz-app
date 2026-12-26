-- Place photos from freely licensed sources (Wikimedia Commons) need a link back to the file's
-- page, where its author and licence are recorded. photo_credit holds "Author, licence, source".
-- Table-level grants on places (20261218000001) already cover the new column.
alter table public.places
  add column if not exists photo_source_url text
    check (photo_source_url is null or (photo_source_url ~ '^https://' and char_length(photo_source_url) <= 500));

comment on column public.places.photo_source_url is
  'Where the photo comes from (its Wikimedia Commons file page), shown as a link with photo_credit.';
