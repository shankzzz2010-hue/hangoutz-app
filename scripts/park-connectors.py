"""Where Singapore's park connectors and running tracks run, from OpenStreetMap, into the log: a path is
kilometres long, so one pin in its middle says nothing about how close it is (ADR-107)."""
import base64, gzip, json, sys, time, urllib.parse, urllib.request

WHO = 'HangoutzBot/1.0 (+https://hangoutz.pages.dev/about)'
ASK = ('[out:json][timeout:200];area["ISO3166-1"="SG"][admin_level=2]->.a;('
       'way["name"~"Park Connector|PCN|Rail Corridor|Round Island Route",i]["highway"](area.a);'
       'way["leisure"="park_connector"]["name"](area.a);'
       'way["leisure"="track"]["sport"~"running|athletics"](area.a);'
       'nwr["leisure"="stadium"]["name"](area.a););out geom tags;')
got = None
for host in ('overpass-api.de', 'overpass.private.coffee', 'overpass-api.de'):
    try:
        req = urllib.request.Request(f'https://{host}/api/interpreter', urllib.parse.urlencode({'data': ASK}).encode(), {'User-Agent': WHO})
        with urllib.request.urlopen(req, timeout=240) as r:
            got = json.load(r)
        break
    except Exception as e:
        print(host, type(e).__name__, e, flush=True)
        time.sleep(20)
if not got or not got['elements']:
    sys.exit('OpenStreetMap did not answer')
rows = []
for e in got['elements']:
    t = e['tags']
    line = e.get('geometry') or []
    if not line and 'bounds' in e:
        b = e['bounds']; line = [{'lat': (b['minlat'] + b['maxlat']) / 2, 'lon': (b['minlon'] + b['maxlon']) / 2}]
    if not line and 'lat' in e: line = [e]
    rows.append([f"{e['type'][0]}{e['id']}", t.get('name', ''), t.get('leisure', ''), t.get('access', ''), [[round(p['lat'], 5), round(p['lon'], 5)] for p in line if p]])
print(len(rows), 'paths and tracks')
b = base64.b64encode(gzip.compress(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode(), 9)).decode()
for i in range(0, len(b), 8000):
    print(f'PACK paths {i // 8000} {b[i:i + 8000]}')
