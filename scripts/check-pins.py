"""Turns a `pins` run of the "Fill missing addresses" workflow into corrections (ADR-095).

python3 scripts/check-pins.py unpack LOG DIR   the run's log into places.json, onemap.json, sites.json
python3 scripts/check-pins.py find DIR         what disagrees, by how sure the evidence is
python3 scripts/check-pins.py web DIR          public/open-places*.json, corrections included"""
import base64, collections, csv, datetime, gzip, importlib.util, json, math, os, re, sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOVES = os.path.join(HERE, 'data/curated/open-moves.tsv')
CLOSED = os.path.join(HERE, 'data/curated/open-closed.tsv')
FIELDS = ['id', 'name', 'was_lat', 'was_lng', 'lat', 'lng', 'why', 'source', 'address', 'postal', 'metres', 'was_address']


def metres(a, b, c, d):
    return math.hypot((a - c) * 111_320, (b - d) * 111_290)


def unpack(log, out):
    os.makedirs(out, exist_ok=True)
    parts = collections.defaultdict(dict)
    for line in open(log, encoding='utf-8', errors='ignore'):
        m = re.search(r'PACK (\w+) (\d+) ([A-Za-z0-9+/=]+)', line)
        if m:
            parts[m[1]][int(m[2])] = m[3]
    for name, p in parts.items():
        assert sorted(p) == list(range(len(p))), f'{name} has gaps'
        data = json.loads(gzip.decompress(base64.b64decode(''.join(p[i] for i in range(len(p))))))
        json.dump(data, open(os.path.join(out, f'{name}.json'), 'w'), ensure_ascii=False)
        print(name, len(data))


ROAD = {'road': 'rd', 'street': 'st', 'avenue': 'ave', 'drive': 'dr', 'crescent': 'cres', 'boulevard': 'blvd', 'lane': 'ln',
        'place': 'pl', 'close': 'cl', 'terrace': 'ter', 'central': 'ctrl', 'north': 'nth', 'south': 'sth', 'upper': 'upp',
        'jalan': 'jln', 'lorong': 'lor', 'bukit': 'bt', 'park': 'pk', 'square': 'sq', 'gardens': 'gdns', 'garden': 'gdn',
        'commonwealth': "c'wealth", 'saint': 'st', 'mount': 'mt', 'tanjong': 'tg', 'kampong': 'kg', 'height': 'ht', 'heights': 'hts'}


def norm(s):
    return ' '.join(ROAD.get(w, w) for w in re.findall(r"[a-z0-9']+", (s or '').lower().replace('’', "'")))


def agrees(address, hit):
    """The address says the same block and road as OneMap has for its postal code, or names its building."""
    blk, road, building = hit[0], hit[1], hit[2]
    a = f' {norm(address)} '
    if building not in ('NIL', '', None) and len(norm(building)) > 5 and f' {norm(building)} ' in a:
        return True
    return f' {norm(road)} ' in a and (not blk or blk == 'NIL' or f' {blk.lower()} ' in a)


def load(d):
    return [json.load(open(os.path.join(d, f'{n}.json'))) for n in ('places', 'onemap', 'sites')]


def code_of(p):
    m = re.findall(r'\b\d{6}\b', p['address'] or '')
    return p['postal_code'] or (m[-1] if m else None)


def judge(places, onemap, sites):
    users = collections.Counter(p['website'] for p in places if p['website'])
    for p in places:
        c = code_of(p)
        hits = (onemap.get(c) if c else None) or []
        off = min((metres(p['lat'], p['lng'], h[3], h[4]) for h in hits), default=None)
        s = (sites.get(p['website']) or {}).get('codes') or {}
        yield {'p': p, 'code': c, 'hits': hits, 'off': off, 'site': s, 'alone': users[p['website']] == 1 if p['website'] else False,
               'same': any(agrees(p['address'], h) for h in hits)}


def find(d):
    places, onemap, sites = load(d)
    rows = list(judge(places, onemap, sites))
    n = collections.Counter()
    for r in rows:
        n['all'] += 1
        n['no postal code' if not r['code'] else 'OneMap has no such code' if not r['hits'] else
          'pin at its address' if r['off'] <= 150 else 'pin 150-300 m off' if r['off'] <= 300 else 'pin over 300 m off'] += 1
    print(dict(n))
    # Where the pin and the address disagree, and the venue's own site settles it: who was right?
    who = collections.Counter()
    for r in rows:
        if r['off'] and r['off'] > 300 and r['site']:
            near = [c for c in r['site'] if any(metres(r['p']['lat'], r['p']['lng'], h[3], h[4]) <= 150 for h in onemap.get(c) or [])]
            who[('address' if r['code'] in r['site'] else 'pin' if near else 'neither', 'consistent' if r['same'] else 'mismatched', 'one address' if len(r['site']) == 1 else 'many')] += 1
    for k, v in sorted(who.items()):
        print(k, v)
    return rows


def importer():
    spec = importlib.util.spec_from_file_location('imp', os.path.join(HERE, 'scripts/import-open-places.py'))
    m = importlib.util.module_from_spec(spec)
    for name in ('fsspec', 'pyarrow', 'pyarrow.compute', 'pyarrow.parquet', 'requests'):
        sys.modules.setdefault(name, type(sys)(name))
    sys.modules['pyarrow'].compute, sys.modules['pyarrow'].parquet = sys.modules['pyarrow.compute'], sys.modules['pyarrow.parquet']
    spec.loader.exec_module(m)
    return m


def web(d):
    places = json.load(open(os.path.join(d, 'places.json')))
    closed = {r['id']: r['closed'] for r in csv.DictReader(open(CLOSED, encoding='utf-8'), delimiter='\t')} if os.path.exists(CLOSED) else {}
    shut_by = {r['id']: r['on'] for r in csv.DictReader(open(CLOSED, encoding='utf-8'), delimiter='\t') if r['on']}
    places = [p for p in places if closed.get(p['id']) != 'closed' and shut_by.get(p['id'], '9') > str(datetime.date.today())]
    unproven = set(json.load(open(os.path.join(HERE, 'data/curated/pins-unproven.json'))))
    to = {r['id']: r for r in csv.DictReader(open(MOVES, encoding='utf-8'), delimiter='\t')} if os.path.exists(MOVES) else {}
    for p in places:
        p['spot_ok'] = p['id'] not in unproven
        # One that may have closed goes with the doubtful: found when asked for, never dealt.
        if closed.get(p['id']):
            p['confidence'] = min(p['confidence'], 0.5)
        if m := to.get(p['id']):
            p['lat'], p['lng'], p['address'] = float(m['lat']), float(m['lng']), m['address'] or p['address']
    importer().web(places)


if __name__ == '__main__':
    {'unpack': unpack, 'find': find, 'web': web}[sys.argv[1]](*sys.argv[2:])
