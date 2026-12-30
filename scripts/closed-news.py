#!/usr/bin/env python3
"""Closures the news reported: data/curated/closed-news.tsv onto the open places (ADR-096).

`match` is a pattern for the name, `where` one for the address (blank: every outlet), `closed` is
closed, maybe (some outlets, or for now) or blank with a closing date still to come. Rows go into
open-closed.tsv; what is already there stays.

  python3 -I scripts/closed-news.py PLACES.json
"""
import csv
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'curated'
HEAD = ['id', 'name', 'closed', 'why', 'on', 'source', 'address']


def main(path: str) -> None:
    got = json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
    places = got if isinstance(got, list) else got['places']
    moved = {r['id']: r['address'] for r in rows('open-moves.tsv') if r['address']}
    out = {r['id']: r for r in rows('open-closed.tsv')}
    for n in rows('closed-news.tsv'):
        hits = []
        for p in places:
            where = ' '.join([moved.get(p['id']) or p['address'] or '', p['name']])
            if not re.search(n['match'], p['name'], re.I):
                continue
            if n['where'] and not re.search(n['where'], where, re.I):
                continue
            hits.append(p)
            old = out.get(p['id'])
            if old and (old['closed'] == 'closed' or (not n['closed'] and old['closed'])):
                continue
            out[p['id']] = {
                'id': p['id'],
                'name': re.sub(r'\s+', ' ', p['name']),
                'closed': n['closed'],
                'why': 'checked' if n['closed'] else '',
                'on': n['on'] if not n['closed'] else '',
                'source': n['source'],
                'address': re.sub(r'\s+', ' ', p['address'] or ''),
            }
        print(f"{n['match'][:34]:36}{len(hits):4}  " + ' | '.join(f"{p['name'][:30]} @ {(p['address'] or '')[:26]}" for p in hits[:7]))
    with open(HERE / 'open-closed.tsv', 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, HEAD, delimiter='\t', lineterminator='\n')
        w.writeheader()
        w.writerows(out[k] for k in sorted(out))
    print(len(out), 'places in open-closed.tsv')


def rows(name: str) -> list:
    with open(HERE / name, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))


if __name__ == '__main__':
    main(sys.argv[1])
