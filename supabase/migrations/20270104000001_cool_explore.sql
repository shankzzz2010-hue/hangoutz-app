-- Explore worth opening (ADR-071): open-data venues sorted into niches, real place pages for them on
-- demand, borrowed lists out, and the first researched finds live.

-- 1. Kinds and columns ---------------------------------------------------------------------------
insert into public.place_kinds (key, label, theme, position) values ('gym', 'Gyms & studios', 'active', 60)
on conflict (key) do nothing;

alter table public.places add column if not exists niche text check (niche ~ '^[a-z]{2,20}$'),
  add column if not exists price_known boolean not null default true;
comment on column public.places.price_known is 'False when nobody has told us the price: price_band is then a placeholder and never shown.';
grant select (niche, price_known) on public.places to anon, authenticated;
alter table public.places drop constraint if exists places_source_check;
alter table public.places add constraint places_source_check check (source in ('admin', 'community', 'overture'));

-- 2. Niches: generated from packages/shared/src/niches.ts by scripts/build-niches-sql.mts ---------
create or replace function public.open_niche(p_name text, p_kinds text[], p_category text)
returns text language sql immutable set search_path = public as $niche$
  select case
    when t ~ '\y(pte|private limited|condo|condominium|staff|(primary|secondary|high|international) school|college|polytechnic|universit(y|ies)|nus|ntu|smu|preschool|kindergarten|childcare|enrichment|tuition|hdb|office|warehouse|federation|association|showroom|ltd|llp|wholesale|distributor|trading|church|temple|clinic|physio(therapy)?)\y' then null
    when p_category in ('activity', 'museum') and (t ~ 'crossfit|hyrox') then 'crossfit'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(rock_climbing_spot|rock_climbing_gym)$') or t ~ '\y(boulder(ing)?|climb(ing)?|climbers?)\y') then 'climbing'
    when p_category in ('activity', 'museum') and t !~ 'kids|children' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(boxing_class|boxing_gym|muay_thai_club)$') or t ~ '\y(boxing|muay thai|kickboxing)\y') then 'fight'
    when p_category in ('activity', 'museum') and t !~ 'kids|children' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(fencing_club|brazilian_jiu_jitsu_club)$') or t ~ '\y(jiu.?jitsu|bjj|mma|grappling|fencing|kendo|capoeira|krav maga|wrestling)\y') then 'grappling'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(aerial_fitness_center|trampoline_park)$') or t ~ '\y(b?bounce|trampoline|parkour|ninja warrior|aerial|trapeze|pole studio)\y') then 'bounce'
    when p_category in ('activity', 'museum') and t !~ 'gun club' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(archery_range|shooting_range|paintball)$') or t ~ '\y(axe|archery|airsoft|paintball|nerf)\y') then 'targets'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(go_kart_club|go_kart_track)$') or t ~ '\y(kart(ing)?|sim racing|simulator|racing world)\y') then 'racing'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(skate_park|ice_skating_rink|roller_skating_rink|skate_store)$') or t ~ '\y(skate|skating|longboard)\y') then 'skate'
    when p_category in ('activity', 'museum', 'park') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(scuba_diving_center|scuba_diving_instruction|surfing_school|paddleboarding_center|canoe_and_kayak_hire_service|sailing_club|water_sports)$') or t ~ '\y(wake ?park|wakesurf(ing)?|dreamwake|kayak(ing)?|paddle club|sea ?sports?|water ?sports?|sailing|dragon ?boat|flowrider|wave house)\y') then 'water'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(horse_riding|horseback_riding_service|equestrian_facility)$')) then 'horse'
    when p_category in ('activity', 'museum') and t !~ 'elderly|senior|golf' and (t ~ '\y(barbell|powerlifting|strongman|strength|iron)\y') then 'strength'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(boot_camp|cycling_class)$') or t ~ '\y(f45|functional training|barrys|orangetheory|hiit|spin studio|rhythm cycl)') then 'circuit'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(pilates_studio|barre_class)$')) then 'reformer'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(yoga_studio)$')) then 'yoga'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(miniature_golf_course)$') or t ~ '\y(mini ?golf|holey moley)\y') then 'minigolf'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(bowling_alley|pool_billiards|darts)$')) then 'bowling'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(escape_room)$') or t ~ '\y(escape (room|hunt)|lost sg)\y') then 'escape'
    when p_category in ('activity', 'museum') and (t ~ '\y(vr|govr|virtual reality|virtualand|flight experience|flight simulat(or|ion))\y') then 'vr'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(laser_tag)$') or t ~ '\ylaser (tag|quest)\y') then 'lasertag'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(board_game_cafe)$') or t ~ '\y(board ?games?|mind cafe|settlers cafe|warhammer|games workshop|dungeons|tabletop)\y') then 'tabletop'
    when p_category in ('shopping', 'activity') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(comic_books_store)$') or t ~ '\y(tcg|trading cards?|pokemon|gundam|gunpla|figurines?|collectibles?|comics?|hobby|models? kits?|pop ?mart|bricks?)\y') then 'collect'
    when p_category in ('activity', 'museum') and t !~ 'shopping|kids world' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(arcade)$')) then 'arcade'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(karaoke_venue)$')) then 'karaoke'
    when p_category in ('activity', 'museum', 'shopping') and (t ~ '\y(pottery|ceramics?|clay)\y') then 'pottery'
    when t !~ 'fashion|house|kebaya|tailor' and (t ~ '\y(leather ?craft|candle making|perfume workshop|terrariums?|tufting|batik|woodwork(ing)?|silversmith|bookbinding|makers? ?space|craft (studio|workshop)|sewing (studio|school)|knit(ting)?|crochet|yarn)\y') then 'maker'
    when t !~ 'kids|children|tuition' and (t ~ '\y(art ?jam(ming)?|paint(ing)? studio|life drawing|calligraphy)\y') then 'artjam'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(cooking_school)$') or t ~ '\y(cooking (school|studio|class)|baking (school|studio)|culinary studio)\y') then 'cookclass'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(art_gallery|contemporary_art_museum|photography_museum|design_museum)$')) then 'gallery'
    when p_category in ('museum') and t !~ 'national (museum|gallery)|artscience|art science|asian civili|science cent|singapore art museum|gift shop|tussauds|ice cream|conservation|building|kidsstop|discovery centre' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(history_museum|community_museum|sports_museum|asian_art_museum|museum)$')) then 'oddmuseum'
    when p_category in ('activity', 'museum') and t !~ 'ballet|kids|children' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(dance_studio)$')) then 'dance'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(comedy_club|jazz_and_blues_venue)$') or t ~ '\y(comedy|improv|jazz)\y') then 'comedy'
    when p_category in ('activity', 'museum') and t !~ 'school|universit|church|studio|academy|conservator|acjc|hwa chong|\ybar\y|substage|cultural centre' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(music_venue|theatre_venue|performing_arts_venue)$')) then 'stage'
    when p_category in ('shopping') and t !~ 'school|game addict|music bookstore' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(vinyl_record_store|music_and_dvd_store)$') or t ~ '\y(vinyl|records?)\y') then 'vinyl'
    when p_category in ('shopping') and t !~ 'furniture|gold|jewel|watch|cash converters|luxury' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(second_hand_clothing_store|second_hand_store|antique_store)$') or t ~ '\y(vintage|thrift|retro|preloved|pre-loved|second ?hand|flea)\y') then 'vintage'
    when p_category in ('shopping') and t !~ 'popular|times|kinokuniya|christian|gospel|bible|church|school|assessment|stationery|news|sks|buddh|islam|wh ?smith|catholic|moleskine|gifts|jing si|faithworks|scalp|bookstore pte|warehouse' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(bookstore)$')) then 'indiebooks'
    when (t ~ '\y(film (lab|camera|photo)|analog(ue)?|camera museum|photo ?booth|darkroom)\y') then 'filmcam'
    when p_category in ('shopping') and t !~ 'pte|supermarket|mart\y|food cent|hawker' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(night_market|farmers_market|flea_market)$')) then 'market'
    when (exists (select 1 from unnest(p_kinds) k where k ~ '^(animal_cafe|cat_cafe)$') or t ~ '\y(cat cafe|dog cafe|cat museum|raccoon)\y') then 'animalcafe'
    when p_category in ('activity', 'museum') and (exists (select 1 from unnest(p_kinds) k where k ~ '^(public_bath_house|sauna)$') or t ~ '\y(onsen|sauna|ice bath|cryo|float(ation)? (tank|lab|centre)|bathhouse)\y') then 'bathhouse'
    when p_category in ('activity', 'museum') and (t ~ '\y(astronom\w*|planetarium|stargazing)\y') then 'stars'
    when p_category in ('cafe', 'restaurant') and t !~ 'duck|goose|meat|pork|chicken|nut|starbucks|mall' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(coffee_roastery)$') or t ~ '\y(roasters?|roastery|roasting)\y') then 'roaster'
    when p_category in ('cafe', 'restaurant') and t !~ 'bubble|boba|steakhouse|\ykoi\y|gong cha|liho|molly tea|milksha|chagee|each a cup|hong ?kong|old tea hut' and (exists (select 1 from unnest(p_kinds) k where k ~ '^(tea_room|tea_house)$') or t ~ '\y(tea ?(house|chapter|room)|matcha)\y') then 'teahouse'
    when p_category in ('restaurant', 'cafe') and (exists (select 1 from unnest(p_kinds) k where k ~ '^((ethiopian|african|moroccan|egyptian|georgian|russian|ukrainian|polish|hungarian|austrian|german|scandinavian|swedish|danish|peruvian|brazilian|argentine|argentinian|cuban|caribbean|colombian|persian|iranian|afghan|afghani|uzbek|burmese|cambodian|laotian|nepalese|tibetan|sri_lankan|filipino|hawaiian|portuguese|greek|lebanese|turkish|himalayan|mongolian|syrian|israeli)_restaurant)$')) then 'rarefood'
  end
  from (select regexp_replace(translate(lower(p_name), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[''’‘`]', '', 'g') as t) x
$niche$;

revoke execute on function public.open_niche(text, text[], text) from public, anon, authenticated;
grant execute on function public.open_niche(text, text[], text) to service_role;

alter table public.open_places add column if not exists niche text;
create or replace function public._set_open_niche() returns trigger
language plpgsql set search_path = public as $$
begin
  new.niche := open_niche(new.name, new.kinds, new.category);
  return new;
end $$;
revoke execute on function public._set_open_niche() from public, anon, authenticated;
grant execute on function public._set_open_niche() to service_role;
drop trigger if exists open_places_niche on public.open_places;
create trigger open_places_niche before insert or update of name, kinds, category on public.open_places
  for each row execute function public._set_open_niche();
update public.open_places set niche = open_niche(name, kinds, category);
create index if not exists open_places_niche_idx on public.open_places (niche) where niche is not null;

-- Open data, read by anyone. Written only by the import.
drop policy if exists open_places_read on public.open_places;
create policy open_places_read on public.open_places for select to anon, authenticated using (true);
grant select (id, name, category, kinds, search, address, postal_code, lat, lng, website, confidence, dataset, checked_on, niche)
  on public.open_places to anon, authenticated;

-- 3. A venue becomes one of our places the first time anyone does something with it ----------------
-- It keeps its id, so a heart, a rating or a plan made from the open list just works.
create or replace function public.keep_open_place(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o open_places;
  a text;
  r text;
begin
  if p_id is null or exists (select 1 from places where id = p_id) then return; end if;
  select * into o from open_places where id = p_id::text;
  if not found then return; end if;
  -- The area of the closest place we already know.
  select area, region into a, r from places
    order by power(lat - o.lat, 2) + power(lng - o.lng, 2) limit 1;
  insert into places (id, name, slug, category, kind, description, address, postal_code, area, region, lat, lng,
    price_band, price_known, website, niche, status, source, indoor)
  values (p_id, left(o.name, 120), _free_slug(o.name, 'places'),
    case o.category when 'cafe' then 'cafe' when 'restaurant' then 'restaurant' when 'food_court' then 'hawker'
      when 'museum' then 'museum' when 'park' then 'outdoor' when 'shopping' then 'shopping'
      when 'activity' then 'sport' else 'other' end,
    case o.category when 'cafe' then 'cafe' when 'restaurant' then 'restaurant' when 'food_court' then 'hawker'
      when 'museum' then 'museum' when 'park' then 'park' when 'shopping' then 'mall' when 'library' then 'library'
      when 'cinema' then 'cinema' end,
    'Found through open map data. Check the details before you go.',
    coalesce(o.address, 'Singapore'), o.postal_code, coalesce(a, 'Singapore'), coalesce(r, 'central'), o.lat, o.lng,
    2, false, case when o.website ~ '^https://' and char_length(o.website) <= 300 then o.website end,
    o.niche, 'active', 'overture', o.category <> 'park')
  on conflict (id) do nothing;
end $$;
revoke execute on function public.keep_open_place(uuid) from public, anon, authenticated;
grant execute on function public.keep_open_place(uuid) to service_role;

create or replace function public._keep_open_place() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform keep_open_place(new.place_id);
  return new;
end $$;
revoke execute on function public._keep_open_place() from public, anon, authenticated;
grant execute on function public._keep_open_place() to service_role;
do $$
declare t text;
begin
  foreach t in array array['hearts', 'visits', 'visit_answers', 'collection_places', 'plan_draft_items', 'plan_options',
    'plan_nominations', 'plan_stops', 'status_notes', 'not_for_me', 'place_ratings', 'reports'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'place_id') then
      execute format('drop trigger if exists aa_keep_open_place on public.%I', t);
      execute format('create trigger aa_keep_open_place before insert on public.%I for each row
        when (new.place_id is not null) execute function public._keep_open_place()', t);
    end if;
  end loop;
end $$;

-- 4. Approving a find: the price may be unknown, and the work is one function -----------------------
create or replace function public._radar_make(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d radar_drafts;
  at places;
  body text;
  band int;
  new_place uuid;
  new_opp uuid;
  today date := (now() at time zone 'Asia/Singapore')::date;
begin
  select * into d from radar_drafts where id = p_id and status = 'waiting' for update;
  if not found then raise exception 'that draft is not waiting any more' using errcode = 'P0002'; end if;
  if d.source_url is null then
    raise exception 'add the official page first' using errcode = '22023';
  end if;
  if d.why is null then
    raise exception 'write one line on why it is worth going first' using errcode = '22023';
  end if;
  if d.place_id is not null then select * into at from places where id = d.place_id; end if;
  body := concat_ws(E'\n\n', nullif(btrim(coalesce(d.description, d.why)), ''),
    nullif(concat_ws(E'\n',
      case when d.target = 'place' and d.when_text is not null then 'When: ' || d.when_text end,
      case when d.price_text is not null and d.price_text <> 'Free' then 'Price: ' || d.price_text end,
      case when d.target = 'place' and d.minimum_age is not null then 'For ages ' || d.minimum_age || ' and up.' end), ''));

  if d.target = 'place' and at.id is null then
    if d.lat is null or d.lng is null or d.address is null or d.area is null or d.region is null then
      raise exception 'pick where it is first' using errcode = '22023';
    end if;
    if d.category is null or d.category not in ('cafe', 'hawker', 'restaurant', 'dessert', 'workshop',
        'outdoor', 'museum', 'sport', 'shopping', 'event', 'other') then
      raise exception 'pick what kind of place it is first' using errcode = '22023';
    end if;
    band := case when d.price_type in ('free', 'donation') or d.price_max = 0 then 0
      when coalesce(d.price_max, d.price_min) is null then null
      when coalesce(d.price_max, d.price_min) <= 10 then 1 when coalesce(d.price_max, d.price_min) <= 25 then 2
      when coalesce(d.price_max, d.price_min) <= 50 then 3 when coalesce(d.price_max, d.price_min) <= 75 then 4 else 5 end;
    if exists (select 1 from places where lower(name) = lower(d.name) and status = 'active'
        and abs(lat - d.lat) < 0.0015 and abs(lng - d.lng) < 0.0015) then
      raise exception 'we already have that place' using errcode = '23505';
    end if;
    insert into places (name, slug, category, kind, description, address, postal_code, area, region,
      lat, lng, price_band, price_known, website, status, last_verified_at,
      adults_only)
    values (d.name, _free_slug(d.name, 'places'), d.category, d.kind, body, d.address, d.postal_code,
      d.area, d.region, d.lat, d.lng, coalesce(band, 2), band is not null, d.source_url, 'active', coalesce(d.checked_on, today),
      coalesce(d.minimum_age >= 18, false))
    returning id into new_place;
  elsif d.target = 'place' then
    new_place := at.id;
    update places set last_verified_at = coalesce(d.checked_on, today) where id = at.id;
  else
    if d.category is null or not exists (select 1 from opportunity_categories where key = d.category) then
      raise exception 'pick a category first' using errcode = '22023';
    end if;
    if d.starts_on is null and d.ends_on is null and d.when_text is null then
      raise exception 'say when it is first' using errcode = '22023';
    end if;
    insert into opportunities (title, slug, type, category, description, organiser_name, place_id,
      location_name, address, area, postal_code, lat, lng, starts_at, ends_at, when_text,
      price_type, price_min, price_max, external_information_url, minimum_age, status,
      source_type, source_url, verified_at)
    values (d.name, _free_slug(d.name, 'opportunities'), 'event', d.category, body,
      coalesce(d.source_name, 'See the official page'), at.id,
      coalesce(d.location_name, at.name), coalesce(d.address, at.address), coalesce(d.area, at.area),
      coalesce(d.postal_code, at.postal_code), coalesce(d.lat, at.lat), coalesce(d.lng, at.lng),
      d.starts_on::timestamp at time zone 'Asia/Singapore',
      (d.ends_on + time '23:59') at time zone 'Asia/Singapore', d.when_text,
      d.price_type, case when d.price_type = 'paid' then d.price_min end,
      case when d.price_type = 'paid' then d.price_max end,
      d.source_url, d.minimum_age, 'published', 'external', d.source_url,
      coalesce(d.checked_on, today)::timestamp at time zone 'Asia/Singapore')
    returning id into new_opp;
  end if;

  if d.photo_path is not null and new_opp is not null then
    update opportunities set image_path = d.photo_path, image_credit = d.photo_credit,
      image_source_url = d.photo_source_url where id = new_opp;
  elsif d.photo_path is not null and not exists (select 1 from place_images where place_id = new_place) then
    insert into place_images (place_id, storage_path, is_primary, credit, source_url, source)
    values (new_place, d.photo_path, true, d.photo_credit, d.photo_source_url, 'commons');
  end if;
  if new_place is not null then
    insert into discovery_facts (place_id, common, opened_on, why, source_url, hidden_gem, checked_on)
    values (new_place, false, d.opened_on, d.why, d.source_url, d.hidden_gem, coalesce(d.checked_on, today))
    on conflict (place_id) do update set opened_on = coalesce(excluded.opened_on, discovery_facts.opened_on),
      why = excluded.why, source_url = excluded.source_url, hidden_gem = excluded.hidden_gem, checked_on = excluded.checked_on;
  else
    insert into discovery_facts (opportunity_id, opened_on, why, source_url, hidden_gem, checked_on)
    values (new_opp, d.opened_on, d.why, d.source_url, d.hidden_gem, coalesce(d.checked_on, today));
  end if;
  update radar_drafts set status = 'approved', decided_at = now(), made_place_id = new_place,
    made_opportunity_id = new_opp where id = d.id;
  return jsonb_build_object('place_id', new_place, 'opportunity_id', new_opp);
end $$;
revoke execute on function public._radar_make(uuid) from public, anon, authenticated;
grant execute on function public._radar_make(uuid) to service_role;
create or replace function public.radar_approve(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if exists (select 1 from radar_drafts where id = p_id and status = 'waiting' and target = 'place' and place_id is null
      and lat is not null and category is not null and source_url is not null and why is not null
      and price_type is distinct from 'free' and price_type is distinct from 'donation'
      and coalesce(price_max, price_min) is null) then
    raise exception 'check the price first' using errcode = '22023';
  end if;
  return _radar_make(p_id);
end $$;

-- 5. Content (only where the curated places are loaded, so an empty database stays empty) ------------
do $content$
declare
  d record;
  borrowed text[] := array['capitaspring-sky-garden', 'casual-poet-library', 'cow-play-cow-moo', 'curiosity-cove', 'design-orchard', 'downtown-east', 'elementum', 'enabling-village', 'etc-by-growthbeans', 'far-east-organization-children-s-garden', 'flying-trapeze', 'geneo', 'guoco-midtown', 'guoco-tower', 'hanis-cafe-wilkie-edge', 'hay-dairies-goat-farm', 'hv-little-library', 'jewel-changi-airport', 'kampung-admiralty', 'kiztopia', 'labrador-park', 'lakeside-grove-playground', 'lazarus-island', 'lee-kong-chian-natural-history-museum', 'lentor-modern-mall', 'marina-bay-sands-casino', 'marina-one', 'membina-community', 'mustafa-centre', 'northshore-plaza', 'odeon-towers', 'one-holland-village', 'our-tampines-hub', 'perennial-business-city', 'plq', 'punggol-coast-mall', 'rail-corridor', 'resorts-world-sentosa-casino', 'river-valley-irregulars', 'rochester-commons', 'seletar-aerospace-park', 'sengkang-grand-mall', 'shaw-theatres-lido', 'singapore-cricket-club', 'singapore-polo-club', 'singapore-recreation-club', 'skyline-luge-singapore', 'state-courts-heritage-gallery', 'superbowl', 'the-linq-beauty-world', 'the-third-place-bishan', 'touchpoint-marine-parade', 'trapped', 'trifecta-singapore', 'tzu-chi-humanistic-youth-centre', 'void-deck-art-gallery-gek-poh-ville', 'wan-to-play', 'west-mall', 'wilmar-international-headquarters-garden', 'x-by-kita', 'xiao-guilin'];
begin
  if not exists (select 1 from public.places where slug = 'raffles-institution') then return; end if;

  -- Places that came from someone else's list: out, unless a person here already uses one.
  update public.places p set status = 'hidden' where p.status = 'active'
    and (p.slug = any(borrowed) or p.description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit')
    and not exists (select 1 from public.hearts h where h.place_id = p.id)
    and not exists (select 1 from public.plan_stops s where s.place_id = p.id)
    and not exists (select 1 from public.collection_places c where c.place_id = p.id);
  update public.places set description = 'Check the details before you go.'
    where description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit';
  update public.opportunities o set status = 'archived' where o.status = 'published'
    and o.description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit'
    and not exists (select 1 from public.opportunity_participation x where x.opportunity_id = o.id);
  update public.opportunities set description = 'Check with the group before you go.'
    where description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit';
  update public.opportunities set source_url = null where source_url ~* 'thesmartlocal|tripadvisor|trip\.com|eatbook|reddit';

  update public.organisations o set status = 'rejected' where o.status = 'published'
    and o.description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit'
    and not exists (select 1 from public.organisation_members m where m.organisation_id = o.id)
    and not exists (select 1 from public.opportunity_organisations l where l.organisation_id = o.id);
  update public.organisations set description = 'Check with the group before you go.'
    where description ~* 'smartlocal|tripadvisor|trip\.com|eatbook|reddit';

  -- Heritage markers on working schools, hospitals and clubs are not somewhere to go.
  -- Renamed when it reopened, much bigger, in July 2025.
  update public.places set name = 'Singapore Oceanarium' where slug = 's-e-a-aquarium';
  update public.places p set status = 'hidden' where p.status = 'active' and p.slug = any(array['alexandra-hospital', 'beach-road-police-station', 'chui-eng-free-school', 'ee-hoe-hean-club', 'institute-of-mental-health', 'kandang-kerbau-hospital', 'lower-barracks', 'national-theatre-site', 'outram-road-prison-site', 'pasir-panjang-battle-site', 'pearl-s-hill-school', 'pondok-peranakan-gelam-club', 'raffles-girls-school', 'raffles-institution', 'republic-of-singapore-yacht-club', 'seletar-airfield', 'singapore-chin-kang-huay-kuan', 'singapore-chinese-girls-school', 'st-margaret-s-school', 'syonan-jinja-site', 'trinity-theological-college', 'upper-barracks', 'yeung-ching-school'])
    and not exists (select 1 from public.hearts h where h.place_id = p.id)
    and not exists (select 1 from public.plan_stops s where s.place_id = p.id);
end $content$;

do $finds$
declare
  d record;
begin
  if not exists (select 1 from public.places where slug = 'raffles-institution') then return; end if;
  -- Generated by scripts/build-discoveries.mts. Do not edit by hand.
  -- 95 drafts for the Radar review, researched on 2026-12-25. Nothing here is live until approved.
  insert into public.radar_drafts (key, target, name, why, description, category, kind, place_id, location_name,
    address, postal_code, area, region, lat, lng, starts_on, ends_on, opened_on, when_text, price_type,
    price_min, price_max, price_text, minimum_age, hidden_gem, source_url, source_name, checked_on,
    photo_path, photo_credit, photo_source_url, origin)
  select v.*, 'research' from (values
    ('research:thow-kwang', 'place', 'Thow Kwang Pottery Jungle', 'Walk around one of Singapore’s last wood-fired dragon kilns.', 'A family pottery in the west with an old wood-fired dragon kiln. Looking around is free for small groups. Workshops are booked separately.', 'workshop', 'workshop', null, 'Thow Kwang Pottery Jungle', '85 Lorong Tawas Singapore 639823', '639823', 'Western Water Catchment', 'west', 1.353502, 103.692895, null::date, null::date, null::date, '9am to 5pm daily, closed Chinese New Year', 'varies', null, null, 'Free to look around; workshops cost extra', null, true, 'https://thowkwang.com.sg/faq/', 'Thow Kwang', '2026-12-25'::date, null, null, null),
    ('research:the-intan', 'place', 'The Intan', 'A Peranakan collection inside someone’s own home, seen by appointment.', 'A private home museum of Peranakan objects in Joo Chiat. Visits are strictly by appointment.', 'museum', 'museum', null, 'The Intan', '69 Joo Chiat Terrace Singapore 427231', '427231', 'Geylang', 'central', 1.314661, 103.901013, null::date, null::date, null::date, 'By appointment only', null, null, null, null, null, true, 'https://the-intan.com/contact/', 'The Intan', '2026-12-25'::date, null, null, null),
    ('research:musical-box-museum', 'place', 'Singapore Musical Box Museum', 'See antique musical boxes with a guide who knows them.', 'A small museum of antique musical boxes on Telok Ayer Street. A guide takes you round; you cannot wander alone.', 'museum', 'museum', null, 'Singapore Musical Box Museum', '168 Telok Ayer Street Singapore 068619', '068619', 'Outram', 'central', 1.280842, 103.847433, null::date, null::date, null::date, 'Selected Saturdays, 1pm to 2pm. Check the next open day', 'donation', null, null, 'Free on open days, donations welcome', null, true, 'https://singaporemusicalboxmuseum.org/visitors-info/', 'Singapore Musical Box Museum', '2026-12-25'::date, null, null, null),
    ('research:hells-museum', 'place', 'Hell’s Museum at Haw Par Villa', 'A whole museum about death and what people believe comes after.', 'The ticketed museum inside Haw Par Villa. It looks at death and the afterlife across religions. The guided highlights tour is included.', 'museum', 'museum', null, 'Hell’s Museum at Haw Par Villa', '262 Pasir Panjang Road Singapore 118628', '118628', 'Queenstown', 'central', 1.283724, 103.782404, null::date, null::date, null::date, '10am to 6pm daily, last entry 5pm', 'paid', 22, 22, '$22 adults, $12 children', null, false, 'https://www.hawparvilla.sg/hells-museum/', 'Haw Par Villa', '2026-12-25'::date, null, null, null),
    ('research:journeys-to-hell', 'event', 'Journeys to Hell twilight tour', 'Walk through Haw Par Villa and Hell’s Museum at twilight.', 'A guided evening walk through Haw Par Villa and Hell’s Museum by the tour company Journeys.', 'arts_culture', null, null, 'Haw Par Villa', '262 Pasir Panjang Road Singapore 118628', '118628', 'Queenstown', 'central', 1.283724, 103.782404, null::date, null::date, null::date, 'Selected evenings. Check the booking page', null, null, null, null, null, true, 'https://hellsmuseum-online.globaltix.com/attraction/journeys-to-hell-a-twilight-tour-of-haw-par-villa-hell-s-museum-37951', 'Journeys', '2026-12-25'::date, null, null, null),
    ('research:civil-defence-gallery', 'place', 'Civil Defence Heritage Gallery', 'Firefighting history inside the red and white Central Fire Station.', 'A gallery about firefighting and civil defence inside Central Fire Station. You can walk in.', 'museum', 'museum', null, 'Civil Defence Heritage Gallery', '62 Hill Street Singapore 179367', '179367', 'Museum', 'central', 1.292067, 103.849059, null::date, null::date, null::date, '10am to 5pm, Tuesday to Sunday', null, null, null, null, null, false, 'https://www.scdf.gov.sg/home/community-and-volunteers/visit-scdf-establishments', 'Singapore Civil Defence Force', '2026-12-25'::date, null, null, null),
    ('research:indian-heritage-centre', 'place', 'Indian Heritage Centre', 'The story of Singapore’s Indian community, in the middle of Little India.', 'A museum in Little India about the Indian and South Asian communities here.', 'museum', 'museum', null, 'Indian Heritage Centre', '5 Campbell Lane Singapore 209924', '209924', 'Rochor', 'central', 1.305681, 103.852252, null::date, null::date, null::date, '10am to 6pm, Tuesday to Sunday', 'varies', null, null, 'Free for Singaporeans and PRs', null, false, 'https://www.indianheritage.gov.sg/en/plan-your-visit/location-opening-hours', 'Indian Heritage Centre', '2026-12-25'::date, null, null, null),
    ('research:changi-chapel-museum', 'place', 'Changi Chapel and Museum', 'The wartime stories of the people held in Changi.', 'A museum about the prisoners of war and civilians held in Changi during the Japanese Occupation.', 'museum', 'museum', (select id from public.places where slug = 'changi-museum'), 'Changi Chapel and Museum', '1000 Upper Changi Road North 507707', null, null, null, null, null, null::date, null::date, null::date, '9.30am to 5.30pm, Tuesday to Sunday', 'varies', null, null, 'Free for Singaporeans and PRs', null, false, 'https://www.heritage.sg/changichapelmuseum/visit/visitor-information', 'National Heritage Board', '2026-12-25'::date, null, null, null),
    ('research:newater-centre', 'place', 'NEWater Visitor Centre', 'Watch used water become drinking water on a free guided tour.', 'The national water agency’s visitor centre near Changi. You see it on a guided tour, and walk-ins may join if there is space.', 'museum', 'museum', null, 'NEWater Visitor Centre', '20 Koh Sek Lim Road Singapore 486593', '486593', 'Tampines', 'east', 1.324096, 103.958711, null::date, null::date, null::date, '9am to 5.30pm, Tuesday to Sunday', 'free', null, null, 'Free', null, true, 'https://www.pub.gov.sg/Pages/NEWaterVisitorCentre.aspx', 'PUB', '2026-12-25'::date, null, null, null),
    ('research:mas-gallery', 'place', 'MAS Gallery', 'Find out how the country’s money is made and looked after.', 'A free, self-guided gallery about what the central bank does, including issuing currency.', 'museum', 'museum', null, 'MAS Gallery', '10 Shenton Way Singapore 079117', '079117', 'Downtown Core', 'central', 1.274768, 103.84668, null::date, null::date, null::date, 'Weekdays, 9.30am to 5.30pm', 'free', null, null, 'Free', null, false, 'https://www.mas.gov.sg/news/media-releases/2016/the-mas-gallery', 'Monetary Authority of Singapore', '2026-12-25'::date, null, null, null),
    ('research:parlconnect', 'place', 'ParlConnect', 'Go inside Parliament House’s public visitor centre for free.', 'A free visitor centre at Parliament House about how Parliament works.', 'museum', 'museum', null, 'ParlConnect', '1 Parliament Place Singapore 178880', '178880', 'Downtown Core', 'central', 1.28881, 103.850349, null::date, null::date, null::date, 'Weekdays, 9am to 5pm, closed public holidays', 'free', null, null, 'Free', null, false, 'https://www.parliament.gov.sg/visit-learn/parlconnect', 'Parliament of Singapore', '2026-12-25'::date, null, null, null),
    ('research:stpi', 'place', 'STPI', 'A print and paper workshop with a free gallery and free tours.', 'A gallery and creative workshop for print and paper by the river. Entry and guided tours are free.', 'museum', 'museum', null, 'STPI', '41 Robertson Quay Singapore 238236', '238236', 'Singapore River', 'central', 1.291049, 103.840265, null::date, null::date, null::date, '10am to 7pm, Monday to Saturday', 'free', null, null, 'Free', null, false, 'https://www.stpi.com.sg/plan-your-visit', 'STPI', '2026-12-25'::date, null, null, null),
    ('research:objectifs', 'place', 'Objectifs', 'Photography and short film shows in one small arts centre.', 'A centre for photography and film with galleries, a shop and workshops on Middle Road.', 'museum', 'museum', null, 'Objectifs', '155 Middle Road Singapore 188977', '188977', 'Rochor', 'central', 1.299658, 103.852081, null::date, null::date, null::date, 'Tue to Sat 12pm to 7pm, Sun 12pm to 4pm', null, null, null, null, null, false, 'https://www.objectifs.com.sg/', 'Objectifs', '2026-12-25'::date, null, null, null),
    ('research:oldham-theatre', 'place', 'Oldham Theatre', 'Rare Asian films on a big screen, picked by the Asian Film Archive.', 'The Asian Film Archive’s cinema. It shows restored classics, documentaries and short films. Seats are free seating.', 'other', 'cinema', null, 'Oldham Theatre', '1 Canning Rise Singapore 179868', '179868', 'Museum', 'central', 1.292967, 103.8483, null::date, null::date, null::date, 'On screening days. Check the programme', 'paid', 8, 10, 'About $10, less for students', null, true, 'https://asianfilmarchive.org/event-calendar/the-storytellers-2013/', 'Asian Film Archive', '2026-12-25'::date, null, null, null),
    ('research:fort-siloso', 'place', 'Fort Siloso', 'A wartime coastal fort and a treetop walkway, both free.', 'A coastal fort from the Second World War at the end of Sentosa. A high walkway through the trees leads to it.', 'outdoor', 'historic', null, 'Fort Siloso', '103 Siloso Road Fort Siloso Singapore 098978', '098978', 'Southern Islands', 'central', 1.258516, 103.808634, null::date, null::date, null::date, '10am to 6pm daily', 'free', null, null, 'Free', null, false, 'https://www.sentosa.com.sg/en/things-to-do/attractions/fort-siloso/', 'Sentosa', '2026-12-25'::date, null, null, null),
    ('research:bukit-timah-station', 'place', 'Bukit Timah Railway Station', 'An old railway station with its tracks still in place.', 'The restored 1932 station on the Rail Corridor. The building tells its history, and there is a cafe beside it.', 'outdoor', 'historic', null, 'Bukit Timah Railway Station', '5 King Albert Park Singapore 598290', '598290', 'Bukit Timah', 'central', 1.333556, 103.780014, null::date, null::date, null::date, 'The Rail Corridor is always open; the cafe closes on Tuesdays', 'free', null, null, 'Free', null, false, 'https://railcorridor.nparks.gov.sg/bukit-timah-railway-station/', 'NParks Rail Corridor', '2026-12-25'::date, null, null, null),
    ('research:kong-meng-san', 'place', 'Kong Meng San Phor Kark See Monastery', 'A large monastery that welcomes visitors every day, holidays too.', 'A large Buddhist monastery in Bishan. Visitors are welcome daily. Dress modestly and keep your voice down.', 'other', 'worship', null, 'Kong Meng San Phor Kark See Monastery', '88 Bright Hill Road Singapore 574117', '574117', 'Bishan', 'central', 1.36052, 103.836519, null::date, null::date, null::date, 'Halls open about 8am to 4pm daily', 'free', null, null, 'Free', null, false, 'https://kmspks.org/visit/visiting-hours/', 'Kong Meng San Phor Kark See Monastery', '2026-12-25'::date, null, null, null),
    ('research:turtle-museum', 'place', 'The Live Turtle and Tortoise Museum', 'Meet turtles and tortoises up close in the north.', 'A small living museum of turtles and tortoises in Yishun.', 'other', 'attraction', null, 'The Live Turtle and Tortoise Museum', '11 Chencharu Close Singapore 769287', '769287', 'Yishun', 'north', 1.415391, 103.829828, null::date, null::date, null::date, '10am to 6pm, closed Tuesdays', null, null, null, null, null, true, 'https://www.turtle-tortoise.com/', 'The Live Turtle and Tortoise Museum', '2026-12-25'::date, null, null, null),
    ('research:jurong-frog-farm', 'place', 'Jurong Frog Farm', 'A working frog farm that lets you see how it runs.', 'A working farm in Lim Chu Kang that runs visits about frog farming. Book first.', 'outdoor', 'attraction', null, 'Jurong Frog Farm', '51 Lim Chu Kang Lane 6 Singapore 718864', '718864', 'Lim Chu Kang', 'north', 1.435694, 103.716871, null::date, null::date, null::date, 'Book a visit first', null, null, null, null, null, true, 'https://jurongfrogfarm.com.sg/farm-activities/', 'Jurong Frog Farm', '2026-12-25'::date, null, null, null),
    ('research:bollywood-farms', 'place', 'Bollywood Farms', 'A countryside farm with a farm-to-table bistro at the edge of Singapore.', 'A farm in the Kranji countryside with gardens to wander and a bistro that cooks what grows there.', 'outdoor', 'garden', null, 'Bollywood Farms', '100 Neo Tiew Road Singapore 719026', '719026', 'Lim Chu Kang', 'north', 1.418365, 103.716667, null::date, null::date, null::date, 'Wed to Fri 10am to 3pm, weekends and public holidays 7am to 6pm', null, null, null, null, null, true, 'https://kranjicountryside.com/latest-news/', 'Kranji Countryside Association', '2026-12-25'::date, null, null, null),
    ('research:ground-up', 'place', 'Ground-Up Initiative', 'A modern kampung in Yishun where people farm and build together.', 'A community with its own kampung-style space in Yishun. People come to grow food and help out. Write to them before you go.', 'outdoor', 'community_space', null, 'Ground-Up Initiative', '91 Lorong Chencharu 769201', null, null, null, null, null, null::date, null::date, null::date, 'Write to them before visiting', null, null, null, null, null, true, 'https://www.groundupinitiative.org/', 'Ground-Up Initiative', '2026-12-25'::date, null, null, null),
    ('research:sungei-buloh-walk', 'event', 'Free guided walk at Sungei Buloh', 'Walk the mangroves with a guide who knows what is hiding there.', 'A free two-hour walk through the wetland reserve with an NParks guide. Up to 15 people, and you need to register. It is called off in rain.', 'outdoors', null, (select id from public.places where slug = 'sungei-buloh-wetland-reserve'), 'Sungei Buloh Wetland Reserve', null, null, null, null, null, null, null::date, null::date, null::date, 'Saturdays, 9.30am to 11.30am, not on public holidays', 'free', null, null, 'Free', null, false, 'https://www.nparks.gov.sg/visit/parks/sungei-buloh-wetland-reserve/activities/nature-walks-tours', 'NParks', '2026-12-25'::date, null, null, null),
    ('research:botanic-rainforest-tour', 'event', 'Free rainforest tour at the Botanic Gardens', 'A volunteer walks you through a real patch of rainforest in the city.', 'A free volunteer-led tour of the Gardens’ rainforest. Sign up at the Nassim Entrance desk from 15 minutes before.', 'outdoors', null, (select id from public.places where slug = 'singapore-botanic-gardens'), 'Singapore Botanic Gardens', null, null, null, null, null, null, null::date, null::date, null::date, 'First Saturday of the month, 9am, 10am and 4pm', 'free', null, null, 'Free', null, false, 'https://sbg.nparks.gov.sg/events/guided-tours/', 'Singapore Botanic Gardens', '2026-12-25'::date, null, null, null),
    ('research:botanic-heritage-tour', 'event', 'Free heritage tour at the Botanic Gardens', 'Hear the stories behind the bandstand, the old gate and the big trees.', 'A free volunteer-led tour of the oldest part of the Gardens. Sign up at the Tanglin Entrance desk from 15 minutes before.', 'arts_culture', null, (select id from public.places where slug = 'singapore-botanic-gardens'), 'Singapore Botanic Gardens', null, null, null, null, null, null, null::date, null::date, null::date, 'Third Saturday of the month, 9am', 'free', null, null, 'Free', null, false, 'https://sbg.nparks.gov.sg/events/guided-tours/', 'Singapore Botanic Gardens', '2026-12-25'::date, null, null, null),
    ('research:orchid-garden', 'place', 'National Orchid Garden', 'A garden full of orchids, $5 if you live here.', 'The ticketed orchid garden inside the Botanic Gardens. Children under 12 go in free.', 'outdoor', 'garden', null, 'National Orchid Garden', 'Singapore Botanic Gardens (National Orchid Garden)', null, 'Tanglin', 'central', 1.312767, 103.813725, null::date, null::date, null::date, '8.30am to 7pm daily, last entry 6pm', 'paid', 5, 15, '$5 for locals, $15 standard', null, false, 'https://sbg.nparks.gov.sg/attractions/national-orchid-garden/', 'Singapore Botanic Gardens', '2026-12-25'::date, null, null, null),
    ('research:rainforest-wild', 'place', 'Rainforest Wild Adventure', 'A rainforest park made for climbing and exploring, not just looking.', 'A wildlife park in Mandai built around forest trails and adventure activities, with an East and a West zone.', 'outdoor', 'attraction', null, 'Rainforest Wild Adventure', '80 Mandai Lake Road Rainforest Wild Adventure East Singapore 729826', '729826', 'Central Water Catchment', 'north', 1.403791, 103.788406, null::date, null::date, '2025-03-12'::date, '9am to 6pm daily, last entry 5pm', 'paid', 45, 55, '$45 to $55 for adults; residents may pay less', null, false, 'https://www.mandai.com/en/tickets-and-passes/single-attractions/rainforest-wild-adventure.html', 'Mandai Wildlife Reserve', '2026-12-25'::date, null, null, null),
    ('research:kayak-ubin-mangrove', 'event', 'Kayak through Pulau Ubin’s mangroves', 'Paddle between the mangroves on Pulau Ubin with a guide.', 'A guided kayak trip through the mangroves of Pulau Ubin. Kayaks and guides are included.', 'outdoors', null, (select id from public.places where slug = 'pulau-ubin'), 'Pulau Ubin', null, null, null, null, null, null, null::date, null::date, null::date, 'Book a date with the operator', 'paid', 79.5, null, '$79.50 adults, $59 children, before GST', 7, false, 'https://adventures.asiandetours.com/mangrove-kayaking-adventures/', 'Asian Detours', '2026-12-25'::date, null, null, null),
    ('research:kayak-ubin-rivers', 'event', 'Two rivers kayak trail, Pulau Ubin', 'Follow two of Ubin’s quiet rivers by kayak.', 'A guided kayak trip up two rivers on Pulau Ubin.', 'outdoors', null, (select id from public.places where slug = 'pulau-ubin'), 'Pulau Ubin', null, null, null, null, null, null, null::date, null::date, null::date, 'Book a date with the operator', 'paid', 105, null, '$105 adults, $75 under 12', null, false, 'https://kayakasia.org/trips/pulau_ubin_kayaking_trips_2rivers/', 'Kayakasia', '2026-12-25'::date, null, null, null),
    ('research:marina-kayak', 'event', 'Marina Cityscape kayak trip', 'See the Marina skyline from a kayak.', 'A guided paddle from the Water Sports Centre towards the Singapore Flyer. Equipment and light refreshments are included.', 'sports_fitness', null, (select id from public.places where slug = 'kallang-water-sports-centre'), 'Kallang Water Sports Centre', null, null, null, null, null, null, null::date, null::date, null::date, 'Selected dates. Check the page', 'paid', 50, null, '$50 adults, $45 children, students and seniors', null, false, 'https://www.sportshub.com.sg/sport-fitness/kayakcanoe/marina-cityscape-kayak-excursion', 'The Kallang', '2026-12-25'::date, null, null, null),
    ('research:kayak-rental', 'event', 'Rent a kayak at Kallang Basin', 'Two hours on the water from $14, with no certificate needed.', 'Rent a kayak or canoe for two hours. You need no certificate for the basic boats.', 'sports_fitness', null, (select id from public.places where slug = 'kallang-water-sports-centre'), 'Kallang Water Sports Centre', null, null, null, null, null, null, null::date, null::date, null::date, '9am to 8pm, closed Tuesdays', 'paid', 14, 18, '$14 to $18 for two hours', null, false, 'https://www.sportshub.com.sg/kayak-canoe-rental', 'The Kallang', '2026-12-25'::date, null, null, null),
    ('research:parkrun-ecp', 'event', 'East Coast Park parkrun', 'A free, friendly 5k where walking is fine too.', 'A free weekly 5k run by volunteers. Register once on the parkrun website and bring your barcode.', 'sports_fitness', null, (select id from public.places where slug = 'east-coast-park'), 'East Coast Park, Car Park B1', null, null, null, null, null, null, null::date, null::date, null::date, 'Saturdays, 7.30am', 'free', null, null, 'Free', null, false, 'https://www.parkrun.sg/eastcoastpark/', 'parkrun Singapore', '2026-12-25'::date, null, null, null),
    ('research:parkrun-bishan', 'event', 'Bishan parkrun', 'Start the weekend with a free 5k by the river.', 'A free weekly 5k run by volunteers. Register once on the parkrun website and bring your barcode.', 'sports_fitness', null, (select id from public.places where slug = 'bishan-ang-mo-kio-park'), 'Bishan-Ang Mo Kio Park', null, null, null, null, null, null, null::date, null::date, null::date, 'Saturdays, 7.30am', 'free', null, null, 'Free', null, false, 'https://www.parkrun.sg/bishan/', 'parkrun Singapore', '2026-12-25'::date, null, null, null),
    ('research:parkrun-bedok', 'event', 'Bedok Reservoir parkrun', 'A free 5k beside the reservoir, with no pressure on time.', 'A free weekly 5k run by volunteers. Register once on the parkrun website and bring your barcode.', 'sports_fitness', null, (select id from public.places where slug = 'bedok-reservoir-park'), 'Bedok Reservoir Park', null, null, null, null, null, null, null::date, null::date, null::date, 'Saturdays. Check the start time', 'free', null, null, 'Free', null, false, 'https://www.parkrun.sg/bedokreservoir/', 'parkrun Singapore', '2026-12-25'::date, null, null, null),
    ('research:climb-central-kallang', 'place', 'Climb Central Kallang', 'A first climb with entry and gear in one price.', 'A climbing gym at Kallang. The first-timer set covers registration, entry and equipment.', 'sport', 'climbing', null, 'Climb Central Kallang', '1 Stadium Place Singapore 397628', '397628', 'Kallang', 'central', 1.303075, 103.87315, null::date, null::date, null::date, null, 'paid', 38.2, 38.2, '$38.20 for a first visit with gear', null, false, 'https://www.climbcentral.sg/entry-rates-updated', 'Climb Central', '2026-12-25'::date, null, null, null),
    ('research:boulder-planet-sembawang', 'place', 'Boulder Planet Sembawang', 'Two weeks of climbing and a first class for $55.', 'A walk-in bouldering gym in the north. The starter pack has a first class and two weeks of entry.', 'sport', 'climbing', null, 'Boulder Planet Sembawang', '604 Sembawang Road Singapore 758459', '758459', 'Sembawang', 'north', 1.441753, 103.824792, null::date, null::date, null::date, null, 'paid', 33, 33, '$33 single entry', null, false, 'https://www.boulderplanet.sg/first-time', 'Boulder Planet', '2026-12-25'::date, null, null, null),
    ('research:fit-bloc', 'place', 'Fit Bloc Kent Ridge', 'Pay once and climb all day near Kent Ridge.', 'A climbing gym in Science Park. One entry covers every part of the gym for the day.', 'sport', 'climbing', null, 'Fit Bloc Kent Ridge', '87 Science Park Drive Singapore 118260', '118260', 'Queenstown', 'central', 1.287744, 103.79037, null::date, null::date, null::date, null, 'paid', 28, 28, '$28 for the whole day', null, false, 'https://new.fitbloc.com/rates/', 'Fit Bloc', '2026-12-25'::date, null, null, null),
    ('research:forest-adventure', 'place', 'Forest Adventure', 'Climb through the treetops and zip across Bedok Reservoir.', 'A treetop obstacle course with zip lines beside Bedok Reservoir. The big course is for ages 12 and up who are at least 1.45m tall; there are smaller ones too.', 'outdoor', 'attraction', null, 'Forest Adventure', '825 Bedok North Street 5 479350', null, null, null, null, null, null::date, null::date, null::date, null, 'paid', 39.9, 49.9, '$39.90 to $49.90', null, false, 'https://www.forestadventure.com.sg/', 'Forest Adventure', '2026-12-25'::date, null, null, null),
    ('research:axe-factor', 'place', 'Axe Factor Sentosa', 'Two hours of throwing real axes at a target.', 'An axe throwing range at Mess Hall on Sentosa.', 'other', 'arcade', null, 'Axe Factor Sentosa', '2 Gunner Lane Mess Hall Singapore 099567', '099567', 'Southern Islands', 'central', 1.252715, 103.820877, null::date, null::date, null::date, null, 'paid', 38, null, 'From $38', 15, false, 'https://tickets.axefactor.com.sg/tours/singapore/singapore/axe-throwing-sentosa', 'Axe Factor', '2026-12-25'::date, null, null, null),
    ('research:fragment-room', 'place', 'The Fragment Room', 'Smash a crate of things on purpose, safely.', 'A rage room near Tai Seng. You get a crate of breakables and protective gear.', 'other', 'arcade', null, 'The Fragment Room', '490 MacPherson Road Singapore 368198', '368198', 'Geylang', 'central', 1.332086, 103.883299, null::date, null::date, null::date, '12pm to 10pm daily', 'paid', 32, 38, 'From $32 each in a group, $38 alone', 13, false, 'https://www.thefragmentroom.com/', 'The Fragment Room', '2026-12-25'::date, null, null, null),
    ('research:snow-city', 'place', 'Snow City', 'Real cold and real snow, with a jacket and boots included.', 'An indoor snow centre in Jurong East. Winter jackets and boots are part of the ticket.', 'sport', 'attraction', null, 'Snow City', '21 Jurong Town Hall Road Singapore 609433', '609433', 'Jurong East', 'west', 1.335116, 103.735117, null::date, null::date, null::date, 'From 10am daily', 'paid', 31, null, 'From $31 for two hours', null, false, 'https://www.snowcity.com.sg/operating-hours/', 'Snow City', '2026-12-25'::date, null, null, null),
    ('research:hydrodash', 'place', 'HydroDash', 'A floating obstacle course on the sea.', 'An inflatable water park off Palawan Beach on Sentosa.', 'sport', 'water_sports', null, 'HydroDash', 'Palawan Beach', null, null, null, 1.247984, 103.822175, null::date, null::date, null::date, null, 'paid', 30, 50, '$30 for one hour, $50 for two', null, false, 'https://www.sentosa.com.sg/en/things-to-do/attractions/hydrodash/', 'Sentosa', '2026-12-25'::date, null, null, null),
    ('research:mega-adventure', 'place', 'Mega Adventure', 'Zip line, climb and jump by Siloso Beach.', 'A zip line and climbing park above Siloso Beach on Sentosa.', 'outdoor', 'attraction', null, 'Mega Adventure', '10A Siloso Beach Walk Singapore 099008', '099008', 'Southern Islands', 'central', 1.256956, 103.814317, null::date, null::date, null::date, null, 'paid', 18, 59, '$18 bounce, $59 zip line', null, false, 'https://sg.megaadventure.com/', 'Mega Adventure', '2026-12-25'::date, null, null, null),
    ('research:sandbox-vr', 'place', 'Sandbox VR Orchard Central', 'Your group walks around inside the same virtual world.', 'Full-body virtual reality for two to six people. Some games are rated 16 or 18.', 'other', 'vr', null, 'Sandbox VR Orchard Central', '181 Orchard Road Singapore 238896', '238896', 'Orchard', 'central', 1.300839, 103.839435, null::date, null::date, null::date, 'Mon to Thu from 10.50am, Fri to Sun from 9.50am', 'paid', 48, 65, '$48 to $65 each', null, false, 'https://sandboxvr.com/sg/singapore/location?lang=en', 'Sandbox VR', '2026-12-25'::date, null, null, null),
    ('research:lost-sg', 'place', 'LOST SG', 'Five private escape rooms a short walk from Dhoby Ghaut.', 'Five private escape rooms at GR.iD near Dhoby Ghaut.', 'other', 'escape_room', null, 'LOST SG', '1 Selegie Road Singapore 188306', '188306', 'Rochor', 'central', 1.300108, 103.849264, null::date, null::date, null::date, null, 'paid', 23.9, null, 'From $23.90 each', null, false, 'https://lost.sg/', 'LOST SG', '2026-12-25'::date, null, null, null),
    ('research:king-and-pawn', 'place', 'King and the Pawn', 'A games bar where the staff help you pick what to play.', 'A board game cafe and bar near Bugis. The game charge depends on the day. If you do not play, you do not pay it.', 'cafe', 'cafe', null, 'King and the Pawn', '17 Purvis Street Singapore 188596', '188596', 'Downtown Core', 'central', 1.296468, 103.855547, null::date, null::date, null::date, 'Closed Mondays; evenings on weekdays, from 11am on weekends', 'paid', 10, 15, '$10 to $15 to play', null, false, 'https://www.kingandthepawn.com/', 'King and the Pawn', '2026-12-25'::date, null, null, null),
    ('research:riso-workshop', 'event', 'Let’s Riso! print workshop', 'Make your own layered colour prints on a risograph.', 'A three-hour beginners’ class in risograph printing. You take your prints home.', 'arts_culture', null, null, 'Knuckles & Notch', '261 Waterloo Street Singapore 180261', '180261', 'Rochor', 'central', 1.298788, 103.851967, null::date, null::date, null::date, 'Selected dates. Check the shop', 'paid', 88, 88, '$88', null, true, 'https://shop.knucklesandnotch.com/category/risograph-workshops', 'Knuckles & Notch', '2026-12-25'::date, null, null, null),
    ('research:crafune', 'place', 'Crafune Haji Lane', 'Stitch your own leather cardholder in one sitting.', 'A leather studio on Haji Lane. The three-hour cardholder class needs no experience.', 'workshop', 'workshop', null, 'Crafune Haji Lane', '38A Haji Lane Singapore 189231', '189231', 'Rochor', 'central', 1.300979, 103.85902, null::date, null::date, null::date, 'Book a class', 'paid', 75, 95, '$75 to $95 for the cardholder class', 12, false, 'https://crafune.com/products/cardholder-workshop', 'Crafune', '2026-12-25'::date, null, null, null),
    ('research:maison-21g', 'place', 'Maison 21G Duxton', 'Mix a perfume of your own and take the bottle home.', 'A perfume house on Duxton Hill that runs one-hour classes in mixing your own scent.', 'workshop', 'workshop', null, 'Maison 21G Duxton', '3 Duxton Hill Singapore 089589', '089589', 'Outram', 'central', 1.279428, 103.842983, null::date, null::date, null::date, 'Book a class', 'paid', 180, 180, '$180, 30ml bottle included', null, false, 'https://www.maison21g.com/sg/perfume-workshop-detail/perfume-creation', 'Maison 21G', '2026-12-25'::date, null, null, null),
    ('research:food-playground', 'place', 'Food Playground', 'Cook local dishes yourself in the middle of Chinatown.', 'Hands-on cooking classes in a Chinatown shophouse. The menu changes with the day.', 'workshop', 'workshop', null, 'Food Playground', '24A Sago Street Singapore 059020', '059020', 'Outram', 'central', 1.281921, 103.844149, null::date, null::date, null::date, '9.30am to 12.30pm, book first', 'paid', 120, 150, '$120 each for two or more, $150 for one', null, false, 'https://www.foodplayground.com.sg/cultural-cooking-class.html', 'Food Playground', '2026-12-25'::date, null, null, null),
    ('research:makeit-punggol', 'place', 'MakeIT at Punggol Regional Library', 'A maker space inside a library.', 'The maker space at Punggol Regional Library, with programmes and equipment for making things.', 'other', 'library', null, 'MakeIT at Punggol Regional Library', '1 Punggol Drive Singapore 828629', '828629', 'Punggol', 'north-east', 1.408668, 103.905221, null::date, null::date, null::date, 'Wed to Sun, 12pm to 8.30pm, closed public holidays', null, null, null, null, null, true, 'https://www.nlb.gov.sg/main/visit-us/our-libraries-and-locations/libraries/punggol-regional-library/library-services', 'National Library Board', '2026-12-25'::date, null, null, null),
    ('research:repair-kopitiam', 'event', 'Repair Kopitiam', 'Bring something broken and learn to fix it with a volunteer.', 'Volunteers show you how to mend your own things. It runs at several places around Singapore. Book a slot first.', 'environment', null, null, 'Our Tampines Hub and other sites', '1 Tampines Walk Singapore 528523', '528523', 'Tampines', 'east', 1.353547, 103.940381, null::date, null::date, null::date, 'Last Sunday of the month, 10am to 4pm', null, null, null, null, null, true, 'https://repairkopitiam.sg/event', 'Repair Kopitiam', '2026-12-25'::date, null, null, null),
    ('research:dignity-kitchen', 'place', 'Dignity Kitchen', 'A food court where people with disabilities run the stalls.', 'A social enterprise food court. The stalls sell local favourites such as claypot rice, rojak and nasi padang.', 'hawker', 'hawker', null, 'Dignity Kitchen', '69 Boon Keng Road Singapore 339772', '339772', 'Kallang', 'central', 1.317147, 103.862497, null::date, null::date, null::date, '8am to 3pm, Monday to Saturday', null, null, null, null, null, true, 'https://www.projectdignity.sg/dignity-kitchen', 'Project Dignity', '2026-12-25'::date, null, null, null),
    ('research:tea-chapter', 'place', 'Tea Chapter', 'Learn to brew and pour Chinese tea properly.', 'A traditional Chinese tea house on Neil Road. It also runs tea workshops.', 'cafe', 'cafe', null, 'Tea Chapter', '9 Neil Road Singapore 088808', '088808', 'Outram', 'central', 1.280085, 103.843629, null::date, null::date, null::date, 'Book workshops first', 'paid', 40, null, 'Tea workshops from $40 before charges', null, false, 'https://www.teachapter.com/pages/tea-house', 'Tea Chapter', '2026-12-25'::date, null, null, null),
    ('research:foreword-enabling', 'place', 'Foreword Coffee, Enabling Village', 'Coffee roasted and served by a team that includes people with disabilities.', 'A roastery and cafe at Enabling Village. It trains and hires people with disabilities.', 'cafe', 'cafe', null, 'Foreword Coffee, Enabling Village', '20 Lengkok Bahru Singapore 159053', '159053', 'Bukit Merah', 'central', 1.286862, 103.813904, null::date, null::date, null::date, null, null, null, null, null, null, false, 'https://enablingvillage.sg/tenants/foreword-coffee-roasters-and-academy/', 'Enabling Village', '2026-12-25'::date, null, null, null),
    ('research:wardah-books', 'place', 'Wardah Books', 'A quiet bookshop a few steps from Sultan Mosque.', 'An independent bookshop in Kampong Gelam for Islamic history, philosophy and Sufism.', 'shopping', 'community_space', null, 'Wardah Books', '58 Bussorah Street Singapore 199474', '199474', 'Rochor', 'central', 1.301572, 103.859455, null::date, null::date, null::date, 'From 10am on weekdays, from 9am on weekends', 'free', null, null, 'Free to browse', null, true, 'https://wardahbooks.com/pages/getting-here', 'Wardah Books', '2026-12-25'::date, null, null, null),
    ('research:city-book-room', 'place', 'City Book Room', 'A small publisher’s own shop, strong on local writing.', 'An independent bookshop and publisher in Joo Chiat for local literature, history and social issues.', 'shopping', 'community_space', null, 'City Book Room', '387 Joo Chiat Road Singapore 427623', '427623', 'Marine Parade', 'central', 1.30796, 103.90383, null::date, null::date, null::date, '11am to 6pm, closed Tuesdays', 'free', null, null, 'Free to browse', null, true, 'https://citybookroom.com/en/pages/about-us', 'City Book Room', '2026-12-25'::date, null, null, null),
    ('research:bookbar', 'place', 'BookBar at Tiong Bahru', 'Local and Asian books, coffee and author talks in one room.', 'A bookshop and cafe for local and Asian writers. It says it opens at Tiong Bahru Community Centre in January 2027.', 'cafe', 'cafe', null, 'BookBar at Tiong Bahru', '67A Eu Chin Street Singapore 169715', '169715', 'Bukit Merah', 'central', 1.283453, 103.831883, null::date, null::date, null::date, 'Opening January 2027. Check before you go', null, null, null, null, null, false, 'https://www.bookbar.sg/contact', 'BookBar', '2026-12-25'::date, null, null, null),
    ('research:analog-vault', 'place', 'The Analog Vault', 'Dig through jazz, electronic and Japanese records in a warehouse unit.', 'A record shop at Midview City with jazz, soul, electronic and Japanese music.', 'shopping', 'community_space', null, 'The Analog Vault', '26 Sin Ming Lane Singapore 573971', '573971', 'Bishan', 'central', 1.359483, 103.833964, null::date, null::date, null::date, 'Thursday to Saturday, 1pm to 7pm', 'free', null, null, 'Free to browse', null, true, 'https://theanalogvault.com/pages/about-us', 'The Analog Vault', '2026-12-25'::date, null, null, null),
    ('research:balestier-film-trail', 'place', 'Balestier Faith, Film and Food Trail', 'Walk past the old studio where Malay films were made.', 'A self-guided walk of 2.3km with 11 stops. It passes temples, food and the former Malay Film Productions studio.', 'outdoor', 'landmark', null, 'Balestier Faith, Film and Food Trail', 'Balestier Road', null, 'Novena', 'central', 1.32155, 103.852891, null::date, null::date, null::date, 'Any time, about 1.5 hours', 'free', null, null, 'Free', null, true, 'https://www.roots.gov.sg/places/places-landing/trails/Balestier-Heritage-Trail-Faith-Film-and-Food', 'National Heritage Board', '2026-12-25'::date, null, null, null),
    ('research:tiong-bahru-trail', 'place', 'Tiong Bahru Heritage Trail', 'Look for the horseshoe-shaped block and the dancing girl.', 'A self-guided walk with 13 stops around the old Tiong Bahru estate.', 'outdoor', 'landmark', null, 'Tiong Bahru Heritage Trail', 'Seng Poh Road', null, 'Bukit Merah', 'central', 1.284841, 103.832928, null::date, null::date, null::date, 'Any time', 'free', null, null, 'Free', null, false, 'https://www.roots.gov.sg/places/places-landing/trails/tiong-bahru-heritage-trail', 'National Heritage Board', '2026-12-25'::date, null, null, null),
    ('research:kampong-life-trail', 'place', 'Bukit Timah Kampong Life Trail', 'Trace the village life that used to be here.', 'A self-guided walk of about 3km that takes in the old railway station and Hoon San Temple.', 'outdoor', 'landmark', null, 'Bukit Timah Railway Station', '5 King Albert Park Singapore 598290', '598290', 'Bukit Timah', 'central', 1.333556, 103.780014, null::date, null::date, null::date, 'Any time', 'free', null, null, 'Free', null, true, 'https://www.roots.gov.sg/places/places-landing/trails/Bukit-Timah-Heritage-Trail-Kampong-Life-Trail', 'National Heritage Board', '2026-12-25'::date, null, null, null),
    ('research:es-devlin', 'event', 'Es Devlin: A Memory Palace', 'A big retrospective made for this building, new to Southeast Asia.', 'A large exhibition by Es Devlin in the Level 3 galleries. Ticket prices were not out when we checked.', 'arts_culture', null, (select id from public.places where slug = 'artscience-museum'), 'ArtScience Museum', null, null, null, null, null, null, '2027-01-23'::date, '2027-08-10'::date, null::date, null, null, null, null, null, null, false, 'https://www.marinabaysands.com/museum/exhibitions/es-devlin.html', 'ArtScience Museum', '2026-12-25'::date, null, null, null),
    ('research:more-than-human', 'event', 'More than Human: Making with the Living World', 'A show about making things together with the living world.', 'An exhibition in the Basement 2 galleries. Guided tours need a ticket for the same day.', 'arts_culture', null, (select id from public.places where slug = 'artscience-museum'), 'ArtScience Museum', null, null, null, null, null, null, '2026-11-28'::date, '2027-05-16'::date, null::date, '9am to 6pm daily, last entry 5pm', 'paid', 19.5, 22, 'From $19.50 residents, $22 tourists', null, false, 'https://www.marinabaysands.com/museum/exhibitions/more-than-human.html', 'ArtScience Museum', '2026-12-25'::date, null, null, null),
    ('research:how-we-remember', 'event', 'Lost & Found: How We Remember', 'Contemporary art in a working port warehouse, about what we hold on to.', 'An exhibition on memory at the Singapore Art Museum’s space in a port warehouse.', 'arts_culture', null, null, 'SAM at Tanjong Pagar Distripark', '39 Keppel Road Singapore 089065', '089065', 'Bukit Merah', 'central', 1.271878, 103.836752, '2026-11-27'::date, '2027-04-18'::date, null::date, '10am to 7pm daily', 'varies', null, null, 'Free for Singaporeans and PRs', null, false, 'https://www.singaporeartmuseum.sg/art-events/exhibitions/how-we-remember', 'Singapore Art Museum', '2026-12-25'::date, null, null, null),
    ('research:lai-foong-moi', 'event', 'Lai Foong Moi: Crossings', 'Her first solo show in 60 years.', 'Paintings by the Nanyang artist Lai Foong Moi, in the City Hall Wing.', 'arts_culture', null, (select id from public.places where slug = 'national-gallery-singapore'), 'National Gallery Singapore', null, null, null, null, null, null, '2026-08-14'::date, '2027-10-03'::date, null::date, null, 'varies', null, null, 'Needs a general admission ticket', null, false, 'https://www.nationalgallery.sg/sg/en/exhibitions/Lai-Foong-Moi-Crossings.html', 'National Gallery Singapore', '2026-12-25'::date, null, null, null),
    ('research:fan-chang-tien', 'event', 'Fan Chang Tien: Rhythm of the Southern Brush', 'A major show for one of Singapore’s ink masters. It ends 31 January.', 'Ink paintings by Fan Chang Tien in the Wu Guanzhong Gallery.', 'arts_culture', null, (select id from public.places where slug = 'national-gallery-singapore'), 'National Gallery Singapore', null, null, null, null, null, null, '2026-10-16'::date, '2027-01-31'::date, null::date, null, null, null, null, null, null, false, 'https://www.nationalgallery.sg/sg/en/exhibitions/Fan-Chang-Tien-Rhythm-of-the-Southern-Brush.html', 'National Gallery Singapore', '2026-12-25'::date, null, null, null),
    ('research:sacred-caves', 'event', 'Sacred Caves: Dunhuang, Buddhism and the Silk Road', 'The Buddhist caves of the Silk Road, brought to Singapore.', 'An exhibition about the Buddhist caves of Dunhuang and the Silk Road.', 'arts_culture', null, (select id from public.places where slug = 'asian-civilisations-museum'), 'Asian Civilisations Museum', null, null, null, null, null, null, '2026-09-25'::date, '2027-03-07'::date, null::date, null, 'paid', null, null, 'Needs an all-access ticket', null, false, 'https://www.acm.nhb.gov.sg/whats-on/exhibitions/sacred-caves-dunhuang-buddhism-and-the-silk-road', 'Asian Civilisations Museum', '2026-12-25'::date, null, null, null),
    ('research:crosscurrents', 'event', 'Crosscurrents: masterpieces from the Louvre', 'Mughal, Safavid and Ottoman treasures from the Louvre, here until January.', 'Art from three great empires, on loan from the Musée du Louvre.', 'arts_culture', null, (select id from public.places where slug = 'asian-civilisations-museum'), 'Asian Civilisations Museum', null, null, null, null, null, null, '2026-06-19'::date, '2027-01-24'::date, null::date, null, 'varies', null, null, 'Free for Singaporeans and PRs', null, false, 'https://www.acm.nhb.gov.sg/whats-on/overview?category=exhibitions', 'Asian Civilisations Museum', '2026-12-25'::date, null, null, null),
    ('research:sherlock-holmes', 'event', 'The Official Sherlock Holmes Experience', 'Solve a case inside the National Museum.', 'A ticketed game inside the National Museum. The ticket does not include the museum’s galleries.', 'games_hobbies', null, (select id from public.places where slug = 'national-museum-of-singapore'), 'National Museum of Singapore', null, null, null, null, null, null, '2026-12-17'::date, '2027-10-08'::date, null::date, null, 'paid', 15, 39, '$29 to $39, students $19, ages 4 to 12 $15', null, false, 'https://www.nationalmuseum.nhb.gov.sg/whats-on/programme/the-official-sherlock-holmes-experience/events', 'National Museum of Singapore', '2026-12-25'::date, null, null, null),
    ('research:shipped-vessels', 'event', 'SHIPPED! Vessels of Taste', 'Food and ships in one free show, made with the Museum of Food.', 'A free exhibition about food and the sea, made with the Museum of Food.', 'food', null, null, 'ArCH Square', '125 Jalan Sultan Singapore 199011', '199011', 'Rochor', 'central', 1.304468, 103.860223, '2026-10-31'::date, '2027-03-31'::date, null::date, '10am to 6pm, Wednesday to Sunday', 'free', null, null, 'Free', null, false, 'https://www.heritage.sg/arch-square/exhibitions/shipped-vessels-of-taste', 'National Heritage Board', '2026-12-25'::date, null, null, null),
    ('research:vietnamese-art', 'event', 'Lines of Inquiry: Vietnamese art', 'A free show of Vietnamese art on a university campus.', 'Vietnamese art from a university collection, at NUS Museum.', 'arts_culture', null, (select id from public.places where slug = 'nus-museum'), 'NUS Museum', null, null, null, null, null, null, '2026-10-21'::date, '2027-06-27'::date, null::date, null, 'free', null, null, 'Free', null, true, 'https://museum.nus.edu.sg/whats-on/', 'NUS Museum', '2026-12-25'::date, null, null, null),
    ('research:print-show', 'event', 'The Print Show 2027: Cosmos & Constellations', 'A whole show about prints, with two days of talks in January.', 'STPI’s yearly print show, with talks on 22 and 23 January.', 'arts_culture', null, null, 'STPI', '41 Robertson Quay Singapore 238236', '238236', 'Singapore River', 'central', 1.291049, 103.840265, '2027-01-21'::date, '2027-02-13'::date, null::date, null, null, null, null, null, null, false, 'https://www.stpi.com.sg/whats-on/the-print-show-and-symposium-2027-cosmos-and-constellations', 'STPI', '2026-12-25'::date, null, null, null),
    ('research:light-to-night', 'event', 'Light to Night Singapore 2027', 'The Civic District after dark, lit up with art.', 'Art, light and performances around the Civic District. Entry is free, with some ticketed shows.', 'arts_culture', null, null, 'Civic District', '1 St Andrew’s Road Singapore 178957', '178957', 'Downtown Core', 'central', 1.290752, 103.851769, '2027-01-15'::date, '2027-01-31'::date, null::date, null, 'free', null, null, 'Free', null, false, 'https://www.artweek.sg/saw-events/light-to-night-singapore-2027-pop-power-play', 'Singapore Art Week', '2026-12-25'::date, null, null, null),
    ('research:spring-blossoms', 'event', 'Spring Blossoms at Flower Dome', 'Peach blossoms and kumquats for the Year of the Goat.', 'The Lunar New Year flower display inside Flower Dome.', 'outdoors', null, (select id from public.places where slug = 'gardens-by-the-bay'), 'Flower Dome', null, null, null, null, null, null, '2027-01-15'::date, '2027-02-28'::date, null::date, '9am to 9pm', null, null, null, null, null, false, 'https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events/spring-blossoms.html', 'Gardens by the Bay', '2026-12-25'::date, null, null, null),
    ('research:disney-floral', 'event', 'Disney Garden of Wonder', 'A Disney-themed garden at Floral Fantasy, until 14 March.', 'A Disney-themed flower display at Floral Fantasy.', 'outdoors', null, (select id from public.places where slug = 'gardens-by-the-bay'), 'Floral Fantasy, Gardens by the Bay', null, null, null, null, null, null, '2026-06-08'::date, '2027-03-14'::date, null::date, null, null, null, null, null, null, false, 'https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events/disney-garden-of-wonder-at-floral-fantasy.html', 'Gardens by the Bay', '2026-12-25'::date, null, null, null),
    ('research:all-things-new', 'event', 'All Things New 2027', 'A month of free shows by the bay to start the year.', 'Free programmes at Esplanade through January.', 'music_performance', null, (select id from public.places where slug = 'esplanade-theatres-on-the-bay'), 'Esplanade', null, null, null, null, null, null, '2027-01-01'::date, '2027-01-31'::date, null::date, null, 'free', null, null, 'Free', null, false, 'https://www.esplanade.com/whats-on/festivals-and-series', 'Esplanade', '2026-12-25'::date, null, null, null),
    ('research:fringe-festival', 'event', 'Singapore Fringe Festival 2027', 'Twelve days of fringe theatre in January.', 'A festival of theatre and performance in January. Check each show for its price and age advice.', 'music_performance', null, (select id from public.places where slug = 'esplanade-theatres-on-the-bay'), 'Esplanade', null, null, null, null, null, null, '2027-01-13'::date, '2027-01-24'::date, null::date, null, 'varies', null, null, null, null, false, 'https://www.esplanade.com/whats-on/festivals-and-series', 'Esplanade', '2026-12-25'::date, null, null, null),
    ('research:huayi', 'event', 'Huayi Chinese Festival of Arts 2027', 'Ten days of new Chinese theatre, music and dance.', 'Esplanade’s Chinese arts festival, with paid shows and free ones.', 'music_performance', null, (select id from public.places where slug = 'esplanade-theatres-on-the-bay'), 'Esplanade', null, null, null, null, null, null, '2027-02-19'::date, '2027-02-28'::date, null::date, null, 'varies', null, null, 'Some shows are free', null, false, 'https://www.esplanade.com/whats-on/festivals-and-series/huayi-chinese-festival-of-arts/2027', 'Esplanade', '2026-12-25'::date, null, null, null),
    ('research:pongal', 'event', 'Pongal open house', 'See a harvest festival celebrated in Little India.', 'Pongal celebrations at the Indian Heritage Centre, with street lights around Little India.', 'community', null, null, 'Indian Heritage Centre', '5 Campbell Lane Singapore 209924', '209924', 'Rochor', 'central', 1.305681, 103.852252, '2027-01-14'::date, '2027-01-17'::date, null::date, null, null, null, null, null, null, false, 'https://www.visitsingapore.com/whats-happening/all-happenings/festivals/pongal-festival/', 'Singapore Tourism Board', '2026-12-25'::date, null, null, null),
    ('research:tinkamakefest', 'event', 'Tink-A-Make-Fest', 'Three days of making and tinkering at the Science Centre.', 'A weekend for people who like to build things.', 'tech_innovation', null, (select id from public.places where slug = 'singapore-science-centre'), 'Science Centre Singapore', null, null, null, null, null, null, '2027-01-22'::date, '2027-01-24'::date, null::date, null, null, null, null, null, null, false, 'https://www.science.edu.sg/', 'Science Centre Singapore', '2026-12-25'::date, null, null, null),
    ('research:stargazing', 'event', 'Stargazing at the Observatory', 'A planetarium show, then a real look through the telescopes.', 'An evening at the Science Centre’s Observatory. The telescope part depends on the weather.', 'education', null, (select id from public.places where slug = 'singapore-science-centre'), 'Science Centre Observatory', null, null, null, null, null, null, null::date, null::date, null::date, 'Fridays, 7.30pm to 10pm, not on public holidays', 'paid', null, null, 'Ticketed. Check the price', null, true, 'https://www.science.edu.sg/whats-on/workshops-activities/stargazing', 'Science Centre Singapore', '2026-12-25'::date, null, null, null),
    ('research:money-town', 'event', 'Money Town: Make It Count!', 'A play exhibition that teaches children what money is for.', 'For children aged five to nine. It is a special exhibition at the Children’s Museum.', 'education', null, null, 'Children’s Museum Singapore', '23B Coleman Street Singapore 179807', '179807', 'Museum', 'central', 1.292845, 103.848705, null::date, '2029-01-31'::date, null::date, null, null, null, null, null, null, false, 'https://www.heritage.sg/childrensmuseum/whatson/exhibitions/2026_11---money-town-make-it-count', 'Children’s Museum Singapore', '2026-12-25'::date, null, null, null),
    ('research:romeo-juliet', 'event', 'Shakespeare in the Park: Romeo & Juliet', 'Romeo & Juliet returns to Fort Canning Park after 11 years.', 'Singapore Repertory Theatre brings Romeo & Juliet to Fort Canning Park. The closing date was not listed when we checked.', 'music_performance', null, (select id from public.places where slug = 'fort-canning-park'), 'Fort Canning Park', null, null, null, null, null, null, '2027-05-05'::date, null::date, null::date, null, null, null, null, null, null, false, 'https://www.srt.com.sg/', 'Singapore Repertory Theatre', '2026-12-25'::date, null, null, null),
    ('research:archery-tag', 'event', 'Combat Archery Tag', 'Dodgeball, but with foam-tipped arrows.', 'Team games with bows and foam-tipped arrows in an air-conditioned hall.', 'sports_fitness', null, null, 'FunEmpire HQ', '29 Playfair Road Singapore 367992', '367992', 'Toa Payoh', 'central', 1.334497, 103.88608, null::date, null::date, null::date, 'Book a session', 'paid', 25, null, 'From $25 each', null, false, 'https://www.combatarchery.sg/', 'Combat Archery Tag', '2026-12-25'::date, null, null, null),
    ('research:singapore-history-gallery', 'event', 'The new Singapore History Gallery', 'The nation’s story, rebuilt and reopened in October.', 'The National Museum’s main history gallery reopened after a full makeover.', 'arts_culture', null, (select id from public.places where slug = 'national-museum-of-singapore'), 'National Museum of Singapore', null, null, null, null, null, null, null::date, null::date, '2026-10-10'::date, 'During museum hours. Check the page', 'varies', null, null, 'Free for Singaporeans and PRs', null, false, 'https://www.nationalmuseum.nhb.gov.sg/whats-on/view-all', 'National Museum of Singapore', '2026-12-25'::date, null, null, null),
    ('research:chess-asia-square', 'event', 'Social chess after work', 'Sit down opposite a stranger and play. All levels, free.', 'A free chess meetup at the outdoor tables beside Asia Square Tower 1. Look for the boards. Beginners are matched with someone of a similar level.', 'games_hobbies', null, null, 'Asia Square Tower 1', '8 Marina View Singapore 018960', '018960', 'Downtown Core', 'central', 1.27879, 103.85126, null::date, null::date, null::date, 'Most weeks, usually Wednesday from 6.30pm. Check the next date', 'free', null, null, 'Free', null, true, 'https://www.meetup.com/singapore-chess-meetup/', 'Singapore Chess Meetup', '2026-12-25'::date, null, null, null),
    ('research:chess-queenstown-cc', 'event', 'Queenstown Chess Club', 'A community club with its own chess room, every Sunday.', 'A weekly chess club at Queenstown Community Club. You join for the year through onePA.', 'games_hobbies', null, null, 'Queenstown CC, Chess Room #01-09', '365 Commonwealth Avenue Singapore 149732', '149732', 'Queenstown', 'central', 1.29915, 103.801305, null::date, null::date, null::date, 'Sundays, 3pm to 7pm, not on public holidays', 'paid', null, null, 'Yearly membership. See the price on onePA', null, false, 'https://www.onepa.gov.sg/events/queenstown-scec-chess-club-membership-1-year-apr-2026-mar-2027-44596928', 'onePA', '2026-12-25'::date, null, null, null),
    ('research:chess-sg-saturday', 'event', 'Saturday speed chess tournaments', 'Rated rapid and blitz games, with prizes for beginners too.', 'Weekly rapid and blitz chess tournaments near Beauty World MRT, open to new and experienced players.', 'games_hobbies', null, null, 'Chess.sg Clubhouse, Bukit Timah Shopping Centre #18-01', '170 Upper Bukit Timah Road Singapore 588179', '588179', 'Bukit Timah', 'central', 1.34321, 103.77596, null::date, null::date, null::date, 'Saturdays. Sign up first', 'paid', null, null, 'Entry fee. Check when you sign up', null, false, 'https://www.meetup.com/singaporechess/', 'Chess.sg', '2026-12-25'::date, null, null, null),
    ('research:dice-decks-night', 'event', 'Dice & Decks board games night', 'Free board games and snacks, and someone to teach you the rules.', 'A friendly board games night run by young residents in Marsiling. Anyone can come, and beginners are welcome.', 'games_hobbies', null, null, 'Marsiling Zone 6 RN Centre', '102 Woodlands Street 13 730102', null, null, null, null, null, null::date, null::date, null::date, 'Fridays, 7pm to 10pm, not on public holidays. Check before you go', 'free', null, null, 'Free', null, true, 'https://www.meetup.com/dice-decksnight/', 'Dice & Decks Night', '2026-12-25'::date, null, null, null),
    ('research:dnd-cck-library', 'event', 'Dungeons & Dragons at the library', 'Try Dungeons & Dragons at a library, with people who run it.', 'A monthly Dungeons & Dragons session for teens and adults, run with The Legitimate Business. New players can register.', 'games_hobbies', null, null, 'Choa Chu Kang Public Library', '21 Choa Chu Kang Avenue 4 Singapore 689812', '689812', 'Choa Chu Kang', 'west', 1.38505, 103.7449, null::date, null::date, null::date, 'Fourth Saturday of the month. Register first', null, null, null, null, null, true, 'https://www.nlb.gov.sg/main/site/learnx/explore-communities/reading-communities', 'National Library Board', '2026-12-25'::date, null, null, null),
    ('research:silent-book-club', 'event', 'Silent Book Club Singapore', 'Bring any book, read quietly together, then chat if you like.', 'A book club with no set book. Half an hour to settle in, then ninety minutes of reading side by side. Places are limited.', 'education', null, null, 'Chai Tea, 16 Collyer Quay #02-08', '16 Collyer Quay Singapore 049318', '049318', 'Downtown Core', 'central', 1.28408, 103.85251, null::date, null::date, null::date, 'About one Saturday a month, 2pm to 4pm. Sign up first', null, null, null, 'No ticket. Please order a drink or snack', null, true, 'https://www.meetup.com/silent-book-club-singapore/', 'Silent Book Club Singapore', '2026-12-25'::date, null, null, null),
    ('research:singlit-book-club', 'event', 'Singapore Literature Book Club', 'Read a Singapore book, then talk about it with people who did too.', 'A monthly book club about Singapore writing, in English, for adults at the Central Public Library.', 'education', null, (select id from public.places where slug = 'national-library-building'), 'Central Public Library', '100 Victoria Street 188064', null, null, null, null, null, null::date, null::date, null::date, 'Monthly. Check the next session', null, null, null, null, null, false, 'https://www.nlb.gov.sg/main/site/learnx/explore-communities/explore-communities-content/Singapore-Literature-Book-Club', 'National Library Board', '2026-12-25'::date, null, null, null),
    ('research:library-book-clubs', 'event', 'Library book clubs near you', 'Dozens of clubs in four languages, for teens, adults and seniors.', 'The public libraries run book clubs in English, Chinese, Malay and Tamil. Pick a library close to you and check its next date.', 'education', null, null, 'Public libraries across Singapore', null, null, null, null, null, null, null::date, null::date, null::date, 'Different days at each library. See the list', null, null, null, null, null, false, 'https://readingnation.nlb.gov.sg/initiatives/book-clubs/', 'National Library Board', '2026-12-25'::date, null, null, null),
    ('research:brompton-rides', 'event', 'Brompton community rides', 'Easy group rides for folding bikes, often ending with food.', 'Group rides by the official Brompton community in Singapore. Routes and starting points change, so check the page.', 'outdoors', null, null, 'Starts at a different place each time', null, null, null, null, null, null, null::date, null::date, null::date, 'Every month or two. Check the next ride', null, null, null, null, null, false, 'https://www.meetup.com/brompton-singapore/', 'Brompton Singapore', '2026-12-25'::date, null, null, null),
    ('research:pokemon-gym-scape', 'place', 'Pokémon TCG Gym Deluxe', 'Card battles, beginner sessions and Mezastar machines.', 'An official Pokémon card game gym at *SCAPE, run by Rowell TCG. It has a shop, a play space and regular gym battles. Register before you go to play.', 'shopping', 'community_space', null, 'Pokémon TCG Gym Deluxe', '2 Orchard Link Singapore 237978', '237978', 'Orchard', 'central', 1.30121, 103.83566, null::date, null::date, null::date, '11am to 9pm daily, #03-01', 'varies', null, null, 'Free to look around; battles have an entry fee', null, false, 'https://www.scape.sg/visit-scape/directory/rowell-tcg/', '*SCAPE', '2026-12-25'::date, null, null, null)
  ) v
  on conflict (key) do nothing;
  
  -- Where they came from. A person opens these: none is read automatically until its terms are read.
  insert into public.radar_sources (name, kind, url) values
    ('Thow Kwang', 'organiser', 'https://thowkwang.com.sg/faq/'),
    ('The Intan', 'organiser', 'https://the-intan.com/contact/'),
    ('Singapore Musical Box Museum', 'museum', 'https://singaporemusicalboxmuseum.org/visitors-info/'),
    ('Haw Par Villa', 'organiser', 'https://www.hawparvilla.sg/hells-museum/'),
    ('Journeys', 'organiser', 'https://hellsmuseum-online.globaltix.com/attraction/journeys-to-hell-a-twilight-tour-of-haw-par-villa-hell-s-museum-37951'),
    ('Singapore Civil Defence Force', 'agency', 'https://www.scdf.gov.sg/home/community-and-volunteers/visit-scdf-establishments'),
    ('Indian Heritage Centre', 'organiser', 'https://www.indianheritage.gov.sg/en/plan-your-visit/location-opening-hours'),
    ('National Heritage Board', 'agency', 'https://www.heritage.sg/arch-square/exhibitions/shipped-vessels-of-taste'),
    ('PUB', 'agency', 'https://www.pub.gov.sg/Pages/NEWaterVisitorCentre.aspx'),
    ('Monetary Authority of Singapore', 'agency', 'https://www.mas.gov.sg/news/media-releases/2016/the-mas-gallery'),
    ('Parliament of Singapore', 'agency', 'https://www.parliament.gov.sg/visit-learn/parlconnect'),
    ('STPI', 'museum', 'https://www.stpi.com.sg/whats-on/the-print-show-and-symposium-2027-cosmos-and-constellations'),
    ('Objectifs', 'museum', 'https://www.objectifs.com.sg/'),
    ('Asian Film Archive', 'theatre', 'https://asianfilmarchive.org/event-calendar/the-storytellers-2013/'),
    ('Sentosa', 'attraction', 'https://www.sentosa.com.sg/en/things-to-do/attractions/hydrodash/'),
    ('NParks Rail Corridor', 'agency', 'https://railcorridor.nparks.gov.sg/bukit-timah-railway-station/'),
    ('Kong Meng San Phor Kark See Monastery', 'organiser', 'https://kmspks.org/visit/visiting-hours/'),
    ('The Live Turtle and Tortoise Museum', 'museum', 'https://www.turtle-tortoise.com/'),
    ('Jurong Frog Farm', 'organiser', 'https://jurongfrogfarm.com.sg/farm-activities/'),
    ('Kranji Countryside Association', 'organiser', 'https://kranjicountryside.com/latest-news/'),
    ('Ground-Up Initiative', 'organiser', 'https://www.groundupinitiative.org/'),
    ('NParks', 'agency', 'https://www.nparks.gov.sg/visit/parks/sungei-buloh-wetland-reserve/activities/nature-walks-tours'),
    ('Singapore Botanic Gardens', 'agency', 'https://sbg.nparks.gov.sg/attractions/national-orchid-garden/'),
    ('Mandai Wildlife Reserve', 'attraction', 'https://www.mandai.com/en/tickets-and-passes/single-attractions/rainforest-wild-adventure.html'),
    ('Asian Detours', 'organiser', 'https://adventures.asiandetours.com/mangrove-kayaking-adventures/'),
    ('Kayakasia', 'organiser', 'https://kayakasia.org/trips/pulau_ubin_kayaking_trips_2rivers/'),
    ('The Kallang', 'agency', 'https://www.sportshub.com.sg/kayak-canoe-rental'),
    ('parkrun Singapore', 'organiser', 'https://www.parkrun.sg/bedokreservoir/'),
    ('Climb Central', 'organiser', 'https://www.climbcentral.sg/entry-rates-updated'),
    ('Boulder Planet', 'organiser', 'https://www.boulderplanet.sg/first-time'),
    ('Fit Bloc', 'organiser', 'https://new.fitbloc.com/rates/'),
    ('Forest Adventure', 'attraction', 'https://www.forestadventure.com.sg/'),
    ('Axe Factor', 'organiser', 'https://tickets.axefactor.com.sg/tours/singapore/singapore/axe-throwing-sentosa'),
    ('The Fragment Room', 'organiser', 'https://www.thefragmentroom.com/'),
    ('Snow City', 'attraction', 'https://www.snowcity.com.sg/operating-hours/'),
    ('Mega Adventure', 'attraction', 'https://sg.megaadventure.com/'),
    ('Sandbox VR', 'organiser', 'https://sandboxvr.com/sg/singapore/location?lang=en'),
    ('LOST SG', 'organiser', 'https://lost.sg/'),
    ('King and the Pawn', 'organiser', 'https://www.kingandthepawn.com/'),
    ('Knuckles & Notch', 'organiser', 'https://shop.knucklesandnotch.com/category/risograph-workshops'),
    ('Crafune', 'organiser', 'https://crafune.com/products/cardholder-workshop'),
    ('Maison 21G', 'organiser', 'https://www.maison21g.com/sg/perfume-workshop-detail/perfume-creation'),
    ('Food Playground', 'organiser', 'https://www.foodplayground.com.sg/cultural-cooking-class.html'),
    ('National Library Board', 'library', 'https://readingnation.nlb.gov.sg/initiatives/book-clubs/'),
    ('Repair Kopitiam', 'organiser', 'https://repairkopitiam.sg/event'),
    ('Project Dignity', 'organiser', 'https://www.projectdignity.sg/dignity-kitchen'),
    ('Tea Chapter', 'organiser', 'https://www.teachapter.com/pages/tea-house'),
    ('Enabling Village', 'organiser', 'https://enablingvillage.sg/tenants/foreword-coffee-roasters-and-academy/'),
    ('Wardah Books', 'organiser', 'https://wardahbooks.com/pages/getting-here'),
    ('City Book Room', 'organiser', 'https://citybookroom.com/en/pages/about-us'),
    ('BookBar', 'organiser', 'https://www.bookbar.sg/contact'),
    ('The Analog Vault', 'organiser', 'https://theanalogvault.com/pages/about-us'),
    ('ArtScience Museum', 'museum', 'https://www.marinabaysands.com/museum/exhibitions/more-than-human.html'),
    ('Singapore Art Museum', 'museum', 'https://www.singaporeartmuseum.sg/art-events/exhibitions/how-we-remember'),
    ('National Gallery Singapore', 'museum', 'https://www.nationalgallery.sg/sg/en/exhibitions/Fan-Chang-Tien-Rhythm-of-the-Southern-Brush.html'),
    ('Asian Civilisations Museum', 'museum', 'https://www.acm.nhb.gov.sg/whats-on/overview?category=exhibitions'),
    ('National Museum of Singapore', 'museum', 'https://www.nationalmuseum.nhb.gov.sg/whats-on/view-all'),
    ('NUS Museum', 'museum', 'https://museum.nus.edu.sg/whats-on/'),
    ('Singapore Art Week', 'organiser', 'https://www.artweek.sg/saw-events/light-to-night-singapore-2027-pop-power-play'),
    ('Gardens by the Bay', 'attraction', 'https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events/disney-garden-of-wonder-at-floral-fantasy.html'),
    ('Esplanade', 'theatre', 'https://www.esplanade.com/whats-on/festivals-and-series/huayi-chinese-festival-of-arts/2027'),
    ('Singapore Tourism Board', 'agency', 'https://www.visitsingapore.com/whats-happening/all-happenings/festivals/pongal-festival/'),
    ('Science Centre Singapore', 'agency', 'https://www.science.edu.sg/whats-on/workshops-activities/stargazing'),
    ('Children’s Museum Singapore', 'museum', 'https://www.heritage.sg/childrensmuseum/whatson/exhibitions/2026_11---money-town-make-it-count'),
    ('Singapore Repertory Theatre', 'theatre', 'https://www.srt.com.sg/'),
    ('Combat Archery Tag', 'organiser', 'https://www.combatarchery.sg/'),
    ('Singapore Chess Meetup', 'organiser', 'https://www.meetup.com/singapore-chess-meetup/'),
    ('onePA', 'organiser', 'https://www.onepa.gov.sg/events/queenstown-scec-chess-club-membership-1-year-apr-2026-mar-2027-44596928'),
    ('Chess.sg', 'organiser', 'https://www.meetup.com/singaporechess/'),
    ('Dice & Decks Night', 'organiser', 'https://www.meetup.com/dice-decksnight/'),
    ('Silent Book Club Singapore', 'organiser', 'https://www.meetup.com/silent-book-club-singapore/'),
    ('Brompton Singapore', 'organiser', 'https://www.meetup.com/brompton-singapore/'),
    ('*SCAPE', 'organiser', 'https://www.scape.sg/visit-scape/directory/rowell-tcg/')
  on conflict (url) do nothing;
  
  -- The founder asked for these to go live without a look at each one (2026-12-25).
  for d in select id, name from public.radar_drafts where origin = 'research' and status = 'waiting'
      and (ends_on is null or ends_on >= (now() at time zone 'Asia/Singapore')::date) loop
    begin
      perform public._radar_make(d.id);
    exception when others then
      raise notice 'left for review: % (%)', d.name, sqlerrm;
    end;
  end loop;
end $finds$;
