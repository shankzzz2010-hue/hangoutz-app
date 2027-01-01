"""Talks to the fill-addresses function (ADR-086). Run by the workflow of the same name.

pins: every place, where OneMap puts each postal code and the address on its own site, into the log. sites: the addresses on
every venue's own site again, and OpenStreetMap to break ties. ask: the same for
data/curated/pins-ask.json. move: sends the reviewed
corrections in data/curated/open-moves.tsv. look: writes addresses.json, what OneMap says is at each pin. save: sends the reviewed list."""
import csv, json, os, sys, time, urllib.error, urllib.parse, urllib.request

URL = f"https://{os.environ['REF']}.supabase.co/functions/v1/fill-addresses"


def call(body):
    data = json.dumps({'key': os.environ['KEY'], **body}).encode()
    for go in range(4):
        try:
            req = urllib.request.Request(URL, data, {'Content-Type': 'application/json'})
            with urllib.request.urlopen(req, timeout=160) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            print('error', e.code, e.read()[:200])
        except OSError as e:
            print('error', e)
        time.sleep(10)
    raise SystemExit('no answer')


def pack(name, data):
    """Prints data small enough for the log: gzip, base64, one numbered line at a time."""
    import base64, gzip
    b = base64.b64encode(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode(), 9)).decode()
    for i in range(0, len(b), 8000):
        print(f'PACK {name} {i // 8000} {b[i:i + 8000]}')
    sys.stdout.flush()


if sys.argv[1] == 'pins':
    import re
    after, places = '', []
    while after is not None:
        got = call({'all': {'after': after}})
        places += got['rows']
        after = got['next']
    codes = sorted({c for p in places for c in [p['postal_code'], *re.findall(r'\b\d{6}\b', p['address'] or '')] if c})
    print(len(places), 'places', len(codes), 'postal codes')
    pack('places', places)
    found = {}
    for i in range(0, len(codes), 130):
        t = time.time()
        found.update(call({'codes': codes[i:i + 130]})['found'])
        print(len(found), 'codes, no answer for', sum(v is None for v in found.values()), flush=True)
        time.sleep(max(0, 34 - (time.time() - t)))
    pack('onemap', found)
    import own_sites
    pack('sites', own_sites.read(places))
elif sys.argv[1] == 'ask':
    with open('data/curated/pins-ask.json', encoding='utf-8') as f:
        wanted, found = json.load(f), {}
    for kind in ('codes', 'texts'):
        for i in range(0, len(wanted[kind]), 130):
            t = time.time()
            found.update(call({kind: wanted[kind][i:i + 130]})['found'])
            time.sleep(max(0, 34 - (time.time() - t)))
    pack('asked', found)
elif sys.argv[1] == 'sites':
    import own_sites
    places, after = [], ''
    while after is not None:
        got = call({'all': {'after': after}})
        places += got['rows']
        after = got['next']
    # Named places on OpenStreetMap, only to break a tie between two of our own answers. Nothing of it is kept.
    ask = ('[out:json][timeout:240];area["ISO3166-1"="SG"][admin_level=2]->.a;('
           + ''.join(f'nwr["name"]["{k}"](area.a);' for k in ('shop', 'amenity', 'leisure', 'tourism', 'craft', 'office', 'healthcare')) + ');out center tags;')
    osm = []
    for host in ('overpass-api.de', 'overpass.private.coffee'):
        try:
            req = urllib.request.Request(f'https://{host}/api/interpreter', urllib.parse.urlencode({'data': ask}).encode(), {'User-Agent': own_sites.WHO})
            with urllib.request.urlopen(req, timeout=280) as r:
                for e in json.load(r)['elements']:
                    at = e.get('center') or e
                    osm.append([e['tags']['name'], round(at['lat'], 6), round(at['lon'], 6), e['tags'].get('addr:postcode', '')])
            break
        except Exception as e:
            print('osm', host, type(e).__name__, e)
    print(len(osm), 'named on OpenStreetMap')
    pack('osm', osm)
    pack('sites', own_sites.read(places))
elif sys.argv[1] == 'hours':
    import own_sites
    places, after = [], ''
    while after is not None:
        got = call({'all': {'after': after}})
        places += got['rows']
        after = got['next']
    pack('web', [[p['id'], p['website']] for p in places if p['website']])
    pack('hours', own_sites.read(places, own_sites.one_hours))
elif sys.argv[1] == 'move':
    with open('data/curated/open-moves.tsv', encoding='utf-8') as f:
        todo = [{'id': r['id'], 'was': [float(r['was_lat']), float(r['was_lng'])], 'to': [float(r['lat']), float(r['lng'])],
                 'why': r['why'], 'source': r['source'] or None, 'address': r['address'] or None, 'postal': r['postal'] or None}
                for r in csv.DictReader(f, delimiter='\t')]
    moved = sum(call({'move': todo[i:i + 100]})['moved'] for i in range(0, len(todo), 100))
    print('reviewed', len(todo), 'moved', moved)
    ids = json.load(open('data/curated/pins-doubted.json'))
    done = json.load(open('data/curated/pins-settled.json'))
    with open('data/curated/open-closed.tsv', encoding='utf-8') as f:
        shut = [{'id': r['id'], 'closed': r['closed'] or None, 'why': r['why'] or None, 'on': r['on'] or None} for r in csv.DictReader(f, delimiter='\t')]
    unproven = json.load(open('data/curated/pins-unproven.json'))
    for name, step, rows in (('not proven', 'unproven', unproven), ('not settled', 'doubt', ids), ('settled after all', 'settled', done), ('closed or maybe', 'closed', shut)):
        print(name, sum(call({step: rows[i:i + 100]})['said'] for i in range(0, len(rows), 100)))
elif sys.argv[1] == 'look':
    after, rows = '', []
    while after is not None:
        t = time.time()
        got = call({'look': {'after': after, 'n': 120}})
        rows += got['rows']
        after = got['next']
        print(len(rows), 'so far')
        time.sleep(max(0, 40 - (time.time() - t)))
    json.dump(rows, open('addresses.json', 'w'), ensure_ascii=False)
else:
    with open('data/curated/open-addresses.tsv', encoding='utf-8') as f:
        todo = [{'id': r['id'], 'address': r['address'], 'postal': r['postal'] or None}
                for r in csv.DictReader(f, delimiter='\t')]
    total = {'open': 0, 'kept': 0}
    for i in range(0, len(todo), 60):
        for k, v in call({'save': todo[i:i + 60]}).items():
            total[k] += v
    print('reviewed', len(todo), 'saved', total)
