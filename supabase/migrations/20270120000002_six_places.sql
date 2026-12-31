-- Places people ask for that no list of ours had (ADR-104). Addresses: the venue's own page, its mall's
-- page, or two independent directories that agree. Pins: Overture Maps, the same building or next door.
insert into places (id, name, slug, category, kind, description, address, postal_code, area, region, lat, lng,
    price_band, price_known, tags, indoor, status)
select v.id::uuid, v.name, v.slug, v.category, (select key from place_kinds where key = v.kind), v.line, v.address, v.postal, v.area, v.region,
    v.lat, v.lng, v.price, false, array['rainy_day']::text[], true, 'active'
  from (values
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d01', 'What The Pug', 'what-the-pug', 'other', 'attraction',
     'A petting cafe with about a dozen pugs. Visits are 45 minutes and booked ahead.', '80 Haji Lane Singapore 189271', '189271', 'Rochor', 'central', 1.30157, 103.85855, 3),
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d02', 'Stray Cafe', 'stray-cafe', 'cafe', 'cafe',
     'A cafe where dogs come in too, with fenced tables so they can be off the lead.', '2 Jalan Lokam #01-51 Kensington Square Singapore 537846', '537846', 'Hougang', 'north-east', 1.34561, 103.8825, 2),
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d03', 'Kenko Wellness Reflexology', 'kenko-wellness-reflexology-paragon', 'other', null,
     'Foot reflexology and massage at Paragon.', '290 Orchard Road #05-02 Paragon Singapore 238859', '238859', 'Orchard', 'central', 1.30387, 103.83601, 3),
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d04', 'Coding Lab KAP Mall', 'coding-lab-kap-mall', 'workshop', null,
     'Coding classes for ages 7 to 18.', '9 King Albert Park #02-21 KAP Mall Singapore 598332', '598332', 'Bukit Timah', 'central', 1.33708, 103.77939, 4),
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d05', 'Coding Lab Parkway Parade', 'coding-lab-parkway-parade', 'workshop', null,
     'Coding classes for ages 7 to 18.', '80 Marine Parade Road #10-06 Parkway Parade Singapore 449269', '449269', 'Marine Parade', 'central', 1.30134, 103.90522, 4),
    ('0d7c2f5e-3a41-4d7b-9f0e-6b1c8a2e5d06', 'The Lab at Buangkok Square', 'the-lab-buangkok-square', 'workshop', null,
     'Coding, robotics and AI classes for ages 5 to 14.', '991 Buangkok Link #03-07 Buangkok Square Singapore 530991', '530991', 'Hougang', 'north-east', 1.3845, 103.88174, 4)
  ) v(id, name, slug, category, kind, line, address, postal, area, region, lat, lng, price)
 where exists (select 1 from places where slug = 'lau-pa-sat')
   and not exists (select 1 from places p where p.slug = v.slug);
