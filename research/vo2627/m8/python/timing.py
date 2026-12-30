"""Measure the already installed API in a fresh Python process."""
import gc
import json
import os
import sys
from time import perf_counter_ns as clock

start = clock()
import lean_probe as p
from lean_probe import _assets as assets
from lean_probe.views import Session

loaded = clock() - start
tree = p.TreeChildren(tuple(p.TreeLeaf(i) for i in range(1, 129)))
start = clock()
session = Session()
opened = clock() - start
start = clock()
first = p.tree(tree)
copied = clock() - start
assert first == tree
start = clock()
root = session.tree(tree)
created = clock() - start


def one_copy():
    return p.tree(tree).xs[63].n


def one_fresh():
    with session.tree(tree) as parent, parent.child(63) as child:
        return child.snapshot().n


def one_existing():
    with root.child(63) as child:
        return child.snapshot().n


def scan_copy():
    return sum(item.n for item in p.tree(tree).xs)


def scan_snapshot():
    return sum(item.n for item in root.snapshot().xs)


def scan_children():
    total = 0
    for index in range(128):
        with root.child(index) as child:
            total += child.snapshot().n
    return total


cases = [one_copy, one_fresh, one_existing, scan_copy, scan_snapshot, scan_children]
rounds = []
for k in range(12):
    row = []
    for i in range(6):
        j = (i + k + int(sys.argv[1])) % 6
        start = clock()
        total = cases[j]()
        elapsed = clock() - start
        assert total == (64 if j < 3 else 8256)
        counts = session.counts()
        assert counts["owners"] == counts["slots"] == 1 and assets.live() == 0
        row.append([cases[j].__name__, elapsed, total])
    if k >= 3:
        rounds.append(row)
root.close()
gc.collect()
counts = session.counts()
assert counts["owners"] == counts["slots"] == 0
start = clock()
session.close()
closed = clock() - start
print(json.dumps(dict(route=assets._contract["route"], first=assets.order,
                      python=sys.version.split()[0], load=loaded, open=opened,
                      firstCopy=copied, root=created, close=closed,
                      rounds=rounds, final=counts)))
