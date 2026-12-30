-- Our own places that have shut (ADR-096), and Singapore's only karting track now that Kranji's is gone.
-- Snow City closed for good on 30 September 2026 and Open Farm Community on 11 January 2026. NUS Baba
-- House is shut for restoration until 2027. Mandai Executive Golf Course's lease ends on 31 December 2026.
update places set status = 'closed'
 where status = 'active' and slug in ('snow-city', 'open-farm-community', 'nus-baba-house')
    or status = 'active' and name ilike 'Mandai Executive%Golf%';

-- Karting and mini golf by Palawan Beach. Address from the operator; pin from OneMap (Singapore Land
-- Authority), Singapore Open Data Licence.
insert into places (id, name, slug, category, kind, description, address, postal_code, area, region, lat, lng,
    price_band, price_known, tags, indoor, website, status)
select v.id::uuid, v.name, v.slug, 'sport', (select key from place_kinds where key = 'attraction'), v.line,
    '54 Palawan Beach Walk Singapore 098233', '098233', 'Southern Islands', 'central', 1.250165, 103.820016,
    v.price, false, v.tags, v.indoor, v.website, 'active'
  from (values
    ('b7a1f0c2-5d3e-4c86-9b1a-6f2d8e4a7c15', 'HyperDrive', 'hyperdrive',
     'Electric go-karts on an indoor track with three levels and 14 turns, by Palawan Beach.', 3,
     array['rainy_day']::text[], true, 'https://www.thepalawansentosa.com/hyperdrive'),
    ('c4e8d3a6-1b7f-4a29-8d50-2e9c7f6b3a81', 'UltraGolf', 'ultragolf',
     'An 18-hole mini golf course beside Palawan Beach.', 2,
     array[]::text[], false, 'https://www.thepalawansentosa.com/ultragolf')
  ) v(id, name, slug, line, price, tags, indoor, website)
 where exists (select 1 from places where slug = 'lau-pa-sat')
   and not exists (select 1 from places p where p.slug = v.slug);
