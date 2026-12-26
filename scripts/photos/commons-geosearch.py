# Finds Wikimedia Commons files geotagged within 300 m of each place without a photo whose
# names share the place's distinctive words. Candidates only: every one is checked by eye before
# use (docs/content-management.md). Input nophoto.json: [{slug,name,category,lat,lng}].
# Slow on purpose (Commons rate-limits): one request every 15 s, resumable.
import json,urllib.request,urllib.parse,time,re,sys
UA={'User-Agent':'HangoutzPhotoAudit/1.0 (community app; contact via repository)'}
API='https://commons.wikimedia.org/w/api.php?'
STOP=set('the and of at in on park parks singapore sg market food centre center hawker garden gardens playground nature playgarden therapeutic blk block road street avenue ave rd st jalan lorong lor drive dr crescent cres community club cc sports sport hall complex stadium swimming pool place area public space library'.split())
def q(params):
    for i in range(5):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(API+urllib.parse.urlencode({**params,'format':'json','formatversion':2}),headers=UA),timeout=60))
        except Exception as e:
            time.sleep(60); err=e
    print('fail',err,file=sys.stderr); return {}
def toks(s): return [w for w in re.findall(r'[a-z0-9]+',s.lower()) if w not in STOP and len(w)>1]
import os
rows=json.load(open('nophoto.json')); out=json.load(open('geo.json')) if os.path.exists('geo.json') else {}
for n,r in enumerate(rows):
    if r['slug'] in out: continue
    d=q({'action':'query','list':'geosearch','gscoord':f"{r['lat']}|{r['lng']}",'gsradius':300,'gsnamespace':6,'gslimit':100})
    hits=d.get('query',{}).get('geosearch',[])
    t=set(toks(r['name'])); res=[]
    for h in hits:
        tt=set(toks(h['title']))
        m=len(t&tt)
        if t and (m>=2 or (m==1 and len(t)==1) or (m>=1 and len(t)<=2)):
            res.append({'title':h['title'],'dist':h['dist'],'m':m})
    res.sort(key=lambda x:(-x['m'],x['dist']))
    out[r['slug']]={'name':r['name'],'category':r['category'],'n_geo':len(hits),'cands':res[:6]}
    time.sleep(15)
    if n%10==0: json.dump(out,open('geo.json','w')); print(n,file=sys.stderr,flush=True)
json.dump(out,open('geo.json','w'),indent=1)
have=[k for k,v in out.items() if v['cands']]
print('places with candidates',len(have),'of',len(out))
