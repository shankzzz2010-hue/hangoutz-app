-- Three organisations the founder asked to list (2026-12-08). Name, kind and official website
-- only: no description, logo, affiliation or partnership is claimed, and none is verified
-- (verified_at stays null until our team confirms who runs it). Websites were checked to be the
-- official ones; EduHopeSG has no confirmed official site, so it has none. ADR-039.
insert into public.organisations (slug, name, kind, website_url, status, featured_rank)
values
  ('national-youth-council', 'National Youth Council', 'government', 'https://www.nyc.gov.sg/', 'published', 1),
  ('youth-corps-singapore', 'Youth Corps Singapore', 'government', 'https://youthcorps.nyc.gov.sg/', 'published', 2),
  ('eduhopesg', 'EduHopeSG', 'community_group', null, 'published', 3)
on conflict (slug) do nothing;
