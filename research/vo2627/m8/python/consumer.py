"""Run with -I -B in a fresh environment using the installed Python API."""
import copy
import ctypes as c
import gc
import json
import os
import pickle
import sys
import threading
import weakref
import _xxsubinterpreters as interpreters
from pathlib import Path

import lean_probe as p
from lean_probe import _assets as assets, _native as graph
from lean_probe import views as live
from lean_probe.views import Session, collect

checks = rejected = 0


def check(test):
    global checks
    if not test:
        raise AssertionError("Python caller")
    checks += 1


def reject(reason, fn, *args):
    global rejected
    try:
        fn(*args)
    except BaseException as exc:
        if isinstance(reason, int):
            if not isinstance(exc, p.LeanBridgeError) or exc.status != reason:
                raise
        elif not isinstance(exc, reason):
            raise
        rejected += 1
        check(assets.live() == 0)
        check(p.tree(leaf) == leaf)
    else:
        raise AssertionError(f"{fn} accepted a case that should fail with {reason}")


big = 2**4096 + 91
key = "n\0💠"
leaf = p.TreeLeaf(big)
other = p.TreeLeaf(71)
tree = p.TreeChildren((leaf, other))
checked = p.CheckedNat(big, 2)
bad = p.CheckedNat(1, 0)
pairs = p.TreeEntries((("2", other), ("10", leaf)))
ordered = p.TreeEntries(tuple(reversed(pairs.pairs)))
duplicate = p.TreeEntries((("x", leaf), ("x", other)))
nl = p.NestedTreeLeaf(big)
none = p.NestedTreeLeaf(1)
nest = p.NestedTreeBranch(p.EntriesTreeXa5cab6a4da16(((key, nl),)))
keys = ("", "\0", "1", "10", "2", "-0", "01", "1.0", "1e3", "9223372036854775808",
        "True", "None", "__proto__", "é", "e\u0301", "\ue000", "\U00010000", key)
model = assets._contract["model"]


def layout():
    check(sys.prefix != sys.base_prefix)
    check(Path(p.__file__).is_relative_to(sys.prefix))
    check(assets._contract["route"] == sys.argv[1])
    check(assets.order == sys.argv[2])
    check(assets._copy_id() == assets._view_id() != 0)
    check(len(assets._mapped()) == 4 and all(len(v) == 1 for v in assets._mapped().values()))
    check(all(path.is_relative_to(sys.prefix) for path in assets._paths.values()))
    check(("typing_extensions" in sys.modules) == (sys.version_info.minor == 11))
    check(len(model["types"]) == 53)
    sizes = {line.split()[0]: line.split()[1:] for line in Path("sizes.txt").read_text().splitlines()}
    offsets = 0
    for i, (name, size, align) in enumerate(model["types"]):
        raw = getattr(graph, f"_Raw{i}")
        expected = sizes[name]
        check(c.sizeof(raw) == size == int(expected[0]))
        check(c.alignment(raw) == align == int(expected[1]))
        actual = []
        for field, typ in raw._fields_:
            position = getattr(raw, field).offset
            if field == "cases":
                for case, variant in typ._fields_:
                    for sub, _ in variant._fields_:
                        actual.append(position + getattr(typ, case).offset + getattr(variant, sub).offset)
            else:
                actual.append(position)
        check(len(actual) == len(expected[2:]))
        for position, spec in zip(actual, expected[2:]):
            check(position == int(spec.split("=")[1]))
            offsets += 1
    return {"offsets": offsets, "types": len(sizes)}


def copies():
    a, b = p.A(33), p.B(57)
    calls = {
        "first": a, "second": b, "checked": checked, "tree": tree, "nested": nest,
        "bare": p.BoxNatX147a015d954d(big), "box": p.TreeBox(tree), "entries": duplicate,
        "standard": p.EqBoxStringtoBEqX69293ace6600(key),
        "nested_box": p.BoxBoxNatXa3d2fa259440(p.BoxNatX147a015d954d(big)),
        "width3": p.Width3NatX10ea96993390(big), "width4": p.Width4NatXbd3b5ba6c46a(99),
        "phantom": p.TreeTag(big), "both": p.Even(p.Some(p.Odd(p.Some(p.Even(None))))),
        "direct_chain": p.ChainNatX4714c02ae5a1(big, None),
        "nat_chain": p.NatChain(big, p.Some(p.NatChain(1, None))),
        "text_chain": p.TextChain(key, p.Some(p.TextChain("tail", None))),
        "inherited": p.NatChild(p.NatParent(big), p.Some(p.NatChild(p.NatParent(7), None))),
        "left": p.LeftNat(big, p.Some(p.RightNatXacdd2451aa4a(None))),
        "right": p.RightNat(p.Some(p.LeftNatX6e43cc965486(big, None))),
        "outline": p.OutlineNode(p.ChildrenOutlineXe1ad25684518((p.OutlineTip(big),))),
    }
    check(set(calls) | {"swap_aliases", "ordered", "repeated", "result_only", "twice"} == set(model["api"][:26]))
    for name, value in calls.items():
        fn = getattr(p, name)
        result = fn(value)
        check(result == value and result is not value)
        reject(TypeError, fn, None)
    check(p.swap_aliases((a, b), (b, a)) == (b, a))
    check(p.ordered((big, key), (key, 71)) == ((big, key), (key, 71)))
    check(p.repeated(a, a) == (a, a))
    check(p.twice(checked, checked) == (checked, checked))
    check(p.result_only(0) is None)
    check(p.result_only(9) == p.Some(p.CheckedNat(9, 9)))
    reject(4, p.checked, bad)
    reject(4, p.twice, checked, bad)
    reject(TypeError, p.first, b)
    reject(TypeError, p.second, a)
    reject(TypeError, p.swap_aliases, (a, b), (a, b))
    reject(TypeError, p.ordered, (big, key), (key, True))
    reject(TypeError, p.repeated, a, b)
    reject(ValueError, p.text_chain, p.TextChain("\ud800", None))
    for value in [0, 1, 2**53 + 1, 2**64, 2**127 - 1, big, 1 << 16384]:
        check(p.tree(p.TreeLeaf(value)).n == value)
    for value in [False, "1", 1.0, None]:
        reject(TypeError, p.result_only, value)
        reject(TypeError, p.tree, p.TreeLeaf(value))
    reject(ValueError, p.tree, p.TreeLeaf(-1))
    mutable = [tree, tree]
    copied = p.tree(p.TreeChildren(mutable))
    mutable.clear()
    check(copied.xs == (tree, tree) and copied.xs[0] is not copied.xs[1])
    cycle = p.TreeChildren([])
    cycle.xs.append(cycle)
    reject(ValueError, p.tree, cycle)
    for fn, value, wrap, last in [
        (p.tree, leaf, lambda v: p.TreeChildren((v,)), 63),
        (p.outline, p.OutlineTip(1), lambda v: p.OutlineNode(p.ChildrenOutlineXe1ad25684518((v,))), 42),
        (p.nested, nl, lambda v: p.NestedTreeBranch(p.EntriesTreeXa5cab6a4da16((("a", v),))), 31)
    ]:
        for _ in range(last):
            value = wrap(value)
        check(fn(value) == value)
        reject(ValueError, fn, wrap(value))
    failures = 0
    for i in range(64):
        assets.fail_copy(i)
        try:
            check(p.tree(tree) == tree)
        except p.LeanBridgeError as exc:
            check(exc.status == 3)
            failures += 1
        else:
            break
        finally:
            assets.fail_copy(c.c_size_t(-1).value)
        check(assets.live() == 0 and p.tree(tree) == tree)
    check(0 < failures < 64)
    return {"operations": len(calls) + 5, "allocationFailures": failures}


def dictionaries():
    check(p.entries(duplicate) == duplicate)
    values = tuple((k, p.TreeLeaf(i)) for i, k in enumerate(keys))
    for fn in (p.entry_trees, p.hash_trees):
        check(fn(p.TreeEntries(values)).pairs == tuple(sorted(values)))
        check(fn(pairs) == ordered)
        check(fn(p.TreeEntries([])) == p.TreeEntries(()))
        for k in keys:
            reject(4, fn, p.TreeEntries(((k, leaf), (k, other))))
        for invalid in (1, None, True, 1.0, b"x"):
            reject(TypeError, fn, p.TreeEntries(((invalid, leaf),)))
        reject(ValueError, fn, p.TreeEntries((("\udfff", leaf),)))
    check(p.nested_trees(nest) == nest)
    repeated = p.NestedTreeBranch(p.EntriesTreeXa5cab6a4da16((("a", nl), ("a", nl))))
    check(p.nested(repeated) == repeated)
    reject(4, p.nested_trees, repeated)
    reject(4, p.nested_trees, p.NestedTreeBranch(p.EntriesTreeXa5cab6a4da16((("b", repeated),))))
    reject(4, p.bad_nested, nest)
    reject(4, p.bad_entries, pairs)
    return {"operations": 5, "distinctKeys": len(keys)}
def cleanup(session):
    gc.collect()
    counts = session.counts()
    check(counts["owners"] == counts["slots"] == assets.live() == 0)


def views():
    with Session() as session:
        with session.tree(tree) as root:
            child = root.child(0)
            kept = child.retain()
            check(child.snapshot() == kept.snapshot() == leaf)
            check(root.info()[1] == 2)
            check(root.pass_back().snapshot() == tree)
            check(root.replace_element(0, root.child(1)).snapshot().xs == (other, other))
            check(root.replace_variant(child).snapshot() == leaf)
            reject(4, root.replace_element, 12, kept)
            reject(6, root.child, 7)
            for index in (-1, 2**32, False, 1.0):
                reject(ValueError, root.child, index)
            reject(1, child.transfer)
            for fn in (copy.copy, copy.deepcopy, pickle.dumps):
                reject(TypeError, fn, root)
            with Session() as foreign:
                reject(5, root.replace_variant, foreign.tree(leaf))
            check(root.snapshot() == tree)
            ticket = root.transfer()
            reject(5, root.snapshot)
            reject(5, child.snapshot)
            with ticket.take() as taken:
                check(taken.snapshot() == tree)
                reject(5, ticket.take)
        check(kept.snapshot() == leaf)
        kept.close()
        kept.close()
        reject(5, kept.snapshot)
        cleanup(session)
        with session.checked(checked) as obj:
            check(obj.pass_back().snapshot() == checked)
            check(obj.replace_fields(p.CheckedNat(5, 4)).snapshot() == p.CheckedNat(5, 4))
            reject(4, obj.replace_fields, bad)
            check(obj.snapshot() == checked)
        reject(4, session.checked, bad)
        with session.entries(duplicate) as raw:
            check(raw.pass_back().snapshot() == duplicate)
            reject(1, raw.lookup, "x")
        with session.nested(nest) as obj:
            check(obj.pass_back().snapshot() == nest)
        with session.nested_trees(nest) as obj:
            check(obj.lookup(key).snapshot() == nl)
            check(obj.insert("new", obj.lookup(key)).remove("new").snapshot() == nest)
            check(obj.pass_back().snapshot() == nest)
        for start in [session.entry_trees, session.hash_trees]:
            reject(4, start, duplicate)
            with start(pairs) as obj, session.tree(leaf) as replacement:
                check(obj.pass_back().snapshot() == ordered)
                reject(6, obj.lookup, key)
                reject(6, obj.remove, "missing")
                reject(TypeError, obj.lookup, 10)
                reject(ValueError, obj.lookup, "\udfff")
                for k in keys:
                    if k in ("10", "2"):
                        continue
                    with obj.insert(k, replacement) as changed:
                        check(changed.lookup(k).snapshot() == leaf)
                        check(changed.remove(k).snapshot() == ordered)
                        reject(4, changed.insert, k, replacement)
                        check(changed.lookup(k).snapshot() == leaf)
                check(obj.snapshot() == ordered)
        cleanup(session)
        with session.tree(tree) as obj:
            for fn in [obj.retain, obj.snapshot, obj.pass_back, lambda: obj.child(1)]:
                live._fail(session._current(), 0)
                try:
                    reject(3, fn)
                finally:
                    live._fail(session._current(), c.c_size_t(-1).value)
                check(obj.snapshot() == tree)
                check(session.counts()["slots"] == 1)
            raised = KeyboardInterrupt("interrupted visit")

            def interrupt(value):
                check(value is obj)
                reject(7, session.close)
                raise raised

            try:
                obj.visit(interrupt)
            except KeyboardInterrupt as error:
                check(error is raised)
            else:
                raise AssertionError("lost callback exception")
            detached = []
            obj.visit(lambda value: detached.append(value.snapshot()))
            check(detached == [tree])
            # Fail while lifting a native result. Both result paths must still clear the arena.
            checkpoint = graph._graph_checkpoint

            def abort():
                raise MemoryError("injected conversion failure")

            original = graph._graph_output47
            for fn in (obj.snapshot, lambda: p.tree(tree)):
                def fail_output(*args):
                    graph._graph_checkpoint = abort
                    return original(*args)
                graph._graph_output47 = fail_output
                try:
                    try:
                        fn()
                    except MemoryError:
                        check(assets.live() == 0)
                    else:
                        raise AssertionError("conversion failure ignored")
                finally:
                    graph._graph_checkpoint = checkpoint
                    graph._graph_output47 = original
                check(obj.snapshot() == tree and p.tree(tree) == tree)
        cleanup(session)
        expired = session.tree(tree)
        saved = expired.snapshot()
    reject(5, expired.snapshot)
    check(saved == tree)
    return {"sites": 7}


def isolation():
    with Session() as session:
        root = session.tree(tree)
        child = root.child(1)
        survivor = child.retain()
        ref = weakref.ref(root)
        del root
        gc.collect()
        check(ref() is None)
        reject(5, child.snapshot)
        check(survivor.snapshot() == other)
        survivor.close()
        cleanup(session)
        ring = [session.tree(tree)]
        ref = weakref.ref(ring[0])
        ring.append(ring)
        del ring
        cleanup(session)
        check(ref() is None)
        # A foreign thread can lose the final reference. Only the opening thread releases it.
        queue = [session.tree(tree)]
        ref = weakref.ref(queue[0])
        keep = session.tree(leaf)
        denied = []

        def worker():
            for fn in (keep.snapshot, keep.close, session.close, Session, lambda: p.tree(leaf)):
                try:
                    fn()
                except p.LeanBridgeError as exc:
                    denied.append(exc.status)
            queue.clear()
            gc.collect()

        thread = threading.Thread(target=worker)
        thread.start()
        thread.join()
        check(denied == [5] * 5 and ref() is None)
        check(session.counts()["slots"] == 1)
        check(keep.snapshot() == leaf)
        sub = interpreters.create()
        try:
            interpreters.run_string(sub, """
try:
    import lean_probe
except ImportError as exc:
    assert 'main CPython' in str(exc), str(exc)
else:
    raise AssertionError('foreign interpreter')
""")
        finally:
            interpreters.destroy(sub)
        pid = os.fork()
        if pid == 0:
            count = 0
            for fn in (keep.snapshot, Session, lambda: p.tree(tree), keep.close):
                try:
                    fn()
                except p.LeanBridgeError as exc:
                    count += int(exc.status == 5)
                except BaseException:
                    os._exit(2)
            os._exit(0 if count == 4 else 1)
        check(os.waitpid(pid, 0)[1] == 0)
        check(keep.snapshot() == leaf and p.tree(tree) == tree)
        keep.close()
        cleanup(session)
    collect()
    return {"thread": "refused", "fork": "refused", "subinterpreter": "refused", "gc": "drained"}


report = {}
for suite in (layout, copies, dictionaries, views, isolation):
    checks = rejected = 0
    data = suite()
    check(assets.live() == 0)
    report[suite.__name__] = dict(data, checks=checks, rejected=rejected)
print(json.dumps(report, sort_keys=True))
