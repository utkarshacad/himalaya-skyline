# Builds assets/data/treks-catalog.json, the list behind "treks by difficulty", from the master tables in
# docs/research/himalayan-treks-by-difficulty.md (deep research, 16 Dec 2026). Data only: nothing loads it yet.
#
# Used: python3 tools/trek/build-catalog.py
# Levels are the research's provisional, hand-assigned ones (1 Easy .. 5 Very hard). A "†" in the source marks a
# figure nobody checked against a source: such treks get "verified": false, and the app must say so or hide them.
import json, os, re

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
SRC = os.path.join(root, 'docs', 'research', 'himalayan-treks-by-difficulty.md')
OUT = os.path.join(root, 'assets', 'data', 'treks-catalog.json')
LABEL = {1: 'Easy', 2: 'Easy-Moderate', 3: 'Moderate', 4: 'Hard', 5: 'Very hard'}

INDIA = ('Uttarakhand', 'Himachal', 'Ladakh', 'J&K', 'Zanskar', 'Lahaul', 'Spiti', 'Sikkim', 'North Sikkim', 'West Sikkim',
         'Arunachal', 'West Bengal', 'Darjeeling', 'Kumaon', 'Garhwal')
def country(where):
    w = where.split(',')[0].split('→')[0].split('(')[0].strip()
    if 'Nepal' in w or w in ('Khumbu', 'Everest', 'Langtang', 'Annapurna', 'Manaslu', 'Mustang', 'Dolpo'): return 'Nepal'
    if w.startswith('Pakistan'): return 'Pakistan'
    if w.startswith('Bhutan'): return 'Bhutan'
    if w.startswith('Tibet'): return 'China (Tibet)'
    if any(w.startswith(x) for x in INDIA): return 'India'
    raise SystemExit('unknown country for: ' + where)

def slug(name):
    s = re.sub(r'\(.*?\)', '', name).replace('&', 'and').replace('→', ' to ')
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

def metres(text):
    """The trek's high point as a number (the first figure given: the main route, not an optional side summit), or None."""
    nums = [int(n.replace(',', '')) for n in re.findall(r'\d{1,2},\d{3}|\b\d{4}\b', text)]
    nums = [n for n in nums if 1500 <= n <= 7000]
    return nums[0] if nums else None

def days(text):
    t = text.replace('½', '0.5')
    nums = [float(n) for n in re.findall(r'\d+(?:\.\d+)?', re.sub(r'\(.*?\)', '', t))]
    if 'day' in t and not nums: nums = [1]
    if not nums: return None
    lo, hi = min(nums), max(nums)
    return {'min': lo if lo % 1 else int(lo), 'max': hi if hi % 1 else int(hi)}

def status(notes):
    n = notes.lower()
    if re.search(r'\bclosed\b|no new permits|no permits since|called off|suspended|season cancelled|effectively closed', n): return 'closed'
    if re.search(r'restricted|permit|approval|guide|ilp|pap|banned|ban\b|prohibited', n): return 'restricted'
    return 'open'

def clean(t): return re.sub(r'\*\*|\[([^\]]+)\]\([^)]+\)', lambda m: m.group(1) or '', t).strip()

text = open(SRC, encoding='utf8').read()
master = text[text.index('## The master list'):text.index('## December 2026')]
treks, level, pk = [], None, False
for line in master.splitlines():
    m = re.match(r'### Level (\d)', line)
    if m: level = int(m.group(1)); continue
    if line.startswith("### Pakistan's Karakoram"): pk = True; continue
    if not line.startswith('| ') or line.startswith('| Trek') or line.startswith('| Level') or line.startswith('|---'): continue
    c = [x.strip() for x in line.strip().strip('|').split('|')]
    if pk:
        lv, name, rng, high, dur, grades, notes = c
        where, cty, rng = 'Gilgit-Baltistan / Chitral', 'Pakistan', ('hindukush' if rng.startswith('HK') else 'karakoram')
    else:
        name, where, high, dur, grades, notes = c
        lv, cty, rng = str(level), country(where), 'himalaya'
    up = '↑' in lv
    lvn = int(re.match(r'\d', lv).group(0)) if not re.match(r'\d-\d', lv) else int(lv[-1])
    row = ' '.join(c)
    name_c = clean(name).replace('†', '').strip()
    t = {
        'id': slug(name_c), 'name': name_c, 'level': lvn, 'levelLabel': LABEL[lvn],
        'country': cty, 'region': clean(where).replace('†', '').strip(), 'range': rng,
        'highPoint': {'m': metres(high), 'text': clean(high)},
        'days': days(clean(dur)), 'daysText': clean(dur),
        'operatorGrades': clean(grades) if grades not in ('—', '') else None,
        'notes': clean(notes) or None, 'status': status(clean(notes)),
        'verified': '†' not in row,
    }
    if up: t['likelyHarder'] = True   # probably one level up once nights high and days from road are counted
    if re.match(r'\d-\d', lv): t['levelRange'] = [int(lv[0]), int(lv[-1])]
    treks.append(t)

seen = {}
for t in treks:   # same name twice (e.g. two variants): keep ids unique
    if t['id'] in seen: seen[t['id']] += 1; t['id'] += '-' + str(seen[t['id']])
    else: seen[t['id']] = 1
treks.sort(key=lambda t: (t['level'], t['highPoint']['m'] or 0, t['name']))
out = {
    'about': 'Himalayan treks sorted by difficulty. Levels are provisional and hand-assigned (see docs/research/himalayan-treks-by-difficulty.md); '
             '"verified": false means at least one figure was not checked against a source. Status (open / restricted / closed) is read from the notes as of December 2026; check the notes before showing it.',
    'levels': LABEL, 'asOf': '2026-12', 'count': len(treks), 'treks': treks,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf8') as f: json.dump(out, f, ensure_ascii=False, indent=1); f.write('\n')
print(OUT, len(treks), 'treks')
