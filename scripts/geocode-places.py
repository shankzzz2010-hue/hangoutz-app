#!/usr/bin/env python3
"""Pins a place list (lines of kind|name|address) through the app's own location search (the live
search-location edge function, which asks OneMap), keeping only confident matches.

    SUPABASE_URL=... SUPABASE_ANON_KEY=... python3 -I scripts/geocode-places.py data/curated/places-2-input.txt out.json

A street address with a number is trusted; a bare place name must contain every word of the name.
Then scripts/classify-places-2.py turns out.json into a TSV. Slow on purpose: the function allows
60 searches a minute, so this takes about an hour for 700 rows. Wrong matches still happen (a
condo called "Park Grove @ Yishun" for Yishun Park): read the name matches by eye before loading.
"""
import json, os, re, sys, time, urllib.request
URL = os.environ['SUPABASE_URL'].rstrip('/') + '/functions/v1/search-location'
ANON = os.environ['SUPABASE_ANON_KEY']
STOP={'the','singapore','sg','of','and','at','@','pte','ltd','park'}
def toks(s):
    s=s.lower().replace('&',' and ').replace("'",'')
    return [t for t in re.split(r'[^a-z0-9]+',s) if t and t not in STOP]
def search(q):
    for attempt in range(6):
        r=urllib.request.Request(URL,data=json.dumps({'query':q[:100]}).encode(),method='POST',
            headers={'apikey':ANON,'Authorization':'Bearer '+ANON,'Content-Type':'application/json'})
        try:
            return json.load(urllib.request.urlopen(r,timeout=30)).get('results',[])
        except urllib.error.HTTPError as e:
            if e.code==429: time.sleep(20); continue
            if e.code==400: return []
            time.sleep(5)
        except Exception: time.sleep(5)
    return None
def match(name,hits):
    want=set(toks(name))
    if not want: return None
    for h in hits:
        have=set(toks(h['name']+' '+h['address']))
        if want<=have: return h
    return None
rows=[l.rstrip('\n').split('|') for l in open(sys.argv[1]) if l.strip() and not l.startswith('#')]
out=[]
for i,(kind,name,addr) in enumerate(rows):
    hit=None;how=''
    if addr:
        hits=search(addr); time.sleep(1.05)
        if hits:
            # A street address with a block or postal code is trusted; a bare place name must match.
            if re.search(r'\d',addr): hit=hits[0];how='address'
            else: hit=match(addr,hits);how='parent'
    if not hit:
        hits=search(name); time.sleep(1.05)
        if hits: hit=match(name,hits);how='name'
    out.append({'kind':kind,'name':name,'addr':addr,'hit':hit,'how':how if hit else ''})
    if i%25==0: print(i,len(rows),sum(1 for o in out if o['hit']),flush=True)
json.dump(out,open(sys.argv[2],'w'),indent=1)
print('done',sum(1 for o in out if o['hit']),'of',len(out))
