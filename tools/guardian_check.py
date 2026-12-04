import csv,glob,collections,sys,json
HP={1:1100,2:1100,3:1600,4:2060,5:2520}; SH={1:550,2:550,3:800,4:1030,5:1260}
out=[]
for f in sorted(glob.glob('/mnt/user-data/uploads/fracturedarchive-logs/*/archiveguardian-*.csv')):
    rows=[r for r in csv.reader(open(f)) if len(r)>=6 and r[0].isdigit()]
    party=next((len(r[5].split('|')) for r in rows if r[1]=='hud-order'),None)
    done=any(r[1]=='chat' and 'Challenge complete' in r[5] for r in rows)
    if not done or party is None: continue
    wins=[]; cur=None; start=None
    for r in rows:
        t=int(r[0])
        if r[1]=='phase' and r[2] in('16659','16660','-1') and r[2]!=cur:
            if cur in('16659','16660'): wins.append([cur,start,t])
            cur=r[2]; start=t
    hits=[(int(r[0]),r[2],int(r[5] or 0)) for r in rows if r[1]=='hit-boss' and r[2]!='6']
    def dmg(a,b,lag=0): return sum(d for t,ty,d in hits if a+lag<=t<b+lag)
    w=[x for x in wins]
    downs=[x for x in w if x[0]=='16660']
    if len(downs)<1: continue
    d1=downs[0]
    # outcome: was the 2nd landing the final (death) one?
    nd=len(downs); oned = nd==2 or nd==1
    fly1=[x for x in w if x[0]=='16659']
    dd=dmg(d1[1],d1[2]); dd1=dmg(d1[1],d1[2],1)
    specs=collections.Counter(int(r[2]) for r in rows if r[1]=='anim-self' and d1[1]<=int(r[0])<d1[2])
    firsthit=min([t for t,ty,d in hits if t>=d1[1]] or [None])
    out.append(dict(f=f.split('/')[-1][16:31],party=party,downs=nd,oned=oned,d1len=d1[2]-d1[1],dmg=dd,dmg_lag1=dd1,left=round(1-dd/HP[party],3),left1=round(1-dd1/HP[party],3),
        fly1=dmg(fly1[0][1],fly1[0][2]) if fly1 else None, firstHitDelay=(firsthit-d1[1]) if firsthit else None,
        zcb=specs.get(9168,0)))
json.dump(out,open('/tmp/claude-0/-home-claude/8734f5a0-f3c0-52d4-9ea6-be714b12730c/scratchpad/agcheck.json','w'))
for o in out: print(o)
