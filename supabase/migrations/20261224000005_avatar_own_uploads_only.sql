-- Profile pictures: only the owner's own uploads (avatars/<id>/<file>) or none.
-- The older rule also let any outside address through, which could reveal when a profile was
-- viewed (the image host sees the request). Default pictures are bundled in the app and stored
-- as null, so nothing legitimate is lost. Checked on production 2026-12-18: no profile held an
-- outside address.
alter table public.profiles drop constraint if exists profiles_avatar_path_check;
alter table public.profiles add constraint profiles_avatar_path_check check (
  avatar_url is null
  or avatar_url ~ ('^avatars/' || id::text || '/[A-Za-z0-9._-]+$')
);
