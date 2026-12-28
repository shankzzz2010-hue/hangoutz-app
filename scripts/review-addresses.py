"""Reviews addresses.json from the "Fill missing addresses" look (ADR-086) into
data/curated/open-addresses.tsv. Keeps an answer only with proof; everything else stays "Near X MRT".

  code   the place's own postal code, found by OneMap within 200 m of its pin
  name   a building at the pin with the place's own name, or the name its old address gave

What a pin alone sits on is not proof: made-up and misplaced places ("Eiffel Tower @ Paris") have pins too.
Usage: python3 scripts/review-addresses.py addresses.json"""
import csv, json, math, re, sys
from collections import Counter

GENERIC = set('singapore the and of at in cafe coffee shop restaurant bar food court house centre center mall '
  'building tower plaza park garden gardens road street avenue east west north south central new old hotel club '
  'school market kitchen fitness gym studio station mrt block blk point square place hub community sg pte ltd '
  'jalan bukit tanjong kampong pasir residences estate conservation area complex industrial level unit '
  'orchard marina bay sentosa changi jurong tampines bedok yishun woodlands hougang serangoon toa payoh ang mo '
  'kio bishan clementi queenstown novena punggol sengkang seng kang geylang kallang bugis chinatown katong joo chiat '
  'holland village river valley beach view hill green ridge church temple mosque hall hawker'.split())
OUTSIDE = re.compile(r'\b(park|beach|trail|reserve|nature|lake|river|reservoir|bridge|island|forest|field|court|'
  r'playground|garden|jetty|pier|track|campsite|bus|stop|parkrun|connector|pond|walk|monument|memorial|statue|'
  r'waterfall|lookout|boardwalk|promenade|carpark|car park)\b', re.I)  # prettier-ignore
SMALL = {'of', 'the', 'and', 'at', 'in', 'by', 'on'}
UPPER = {'MRT', 'LRT', 'HDB', 'CC', 'II', 'III', 'IV', 'NUS', 'NTU', 'SMU', 'ITE', 'CBD', 'JTC', 'UOB', 'OCBC', 'DBS'}

def far(r, lat, lng):
    return math.hypot((float(lat) - r['lat']) * 110574, (float(lng) - r['lng']) * 111290)

def title(s):
    out = []
    for i, w in enumerate(s.split()):
        out.append(w if w in UPPER or re.search(r'\d', w) else w.lower() if i and w.lower() in SMALL
                   else re.sub(r"[A-Z][A-Z']*", lambda m: m[0][0] + m[0][1:].lower(), w))
    return ' '.join(out)

def tokens(s):
    return {w for w in re.findall(r"[a-z0-9]+", (s or '').lower().replace("'", '').replace('’', '')) if len(w) > 2}

def real(v):
    return bool(v) and v.strip().upper() not in ('NIL', 'NULL', '')

def same(name, building):
    """The building's name is in the place's, or the other way, by at least one word that is not everyday."""
    a, b = tokens(name), tokens(building)
    both = a & b
    small = min((a, b), key=len)
    return bool(both - GENERIC) and len(both) >= max(1, math.ceil(len(small) * 0.75)) and len(both - GENERIC) * 2 >= len(small - GENERIC)

SHORT = {'rd': 'road', 'st': 'street', 'dr': 'drive', 'ave': 'avenue', 'av': 'avenue', 'cres': 'crescent', 'jln': 'jalan',
         'lor': 'lorong', 'cl': 'close', 'ln': 'lane', 'pl': 'place', 'upp': 'upper', 'bt': 'bukit', 'tg': 'tanjong',
         'blvd': 'boulevard', 'ter': 'terrace', 'pk': 'park', 'nth': 'north', 'sth': 'south', 'hwy': 'highway'}
STREET = re.compile(r'\b(road|street|drive|avenue|crescent|lane|close|walk|way|boulevard|terrace|highway|link|rise|view)\b( \d+)?$|^(jalan|lorong) ')

def long(s):
    return ' '.join(SHORT.get(w, w) for w in re.findall(r"[a-z0-9']+", s.lower()))

def vague(p):
    """A street or an area, which proves nothing about the building."""
    return bool(STREET.search(long(p))) or long(p) in ('lavender', 'raffles place', 'kaki bukit', 'toa payoh', 'tuas south')

def old_parts(address):
    parts = [re.sub(r'\b\d{6}\b', '', p).strip(' .-@') for p in (address or '').split(',')]
    return [p for p in parts if p and p.lower() != 'singapore']

def write(blk, road, code, words):
    """None when the old address names another street."""
    street = f'{blk} {title(road)}'
    streets = [w for w in words if STREET.search(long(w))]
    if any(long(w) not in long(road) and long(road) not in long(w) for w in streets):
        return None
    parts = [w for w in words if w not in streets and long(w) not in long(street)]
    return ', '.join(parts + [street, f'Singapore {code}' if code else 'Singapore'])

def judge(r):
    parts = old_parts(r['address'])
    words = ', '.join(parts)
    near = [(far(r, n['LATITUDE'], n['LONGITUDE']), n) for n in r['near'] or [] if real(n['BLOCK']) and real(n['ROAD'])]
    near.sort(key=lambda x: x[0])
    named = [(d, n) for d, n in near if real(n['BUILDINGNAME']) and (same(r['name'], n['BUILDINGNAME']) or any(same(p, n['BUILDINGNAME']) for p in parts if not vague(p)))]
    if r.get('code'):
        hits = [p for p in r.get('post') or [] if p.get('POSTAL') == r['code'] and real(p.get('BLK_NO')) and real(p.get('ROAD_NAME'))]
        if hits:
            p = min(hits, key=lambda p: far(r, p['LATITUDE'], p['LONGITUDE']))
            d = far(r, p['LATITUDE'], p['LONGITUDE'])
            if OUTSIDE.search(r['name']) and not same(r['name'], p.get('BUILDING') or ''):
                return 'no: outdoors, so a block is not its address', None, None, d
            if named and all(n['POSTALCODE'] != r['code'] for _, n in named):
                return 'no: its building has another code', None, None, d
            if d <= 200:
                a = write(p['BLK_NO'], p['ROAD_NAME'], r['code'], parts)
                return ('code' if a else 'no: another street'), a, r['code'], d
            return 'no: code is far from pin', None, None, d
        return 'no: code not found', None, None, None
    if not near:
        return 'no: nothing at pin', None, None, None
    code = lambda n: n['POSTALCODE'] if re.fullmatch(r'\d{6}', n['POSTALCODE'] or '') else None
    streets = {(n['BLOCK'], n['ROAD']) for _, n in named}
    if named and (len(streets) == 1 or named[0][0] <= 15):
        d, n = named[0]
        if d > 150 or not re.search(r'\d', n['BLOCK']):
            return 'no: too far, or no number', None, None, d
        a = write(n['BLOCK'], n['ROAD'], code(n), parts)
        return ('name' if a else 'no: another street'), a, code(n), d
    return 'no: only a pin', None, None, near[0][0]

rows = json.load(open(sys.argv[1], encoding='utf-8'))
count, kept = Counter(), []
for r in rows:
    why, address, postal, d = judge(r)
    count[why] += 1
    if address and not re.search(r'\d', re.sub(r'singapore|\b\d{6}\b', '', address, flags=re.I)):
        address = None  # Still no number.
    if address:
        kept.append((r['id'], address, postal or '', why, r['name'], r['address'] or '', round(d)))
with open('data/curated/open-addresses.tsv', 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter='\t', lineterminator='\n')
    w.writerow(['id', 'address', 'postal', 'why', 'name', 'was', 'metres'])
    w.writerows(sorted(kept))
print(len(rows), 'looked at,', len(kept), 'kept', dict(count))
