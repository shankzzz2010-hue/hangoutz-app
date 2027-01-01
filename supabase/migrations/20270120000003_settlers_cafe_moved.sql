-- Settlers Cafe left North Canal Road at the end of 2022 and reopened at 562 Serangoon Road in January 2023.
-- https://mothership.sg/2023/01/settlers-cafe-24-7
-- Pin: between its neighbours at 555 and 566 Serangoon Road. Nothing happens if it was already moved.
select public.move_open_place('515cfbde-fbca-4868-98d1-ef052c04f09e', o.lat, o.lng, 1.3144, 103.8577, 'website',
  'https://mothership.sg/2023/01/settlers-cafe-24-7', '562 Serangoon Rd, Singapore 218178', '218178')
  from public.open_places o
 where o.id = '515cfbde-fbca-4868-98d1-ef052c04f09e' and o.address ilike '%North Canal%';
