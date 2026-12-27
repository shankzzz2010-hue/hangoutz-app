"""Talks to the fill-addresses function (ADR-086). Run by the workflow of the same name.

look: writes addresses.json, what OneMap says is at each pin. save: sends the reviewed list."""
import csv, json, os, sys, time, urllib.error, urllib.request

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


if sys.argv[1] == 'look':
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
    for i in range(0, len(todo), 200):
        for k, v in call({'save': todo[i:i + 200]}).items():
            total[k] += v
    print('reviewed', len(todo), 'saved', total)
