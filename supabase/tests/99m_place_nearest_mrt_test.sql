-- Places get their nearest MRT station and walk time from the pin.
begin;
select tests.as_owner();
insert into places (id, name, slug, category, description, address, area, region, lat, lng, price_band, status)
values
  -- About 120 m from Bras Basah (CC2, 1.297001, 103.850526).
  ('00000000-0000-4000-8000-0000000b0001', 'Near Bras Basah', 'near-bras-basah-99m', 'outdoor', 'Test.',
   '1 Test Road', 'Museum', 'central', 1.2970, 103.8516, 1, 'active'),
  -- Open sea far from any station.
  ('00000000-0000-4000-8000-0000000b0002', 'Far island', 'far-island-99m', 'outdoor', 'Test.',
   'Test Island', 'Southern Islands', 'central', 1.2000, 103.8500, 1, 'active');

select tests.ok((select nearest_mrt = 'CC2' and walk_minutes between 1 and 3
  from places where slug = 'near-bras-basah-99m'), 'a new place gets its nearest station and walk time');
select tests.ok((select nearest_mrt is null and walk_minutes is null
  from places where slug = 'far-island-99m'), 'no station further than a 20-minute walk');

update places set lat = 1.293194, lng = 103.85568 where slug = 'near-bras-basah-99m';
select tests.ok((select nearest_mrt = 'CC3' from places where slug = 'near-bras-basah-99m'),
  'moving the pin recomputes the station');

update places set nearest_mrt = 'CC2', walk_minutes = 9 where slug = 'near-bras-basah-99m';
select tests.ok((select nearest_mrt = 'CC2' and walk_minutes = 9 from places where slug = 'near-bras-basah-99m'),
  'a station set by hand is kept');

select tests.ok(not has_function_privilege('anon', 'public.place_nearest_station(double precision, double precision)', 'execute'),
  'the helper is not callable from the API');
rollback;
