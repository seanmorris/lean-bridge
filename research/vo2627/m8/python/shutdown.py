"""Observe the exit-time finalizers from an earlier registered hook."""
import atexit
import json
import os


@atexit.register
def verify():
    if session._ctx.value or assets.live() or root._final.alive or child._final.alive:
        os._exit(92)
    print(json.dumps({"shutdown": "released"}))


from lean_probe import _assets as assets, TreeChildren, TreeLeaf
from lean_probe.views import Session

session = Session()
root = session.tree(TreeChildren((TreeLeaf(17),)))
child = root.child(0)
assert child.snapshot().n == 17
assert session.counts()["owners"] == 1 and session.counts()["slots"] == 2
