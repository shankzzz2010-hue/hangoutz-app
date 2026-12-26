-- Community Club pages live on the official onePA site, www.onepa.gov.sg (the PA dataset linked
-- to onepa.sg). Same paths; only the host changes. ADR-040.
update public.organisations
set website_url = replace(website_url, 'https://www.onepa.sg/', 'https://www.onepa.gov.sg/')
where data_source = 'pa_open_data' and website_url like 'https://www.onepa.sg/%';
