"""Every named shop, eatery, sight and sports place in Singapore on OpenStreetMap, with the opening
hours it has, printed into the log (ADR-106). One question to a public server; changes nothing."""
import base64, gzip, json, sys, time, urllib.parse, urllib.request

WHO = 'HangoutzBot/1.0 (+https://hangoutz.pages.dev/about)'
KEYS = ('shop', 'amenity', 'leisure', 'tourism', 'craft', 'healthcare', 'historic')
KEEP = ('name', 'name:en', 'brand', *KEYS, 'sport', 'cuisine', 'diet:halal', 'opening_hours', 'check_date', 'check_date:opening_hours',
        'addr:postcode', 'addr:housenumber', 'addr:street', 'addr:unit', 'website', 'contact:website', 'level', 'access', 'bicycle', 'massage')
ASK = ('[out:json][timeout:240];area["ISO3166-1"="SG"][admin_level=2]->.a;('
       + ''.join(f'nwr["name"]["{k}"](area.a);' for k in KEYS) + ');out center meta;')

got = None
for host in ('overpass-api.de', 'overpass.private.coffee', 'overpass-api.de'):
    try:
        req = urllib.request.Request(f'https://{host}/api/interpreter', urllib.parse.urlencode({'data': ASK}).encode(), {'User-Agent': WHO})
        with urllib.request.urlopen(req, timeout=280) as r:
            got = json.load(r)
        break
    except Exception as e:
        print(host, type(e).__name__, e, flush=True)
        time.sleep(30)
if not got or not got['elements']:
    sys.exit('OpenStreetMap did not answer')
rows = []
for e in got['elements']:
    at = e.get('center') or e
    rows.append([f"{e['type'][0]}{e['id']}", round(at['lat'], 6), round(at['lon'], 6), e.get('timestamp', '')[:10],
                 {k: v for k, v in e['tags'].items() if k in KEEP}])
print(len(rows), 'named places,', sum('opening_hours' in r[4] for r in rows), 'with opening hours; as of', got['osm3s']['timestamp_osm_base'])
b = base64.b64encode(gzip.compress(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode(), 9)).decode()
for i in range(0, len(b), 8000):
    print(f'PACK osm {i // 8000} {b[i:i + 8000]}')
