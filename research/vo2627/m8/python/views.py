"""The optional View API for the seven reviewed result sites."""
import ctypes as c
import weakref
from collections import deque
from contextlib import contextmanager
from . import _assets as assets, _native as graph, _guard, LeanBridgeError


class _Token(c.Structure):
    _fields_ = [(s, c.c_uint64) for s in ("runtime", "slot", "generation", "seal")]


def _bind(name, *args, result=c.c_int):
    return assets.bind(assets._views, "vo_" + name, result, *args)


_ctx = c.c_void_p
_ptr = c.POINTER
_uint = c.c_uint32
_output = _ptr(_Token)
_key = _ptr(graph._Raw52)
_callback = c.CFUNCTYPE(None, c.c_void_p)
_open = _bind("open", _uint, c.c_char_p, _ptr(_ctx))
_destroy = _bind("destroy", _ptr(_ctx))
_close = _bind("close", _ctx, _output)
_retain = _bind("retain", _ctx, _Token, _output)
_pass = _bind("pass", _ctx, _uint, _Token, _output)
_child = _bind("child", _ctx, _Token, _uint, _output)
_lookup = _bind("lookup", _ctx, _Token, _key, _output)
_insert = _bind("insert", _ctx, _Token, _key, _Token, _output)
_remove = _bind("remove", _ctx, _Token, _key, _output)
_fields = _bind("replace_fields", _ctx, _Token, _ptr(graph._Raw36), _output)
_element = _bind("replace_element", _ctx, _Token, _uint, _Token, _output)
_variant = _bind("replace_variant", _ctx, _Token, _Token, _output)
_move = _bind("transfer", _ctx, _output, _output)
_take = _bind("take", _ctx, _output, _output)
_visit = _bind("visit", _ctx, _Token, _callback, c.c_void_p)
_info = _bind("info", _ctx, _Token, _ptr(_uint), _ptr(_uint))
_fail = _bind("fail_after", _ctx, c.c_size_t, result=None)
_counts = [_bind(name, _ctx, result=c.c_size_t) for name in ("owners", "live", "passes", "snapshots")]
_sites = {m["tag"]: m for m in assets._contract["model"]["methods"]}
_root, _snapshot = {}, {}
for _tag, _method in _sites.items():
    _shape = _method["shape"]
    _arg = _ptr(getattr(graph, "_Raw" + str(_method["type"])))
    _root[_tag] = _bind(_shape, _ctx, *([_uint] if _tag >= 3 else []), _arg, _output)
    _snapshot[_tag] = _bind("snapshot_" + _shape, _ctx, _Token, _arg)

_errors = ("ok", "invalid operation", "limit", "allocation", "rejected", "expired or foreign", "missing", "busy")


def _check(status):
    if status:
        raise LeanBridgeError(status, _errors[status] if 0 < status < len(_errors) else "unknown status")


def _index(index):
    if type(index) is not int or not 0 <= index < 2**32:
        raise ValueError("Expected a UInt32 index")
    return index


@contextmanager
def _input(number, value):
    convert = getattr(graph, "_graph_input" + str(number))
    checked = graph._GraphScope(True)
    try:
        convert(value, checked)
    finally:
        checked.close()
    scope = graph._GraphScope()
    try:
        yield c.byref(convert(value, scope))
    finally:
        scope.close()


# GC may run on a different thread. The initial thread drains finalizers in order.
_pending = deque()


def _release(ctx, token):
    if not _guard.current():
        _pending.append((ctx, token))
    elif ctx.value:
        if token is None:
            _check(_destroy(c.byref(ctx)))
        elif token.runtime:
            status = _close(ctx, c.byref(token))
            if status != 5:  # Closing a root has already invalidated all its borrows.
                _check(status)


def collect():
    """Drain pending releases on the initial thread."""
    assets._ensure_process()
    while _pending:
        _release(*_pending.popleft())


class _Resource:
    __slots__ = ("__weakref__",)

    def __enter__(self):
        self._current()
        return self

    def __exit__(self, *exception):
        self.close()

    def __reduce_ex__(self, protocol):
        raise TypeError("Snapshot this View before copying or sending it")


class Session(_Resource):
    __slots__ = ("_ctx", "_final")

    def __init__(self):
        collect()
        self._ctx = _ctx()
        self._final = weakref.finalize(self, _release, self._ctx, None)
        _check(_open(1, assets._contract["views"].encode("ascii"), c.byref(self._ctx)))

    def _current(self):
        collect()
        if not self._ctx.value:
            _check(5)
        return self._ctx

    def close(self):
        collect()
        if self._ctx.value:
            _check(_destroy(c.byref(self._ctx)))
            self._final.detach()

    def counts(self):
        ctx = self._current()
        return dict(zip(("owners", "slots", "passes", "snapshots"), (fn(ctx) for fn in _counts)))

    def _new(self, tag, fn, *args, ticket=False):
        ctx = self._current()
        token = _Token()
        # Allocate the Python owner first, so a failed publication cannot orphan a token.
        obj = object.__new__(Ticket if ticket else View)
        obj._session, obj._tag, obj._token = self, tag, token
        obj._final = weakref.finalize(obj, _release, ctx, token)
        _check(fn(ctx, *args, c.byref(token)))
        return obj

    def _start(self, tag, value):
        self._current()
        with _input(_sites[tag]["type"], value) as arg:
            return self._new(tag, _root[tag], *([tag] if tag >= 3 else []), arg)

    def checked(self, value): return self._start(1, value)
    def tree(self, value): return self._start(2, value)
    def entries(self, value): return self._start(3, value)
    def nested(self, value): return self._start(4, value)
    def entry_trees(self, value): return self._start(5, value)
    def hash_trees(self, value): return self._start(6, value)
    def nested_trees(self, value): return self._start(7, value)


class _Handle(_Resource):
    __slots__ = ("_session", "_tag", "_token", "_final")

    def __new__(cls):
        raise TypeError("Open a View from a session")

    def _current(self):
        ctx = self._session._current()
        if not self._token.runtime:
            _check(5)
        return ctx

    def close(self):
        collect()
        self._final()


class Ticket(_Handle):
    __slots__ = ()

    def take(self):
        self._current()
        return self._session._new(self._tag, _take, c.byref(self._token))


class View(_Handle):
    __slots__ = ()

    def _operand(self, other):
        if type(other) is not View or other._session is not self._session:
            _check(5)
        other._current()
        return other._token

    def _call(self, fn, *args, child=False):
        self._current()
        tag = 2 if child and _sites[self._tag]["shape"] == "entries" else self._tag
        return self._session._new(tag, fn, self._token, *args)

    def info(self):
        kind, size = _uint(), _uint()
        _check(_info(self._current(), self._token, c.byref(kind), c.byref(size)))
        return kind.value, size.value

    def snapshot(self):
        ctx = self._current()
        n = str(_sites[self._tag]["type"])
        out = getattr(graph, "_Raw" + n)()
        scope = graph._GraphScope()
        try:
            _check(_snapshot[self._tag](ctx, self._token, c.byref(out)))
            return getattr(graph, "_graph_output" + n)(out, scope)
        finally:
            graph._graph_clear(out)
            scope.close()

    def child(self, index):
        return self._call(_child, _index(index), child=True)

    def retain(self):
        return self._call(_retain)

    def pass_back(self):
        return self._session._new(self._tag, _pass, self._tag, self._token)

    def lookup(self, key):
        with _input(52, key) as k:
            return self._call(_lookup, k, child=True)

    def insert(self, key, value):
        with _input(52, key) as k:
            return self._call(_insert, k, self._operand(value))

    def remove(self, key):
        with _input(52, key) as k:
            return self._call(_remove, k)

    def replace_fields(self, value):
        with _input(36, value) as arg:
            return self._call(_fields, arg)

    def replace_element(self, index, value):
        return self._call(_element, _index(index), self._operand(value))

    def replace_variant(self, value):
        return self._call(_variant, self._operand(value))

    def transfer(self):
        self._current()
        return self._session._new(self._tag, _move, c.byref(self._token), ticket=True)

    def visit(self, callback):
        if not callable(callback):
            raise TypeError("Expected a callback")
        failure = None

        @_callback
        def invoke(_):
            nonlocal failure
            try:
                callback(self)
            except BaseException as exc:
                failure = exc

        _check(_visit(self._current(), self._token, invoke, None))
        if failure is not None:
            raise failure
