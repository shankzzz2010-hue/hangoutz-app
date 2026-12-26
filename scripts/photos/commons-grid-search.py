import json,urllib.request,urllib.parse,urllib.error,time,re,sys,math,os
UA={'User-Agent':'HangoutzPhotoAudit/1.0 (https://hangoutz.pages.dev)'}
API='https://commons.wikimedia.org/w/api.php?'
STOP=set('the and of at in on park parks singapore sg market food centre center hawker garden gardens playground nature playgarden therapeutic blk block road street avenue ave rd st jalan lorong lor drive dr crescent cres community club cc sports sport hall complex stadium swimming pool place area public space library'.split())
def km(a,b,c,d): return math.hypot((a-c)*111.0,(b-d)*111.0*math.cos(math.radians(1.35)))
def q(params):
    while True:
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(API+urllib.parse.urlencode({**params,'format':'json','formatversion':2}),headers=UA),timeout=60))
        except urllib.error.HTTPError as e:
            if e.code==429:
                w=int(e.headers.get('retry-after') or 30)+3; print('429 wait',w,file=sys.stderr,flush=True); time.sleep(w); continue
            raise
rows=json.load(open('nophoto.json'))
# greedy clusters: centre on an unassigned place, take every place within 1.2 km
left=list(rows); clusters=[]
while left:
    c=left[0]; mem=[r for r in left if km(c['lat'],c['lng'],r['lat'],r['lng'])<=1.2]
    lat=sum(r['lat'] for r in mem)/len(mem); lng=sum(r['lng'] for r in mem)/len(mem)
    clusters.append((lat,lng,mem)); left=[r for r in left if r not in mem]
print('clusters',len(clusters),file=sys.stderr,flush=True)
hits=json.load(open('hits.json')) if os.path.exists('hits.json') else {}
for i,(lat,lng,mem) in enumerate(clusters):
    key=f'{lat:.5f},{lng:.5f}'
    if key in hits: continue
    rad=min(10000,int(max(km(lat,lng,r['lat'],r['lng']) for r in mem)*1000)+400)
    d=q({'action':'query','list':'geosearch','gscoord':f'{lat}|{lng}','gsradius':rad,'gsnamespace':6,'gslimit':500})
    hits[key]=d.get('query',{}).get('geosearch',[])
    json.dump(hits,open('hits.json','w'))
    print(i,len(hits[key]),file=sys.stderr,flush=True); time.sleep(6)
allh={h['title']:h for v in hits.values() for h in v}
def toks(s): return [w for w in re.findall(r'[a-z0-9]+',s.lower()) if w not in STOP and len(w)>1]
out={}
for r in rows:
    t=set(toks(r['name'])); res=[]
    for h in allh.values():
        dist=km(r['lat'],r['lng'],h['lat'],h['lon'])*1000
        if dist>350: continue
        m=len(t&set(toks(h['title'])))
        if t and (m>=2 or (m==1 and len(t)<=2)): res.append({'title':h['title'],'dist':round(dist),'m':m})
    res.sort(key=lambda x:(-x['m'],x['dist']))
    out[r['slug']]={'name':r['name'],'category':r['category'],'cands':res[:6]}
json.dump(out,open('geo.json','w'),indent=1)
print('files',len(allh),'places with candidates',sum(1 for v in out.values() if v['cands']),'of',len(out))
