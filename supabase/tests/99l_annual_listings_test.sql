-- Yearly festivals: dated editions are never archived; once over, their dates are cleared.
begin;
select tests.as_owner();
insert into opportunities (slug, title, type, category, description, organiser_name, source_type,
  status, price_type, tags, starts_at, ends_at, source_url, published_at)
values
  ('t-annual-past', 'Annual past', 'event', 'community', 'An annual festival for testing.', 'Various organisers',
   'admin', 'published', 'varies', '{annual}', now() - interval '10 days', now() - interval '9 days',
   'https://example.org/a', now()),
  ('t-annual-next', 'Annual next', 'event', 'community', 'An annual festival for testing.', 'Various organisers',
   'admin', 'published', 'varies', '{annual}', now() + interval '30 days', now() + interval '31 days',
   'https://example.org/b', now()),
  ('t-oneoff-past', 'One-off past', 'event', 'community', 'A one-off event for testing.', 'Various organisers',
   'admin', 'published', 'varies', '{}', now() - interval '10 days', now() - interval '9 days', null, now());

select public.expire_listings();

select tests.ok((select status = 'published' and starts_at is null and ends_at is null and source_url is null
  from opportunities where slug = 't-annual-past'), 'a finished annual edition stays, with its dates cleared');
select tests.ok((select status = 'published' and starts_at is not null
  from opportunities where slug = 't-annual-next'), 'an upcoming annual edition keeps its dates');
select tests.ok((select status = 'archived' from opportunities where slug = 't-oneoff-past'),
  'a finished one-off event is still archived');
select tests.ok(not has_function_privilege('anon', 'public.annual_edition_over(public.opportunities, timestamptz)', 'execute'),
  'the helper is not callable from the API');
rollback;
