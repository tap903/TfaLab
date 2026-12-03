// Builds blert.json (community room times, weapon mix, spec use) and mix.json (my weapon mix per room) for the sim.
const fs=require('fs'); global.window=global; eval(fs.readFileSync('tfasim/engine.js','utf8')+';global.TFAEngine=TFAEngine');
const E=global.TFAEngine; const nm={}; for (const i of E.items) nm[i.id]=i.name;
const SPLIT={410:'ag',420:'ezekiel',430:'bork',440:'moia',450:'dreadnoth',470:'xarth',480:'ocellus'};
const STAGE={60:'ag',61:'ezekiel',62:'bork',63:'moia',64:'dreadnoth',66:'xarth',67:'ocellus'};
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))]};
const raids=JSON.parse(fs.readFileSync('blert2/raids.json'));
const times={};
for (const r of raids) { if (r.scale<1||r.scale>5) continue; for (const [s,k] of Object.entries(SPLIT)) { const v=r.splits&&r.splits[s]; if (!v||!v.accurate) continue; ((times[k]=times[k]||{})[r.scale]=times[k][r.scale]||[]).push(v.ticks*0.6); } }
const rooms={}; for (const [k,d] of Object.entries(times)) { rooms[k]={}; for (const [n,a] of Object.entries(d)) if (a.length>=5) rooms[k][n]={n:a.length,median:+q(a,.5).toFixed(1),p10:+q(a,.1).toFixed(1),p90:+q(a,.9).toFixed(1),p25:+q(a,.25).toFixed(1)}; }
const cls=(w)=>!w?null:/^Twisted bow|venator|blowpipe|Scorching bow|chinchompa|Armadyl crossbow|Bow of faerdhinen/i.test(w)?'ranged':/^Ascension crossbows/.test(w)?'ranged2':/staff|Kodai|wand|shadow|sceptre|Eye of Ayak|Purging|Tome|trident/i.test(w)?'magic':/Zaryte crossbow|Ralos|Elder maul|warhammer|claws|Bandos godsword|Voidwaker|Dragon dagger|kisten/i.test(w)?'spec':'melee';
const SPEC_TYPES={58:'Zaryte crossbow',119:'Crimson kisten',85:'Elder maul',28:'Dragon warhammer',89:'Burning claws',20:'Dragon claws',62:'Tonalztics of Ralos'};
const mix={}, specs={}, kills={}, smork={};
for (const f of fs.readdirSync('blert2/ev')) { const [rid,st]=f.split('.'); const k=STAGE[+st]; const ev=JSON.parse(fs.readFileSync('blert2/ev/'+f))||[]; if (!ev.length) continue;
  const players=new Set(ev.filter(e=>e.type===5).map(e=>e.player&&e.player.name)); (kills[k]=kills[k]||[]).push(players.size);
  for (const e of ev) { if (e.type!==5) continue; const w=nm[(e.attack.weapon||{}).id]; const c=cls(w); if (!c) continue;
    if (SPEC_TYPES[e.attack.type]) { specs[k]=specs[k]||{}; specs[k][SPEC_TYPES[e.attack.type]]=(specs[k][SPEC_TYPES[e.attack.type]]||0)+1; continue; }
    if (c==='spec') continue; mix[k]=mix[k]||{}; mix[k][c]=(mix[k][c]||0)+1;
    if (k==='bork') { const t=(e.attack.target||{}).id; if (t) smork[t]=(smork[t]||0)+1; } } }
const norm=(o)=>{const t=Object.values(o).reduce((a,b)=>a+b,0);const r={};for(const[k,v]of Object.entries(o))r[k]=+(v/t).toFixed(3);return r};
const out={source:'blert.io, completed normal-mode raids '+raids[raids.length-1].startTime.slice(0,10)+' to '+raids[0].startTime.slice(0,10),raids:raids.length,rooms,mix:{},specsPerPlayer:{},borkTargets:smork};
for (const k of Object.keys(mix)) { out.mix[k]=norm(mix[k]); const pk=kills[k].reduce((a,b)=>a+b,0); out.specsPerPlayer[k]={}; for (const [w,n] of Object.entries(specs[k]||{})) out.specsPerPlayer[k][w]=+(n/pk).toFixed(2); }
fs.writeFileSync('tfasim/blert.json',JSON.stringify(out));
console.log(JSON.stringify(out.rooms.ag), JSON.stringify(out.mix), JSON.stringify(out.specsPerPlayer), JSON.stringify(smork));
// my own mix from anim-self
const D='/mnt/user-data/uploads/fracturedarchive-logs'; const LOGR={archiveguardian:'ag',bork:'bork',ezekiel:'ezekiel',necromancer:'moia',dreadnoth:'dreadnoth',xarth:'xarth',finalboss:'ocellus'};
const A={melee:[15122,15123,15130,15131],ranged:[426],ranged2:[15114,15116]}; const my={}; const mySpec={}; const myKills={};
for (const d of fs.readdirSync(D).filter(x=>fs.statSync(D+'/'+x).isDirectory())) for (const f of fs.readdirSync(D+'/'+d)) { const k=LOGR[f.split('-')[0]]; if (!k) continue; myKills[k]=(myKills[k]||0)+1;
  for (const line of fs.readFileSync(D+'/'+d+'/'+f,'utf8').split('\n')) { const p=line.split(','); if (p[1]!=='anim-self') continue; const a=+p[2];
    for (const [c,ids] of Object.entries(A)) if (ids.includes(a)) { my[k]=my[k]||{}; my[k][c]=(my[k][c]||0)+1; }
    if (a===9168) mySpec[k]=(mySpec[k]||0)+1; } }
const mine={}; for (const k of Object.keys(my)) mine[k]={mix:norm(my[k]),attacks:Object.values(my[k]).reduce((a,b)=>a+b,0),zcbSpecsPerKill:+((mySpec[k]||0)/myKills[k]).toFixed(2),kills:myKills[k]};
fs.writeFileSync('tfasim/mix.json',JSON.stringify(mine)); console.log(JSON.stringify(mine));
