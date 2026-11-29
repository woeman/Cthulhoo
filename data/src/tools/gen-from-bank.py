#!/usr/bin/env python3
"""Writes the first draft of an easy question whose answers are the union of
questions already in the bank (for example "Name a country" from the continent
questions). Run once, then tune the .txt by hand: it is the source from then on.

  python3 data/src/tools/gen-from-bank.py <spec.json> > data/src/easy/<id>.txt
"""
import json, glob, re, sys, unicodedata
root = __file__.rsplit('/data/', 1)[0]
P = {}
for f in glob.glob(root + '/data/*.json') + glob.glob(root + '/packs/*.json'):
    d = json.load(open(f))
    if isinstance(d, dict):
        for p in d.get('prompts', []):
            P[p['id']] = p
def key(s):
    s = unicodedata.normalize('NFKD', s.lower())
    return re.sub(r'[^a-z0-9]', '', re.sub(r'^the ', '', s))
spec = json.load(open(sys.argv[1]))
t1 = [key(x) for x in spec.get('tier1', [])]
t2 = [key(x) for x in spec.get('tier2', [])]
skip = {key(x) for x in spec.get('skip', [])}
merged = {}
for sid in spec['sources']:
    for a in P[sid]['answers']:
        k = key(a['answer'])
        if k in skip: continue
        m = merged.setdefault(k, {'answer': a['answer'], 'aliases': [], 'tier': 9, 'lore': None, 'six': False})
        for al in a.get('aliases', []):
            if al not in m['aliases'] and al != m['answer']: m['aliases'].append(al)
        m['tier'] = min(m['tier'], a['tier'])
        if a.get('lore') and not m['lore']: m['lore'] = a['lore']
        if a['tier'] == 6: m['six'] = True
keep6 = {key(x) for x in spec.get('tier6', [])}
out = []
for k, m in merged.items():
    if k in t1: tier = 1
    elif k in t2: tier = 2
    elif k in keep6: tier = 6
    else: tier = max(spec.get('floor', 3), min(5, m['tier'] + spec.get('bump', 1)))
    order = t1.index(k) if k in t1 else 999
    out.append((tier, order, m))
out.sort(key=lambda x: (x[0], x[1]))
print(spec['head'].strip())
print('---')
for tier, _, m in out:
    line = f"{tier} " + ' | '.join([m['answer']] + m['aliases'])
    if m['lore'] and (tier == 6 or m['six'] is False and tier >= 4): line += ' :: ' + m['lore']
    elif m['lore'] and tier == 5: line += ' :: ' + m['lore']
    print(line)
answers = set(merged)
seen = set()
for sid in spec['sources']:
    for t in P[sid].get('traps', []):
        names = [n for n in [t['answer']] + t.get('aliases', []) if key(n) not in answers and key(n) not in seen and key(n) not in skip]
        if not names or key(t['answer']) in spec.get('droptraps', []): continue
        if spec.get('traps') == 'none': continue
        seen.update(key(n) for n in names)
        print('x ' + ' | '.join(names) + ' :: ' + t['reason'])
for l in spec.get('tail', []): print(l)
