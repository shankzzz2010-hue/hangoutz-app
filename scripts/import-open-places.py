#!/usr/bin/env python3
"""Loads Singapore venues from the Overture Maps places theme into public.open_places.

    pip install pyarrow fsspec aiohttp requests duckdb
    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 scripts/import-open-places.py 2026-12-16.0
    (without the two variables it only writes open-places.json, to look at)
    python3 scripts/import-open-places.py 2026-12-16.0 --web   # refreshes public/open-places.json

Safe to rerun: rows are upserted on Overture's stable id, and rows from an older release are removed
only after the new release has loaded in full. Licences: CDLA-Permissive-2.0, and Apache-2.0 for the
records that come from Foursquare ((c) Foursquare Labs, Inc.); both are credited in the app.
Changes made to the data: Singapore only, venues people go out to only, phone numbers and emails
dropped, bars, nightlife, betting and other adult venues left out, categories regrouped.
"""
import concurrent.futures as cf, json, os, re, sys

import fsspec, pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, requests

BASE = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
W, S, E, N = 103.60, 1.15, 104.10, 1.48
MIN_CONFIDENCE = 0.7

NEVER = re.compile(
    r'\b(bar|pub|lounge|brewery|winery|distillery|speakeasy|casino|nightlife|adult|strip|dance_club|betting|lottery|'
    r'smoke|vape|tobacco|liquor|beer|wine|sake|whiskey|cocktail|pawn|psychic|astrolog|hunting|auto|motorcycle|truck|'
    r'vehicle|wholesale|supplier|medical|hearing|instructor|trainer|league|team)', re.I)
SHOPS = re.compile(
    r'^(shopping_mall|department_store|clothing_store|womens_clothing_store|mens_clothing_store|fashion_boutique|'
    r'fashion_accessories_store|shoe_store|bookstore|toy_store|hobby_shop|arts_crafts_and_hobby_store|gift_shop|'
    r'video_game_store|comic_books_store|vinyl_record_store|music_and_dvd_store|musical_instrument_store|antique_store|'
    r'second_hand_store|second_hand_clothing_store|flea_market|night_market|market|farmers_market|souvenir_store|'
    r'sporting_goods_store|sportswear_store|skate_store|outdoor_store|cosmetics_and_fragrance_store|home_goods_store|'
    r'home_decor_store|cards_and_stationery_store|electronics_store|camera_and_photography_store|florist|jewelry_store|'
    r'outlet_store|discount_store|pop_up_store|costume_store|fabric_store|flowers_and_gifts_store|grocery_store)$')
OTHER = {'lifestyle_services': re.compile(r'^(public_bath_house|animal_cafe|day_spa)$'),
         'education': re.compile(r'^(library|cooking_school|art_school)$'),
         'geographic_entities': re.compile(r'^(beach|botanical_garden|nature_reserve|lake|pier|waterfall|marina)$'),
         'cultural_and_historic': re.compile(r'^(cultural_center|monument|lighthouse|palace|.*place_of_worship)$')}
FAMILY_KARAOKE = re.compile(r'teo heng|have ?fun|cash studio|manekineko|party ?world|k\.? ?star|ten dollar|sing my song|kommune|family|8 ?degrees', re.I)
# Chains known to be open; Cathay, Filmgarde and The Projector have shut, and old listings linger.
CINEMA = re.compile(r'golden village|shaw (theatre|theater|lido)|^gv\b|eaglewings', re.I)
NOT_A_PARK = re.compile(r'condo|estate|car ?park|mall|china\b|court\b|residen|terminal|\bblk|block|pte|villa', re.I)
PRIVATE_LIBRARY = re.compile(r'\blaw\b|buddhist|sports|comic|kid|caterpillar|central library|medical|alliance|lee kong', re.I)
PUBLIC_POOL = re.compile(r'swimming complex|aquatic|activesg|sports? (centre|hall)|swimming pool complex', re.I)
PRIVATE = re.compile(r'staff|office|\broom\b.*(gv|golden)|school|polytechnic|universit|college|\bn(us|tu)\b|\bs(mu|utd|it)\b|\bite\b|condo|residence|pte|private limited', re.I)
HAWKER = re.compile(r'hawker|food (centre|center|court)|kopitiam|koufu|food republic|foodfare|market (&|and) food|food junction|cookhouse', re.I)


def rows(release):
    keys = re.findall(r'<Key>([^<]*parquet)', requests.get(BASE, params={
        'list-type': 2, 'prefix': f'release/{release}/theme=places/'}, timeout=60).text)
    if not keys:
        sys.exit(f'No such release: {release}')
    fs = fsspec.filesystem('https')

    def pieces(key):
        f = pq.ParquetFile(fs.open(BASE + key, block_size=2**20))
        ix = {f.metadata.schema.column(i).path: i for i in range(f.metadata.num_columns)}
        out = []
        for g in range(f.metadata.num_row_groups):
            st = lambda p: f.metadata.row_group(g).column(ix[p]).statistics
            if st('bbox.xmin').min <= E and st('bbox.xmax').max >= W and st('bbox.ymin').min <= N and st('bbox.ymax').max >= S:
                t = f.read_row_group(g, columns=['id', 'confidence', 'websites', 'addresses', 'names', 'sources',
                                                 'operating_status', 'taxonomy', 'bbox'])
                b = t['bbox'].combine_chunks()
                x, y = pc.struct_field(b, 'xmin'), pc.struct_field(b, 'ymin')
                out.append(t.filter(pc.and_(pc.and_(pc.greater_equal(x, W), pc.less_equal(x, E)),
                                            pc.and_(pc.greater_equal(y, S), pc.less_equal(y, N)))))
        return out

    with cf.ThreadPoolExecutor(8) as ex:
        tables = [t for ts in ex.map(pieces, keys) for t in ts]
    return pa.concat_tables(tables).to_pylist()


def category(name, top, kind, kinds):
    if kind in ('movie_theater', 'drive_in_theater'):
        return 'cinema' if CINEMA.search(name) and not PRIVATE.search(name) else None
    if kind == 'library':
        return 'library' if re.search(r'librar', name, re.I) and not PRIVATE.search(name) and not PRIVATE_LIBRARY.search(name) else None
    if kind == 'karaoke_venue':
        return 'activity' if FAMILY_KARAOKE.search(name) else None
    if kind == 'swimming_pool':
        return 'activity' if PUBLIC_POOL.search(name) else None
    if any(NEVER.search(k.replace('_', ' ')) for k in kinds) and kind not in ('smoothie_juice_bar', 'salad_bar', 'tapas_bar', 'bar_and_grill_restaurant'):
        return None
    if top == 'food_and_drink':
        if kind in ('food_court', 'cafeteria') or HAWKER.search(name):
            return 'food_court'
        if re.search(r'cafe|coffee|tea|bakery|dessert|ice_cream|gelato|juice|donut|cupcake|yogurt|chocolat|candy|pancake|waffle|bagel', kind):
            return 'cafe'
        return 'restaurant'
    if top == 'arts_and_entertainment':
        return 'museum' if 'museum' in kind or kind == 'art_gallery' else 'activity'
    if top == 'sports_and_recreation':
        return 'park' if kind in ('park', 'national_park', 'hiking_trail', 'dog_park') else 'activity'
    if top == 'shopping':
        return 'shopping' if SHOPS.match(kind) else None
    if top in OTHER and OTHER[top].match(kind):
        return 'park' if top == 'geographic_entities' else 'activity'
    return None


def clean(raw, release):
    best = {}
    for r in raw:
        a = (r['addresses'] or [{}])[0] or {}
        name = re.sub(r'\s+', ' ', ((r['names'] or {}).get('primary') or '')).strip()
        tax = r['taxonomy'] or {}
        kinds = [k for k in (tax.get('hierarchy') or []) if k]
        conf = r['confidence'] or 0
        if a.get('country') != 'SG' or not name or len(name) > 160 or not kinds or conf < MIN_CONFIDENCE:
            continue
        if 'closed' in (r['operating_status'] or '') or re.search(r'cathay cineplex|\bclosed\b', name, re.I):
            continue  # Cathay Cineplexes shut on 1 September 2025.
        kind = tax.get('primary') or kinds[-1]
        cat = category(name, kinds[0], kind, kinds)
        if not cat or (cat == 'cinema' and conf < 0.85) or (cat == 'park' and NOT_A_PARK.search(name)):
            continue
        kinds = list(dict.fromkeys(kinds[1:] + (tax.get('alternates') or [])))[-8:] or [kind]
        pc6 = re.search(r'\b(\d{6})\b', a.get('postcode') or '') or re.search(r'(?:Singapore|S)\s*\(?(\d{6})\b', a.get('freeform') or '', re.I)
        postal = pc6.group(1) if pc6 else None
        addr = re.sub(r'\s+', ' ', (a.get('freeform') or '')).strip(' ,')
        if postal and postal not in addr:
            addr = f'{addr}, Singapore {postal}' if addr else f'Singapore {postal}'
        site = next((w for w in (r['websites'] or []) if re.match(r'https?://', w or '') and len(w) < 300), None)
        src = [s for s in (r['sources'] or []) if s.get('dataset') and s['dataset'] != 'Overture'] or (r['sources'] or [{}])
        row = {'id': r['id'], 'name': name, 'category': cat, 'kinds': kinds,
               'search': f"{name} {' '.join(kinds)}".lower().replace('_', ' ').replace("'", '').replace('\u2019', ''),
               'address': addr[:240] or None, 'postal_code': postal, 'lat': round(r['bbox']['ymin'], 6), 'lng': round(r['bbox']['xmin'], 6),
               'website': site, 'confidence': round(conf, 3), 'dataset': src[0].get('dataset') or 'Overture',
               'checked_on': (src[0].get('update_time') or '')[:10] or None, 'release': release}
        # The same venue listed twice in one building: keep the surer record.
        key = (re.sub(r'[^a-z0-9]', '', name.lower()) or name, postal or f"{row['lat']:.3f},{row['lng']:.3f}")
        if key not in best or best[key]['confidence'] < row['confidence']:
            best[key] = row
    return list(best.values())


def load(data, release):
    url, key = os.environ['SUPABASE_URL'], os.environ['SUPABASE_SERVICE_ROLE_KEY']
    s = requests.Session()
    s.headers.update({'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'})

    def put(i):
        r = s.post(f'{url}/rest/v1/open_places?on_conflict=id', data=json.dumps(data[i:i + 1000]),
                   headers={'Prefer': 'resolution=merge-duplicates,return=minimal'}, timeout=120)
        if r.status_code >= 300:
            raise SystemExit(f'load failed at {i}: {r.status_code} {r.text[:300]}')

    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(put, range(0, len(data), 1000)))
    r = s.delete(f'{url}/rest/v1/open_places?release=neq.{release}', headers={'Prefer': 'return=minimal'}, timeout=120)
    r.raise_for_status()


def web(data):
    """Every place, for looking near someone on their own device and for planning without the server: the
    surest first, the rest in a second file. Made from the database (scripts/check-pins.py web), so our
    corrections are in it."""
    for name, keep in (('open-places', [d for d in data if d['confidence'] >= 0.93]),
                       ('open-places-rest', [d for d in data if d['confidence'] < 0.93])):
        web_file(name, keep)


def web_file(name, keep):
    kinds = {}
    rows = [[d['id'], d['name'], d['category'], [kinds.setdefault(k, len(kinds)) for k in d['kinds'][-3:]],
             d['address'], round(d['lat'], 5), round(d['lng'], 5), round(d['confidence'], 2), d['checked_on'], *([1] if d.get('spot_ok') else [])] for d in keep]
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', f'{name}.json')
    with open(path, 'w') as f:
        json.dump({'about': 'Overture Maps places, Singapore (overturemaps.org). CDLA-Permissive-2.0; records from Foursquare Apache-2.0. '
                            'Filtered and regrouped by scripts/import-open-places.py.', 'kinds': list(kinds), 'rows': rows},
                  f, ensure_ascii=False, separators=(',', ':'))
    print(len(rows), 'venues in', path, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    release = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__)
    data = clean(rows(release), release)
    print(len(data), 'venues')
    if '--web' in sys.argv:
        web(data)
    elif os.environ.get('SUPABASE_SERVICE_ROLE_KEY'):
        load(data, release)
        print('loaded')
    else:
        json.dump(data, open('open-places.json', 'w'), ensure_ascii=False)
