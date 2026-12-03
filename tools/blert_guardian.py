import json,urllib.request,random,time,os,collections
r=json.load(open('raids.json')); random.seed(7)
by=collections.defaultdict(list)
for x in r:
    if 1<=x['scale']<=5 and x.get('splits',{}).get('410',{}).get('accurate'): by[x['scale']].append(x)
out=[]
for sc,l in sorted(by.items()):
    for x in random.sample(l,min(len(l),45)):
        fn=f"ag/{x['uuid']}.json"
        if not os.path.exists(fn):
            for i in range(6):
                try:
                    with urllib.request.urlopen(urllib.request.Request(f"https://blert.io/api/v1/raids/tfa/{x['uuid']}/events?stage=60",headers={'User-Agent':'TfaLab-sim'}),timeout=60) as resp:
                        rem=int(resp.headers.get('x-ratelimit-remaining') or 50); reset=int(resp.headers.get('x-ratelimit-reset') or 0); ev=json.loads(resp.read())
                    if rem<3: time.sleep(max(1,reset-time.time()+1))
                    break
                except Exception as e: time.sleep(10); ev=None
            json.dump(ev,open(fn,'w'))
        ev=json.load(open(fn)) or []
        seq=[]; hp=None; mx=None; downs=0; ups=[]; ids=[]
        last=None
        for e in ev:
            if e['type'] in (7,8) and e['npc']['id'] in (16659,16660):
                v=e['npc'].get('hitpoints') or 0; cur=v>>16; m=v&0xffff
                if m: mx=m
                hp=cur
                if e['npc']['id']!=last: ids.append((e['tick'],e['npc']['id'],cur)); last=e['npc']['id']
            if e['type']==350: downs+=1
            if e['type']==351: ups.append((e['tick'],hp))
        out.append({'scale':sc,'ticks':x['splits']['410']['ticks'],'max':mx,'downs':downs,'ups':ups,'ids':ids})
    print(sc,flush=True)
json.dump(out,open('ag_summary.json','w'))
