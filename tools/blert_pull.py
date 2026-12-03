# Pull completed normal-mode TFA raids from blert.io: room splits for many raids, attack events for a sample.
import json, time, urllib.request, urllib.parse, sys, os, random
API = 'https://blert.io/api/v1'
SPL = [400, 401, 410, 411, 420, 430, 440, 450, 460, 470, 480]
def get(url):
    for i in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'TfaLab-sim'}), timeout=60) as r:
                rem = int(r.headers.get('x-ratelimit-remaining') or 50); reset = int(r.headers.get('x-ratelimit-reset') or 0)
                body = json.loads(r.read() or b'null')
                if rem < 3 and reset: time.sleep(max(1, reset - time.time() + 1))
                return body
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(15); continue
            if e.code == 404: return None
            time.sleep(3)
        except Exception as e: time.sleep(3)
    return None
raids = []
if os.path.exists('raids.json'): raids = json.load(open('raids.json'))
if len(raids) <= 100:
    raids = []
    after = None
    for page in range(int(sys.argv[1]) if len(sys.argv) > 1 else 40):
        q = {'type': 7, 'status': 1, 'mode': 40, 'limit': 100, 'sort': '-startTime', 'extraFields': ','.join(f'splits:{s}' for s in SPL)}
        if after: q['after'] = after
        d = get(API + '/challenges?' + urllib.parse.urlencode(q))
        if not d: break
        raids += d
        import datetime
        after = str(int(datetime.datetime.fromisoformat(d[-1]['startTime'].replace('Z','+00:00')).timestamp()*1000))
        print('page', page, len(raids), after, flush=True)
        if len(d) < 100: break
    json.dump(raids, open('raids.json', 'w'))
# attack events for a sample of raids per scale
STAGES = {60: 'ag', 61: 'ezekiel', 62: 'bork', 63: 'moia', 64: 'dreadnoth', 66: 'xarth', 67: 'ocellus'}
os.makedirs('ev', exist_ok=True)
random.seed(1)
by = {}
for r in raids: by.setdefault(r['scale'], []).append(r)
sample = []
for sc, lst in sorted(by.items()): sample += random.sample(lst, min(len(lst), int(sys.argv[2]) if len(sys.argv) > 2 else 25))
for r in sample:
    rid = r['uuid']
    for st, name in STAGES.items():
        fn = f'ev/{rid}.{st}.json'
        if os.path.exists(fn): continue
        if str(400 + (st - 60) * 10 + 10) not in r.get('splits', {}): continue
        d = get(f'{API}/raids/tfa/{rid}/events?stage={st}&type=5')
        json.dump(d, open(fn, 'w'))
    print('events', rid, r['scale'], flush=True)
print('done')
