-- Five places were marked free and are not (found while testing, 2026-12-26, ADR-074). "Free" is a
-- promise people plan around, so these are put right. Only our own curated rows, and only while they
-- still say 0. Prices looked up 26 December 2026: River Wonders $43 (mandai.com), Pinnacle@Duxton
-- skybridge $6 (littledayout.com), Musical Box Museum $12 (chinatown.sg). The other two are food.
update public.places set price_band = 1, category = 'hawker',
  description = 'Hawker centre in a Victorian cast-iron hall, with satay stalls on the street at night.'
  where slug = 'lau-pa-sat' and price_band = 0;
update public.places set price_band = 1 where slug in ('chinatown-food-street', 'pinnacle-duxton') and price_band = 0;
update public.places set price_band = 2 where slug = 'singapore-musical-box-museum' and price_band = 0;
update public.places set price_band = 3 where slug = 'river-wonders' and price_band = 0;
