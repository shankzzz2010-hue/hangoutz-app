-- Websites for the founding organisations, as given by the founder (2026-12-08).
update public.organisations set website_url = 'https://discover.nyc.gov.sg/events', updated_at = now()
  where slug = 'national-youth-council';
update public.organisations set website_url = 'https://eduhopesg.wixsite.com/eduhopesg', updated_at = now()
  where slug = 'eduhopesg';
update public.organisations set website_url = 'https://youthcorps.nyc.gov.sg/volunteer/local-volunteering-programmes/', updated_at = now()
  where slug = 'youth-corps-singapore';
