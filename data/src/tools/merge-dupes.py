#!/usr/bin/env python3
"""Tidies a generated source: an answer whose shown name an earlier answer
already accepts is folded into that earlier answer (its spellings become
spellings of the earlier one).  python3 merge-dupes.py <file.txt>"""
import re, sys, unicodedata
def key(s):
    s = unicodedata.normalize('NFKD', s.lower())
    return re.sub(r'[^a-z0-9]', '', re.sub(r'^the ', '', s))
p = sys.argv[1]
head, body = open(p).read().split('\n---\n')
owner = {}; rows = []
for l in body.split('\n'):
    m = re.match(r'^([1-6])(\*?) (.*)$', l)
    if not m or '+' in l[:3]:
        rows.append([l]); 
        if l[:2] in ('1+','2+','3+','4+','5+'):
            for n in l[3:].split(' :: ')[0].split(' | '): owner.setdefault(key(n), None)
        continue
    names, _, lore = m.group(3).partition(' :: ')
    names = [n.strip() for n in names.split(' | ')]
    k = key(names[0])
    if k in owner and owner[k] is not None:
        row = owner[k]
        for n in names:
            if key(n) not in owner: row[1].append(n); owner[key(n)] = row
        continue
    if k in owner: continue  # a run already names it
    row = [m.group(1) + m.group(2), [], lore]
    for n in names:
        if key(n) not in owner: row[1].append(n); owner[key(n)] = row
    rows.append(row)
out = []
for r in rows:
    if len(r) == 1: out.append(r[0])
    else: out.append(f"{r[0]} " + ' | '.join(r[1]) + (f" :: {r[2]}" if r[2] else ''))
open(p, 'w').write(head + '\n---\n' + '\n'.join(out))
