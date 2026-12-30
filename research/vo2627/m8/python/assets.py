"""Verify the installed binding and runtime before loading either entry library."""
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
from . import _guard, LeanBridgeError

_home = Path(__file__).resolve().parent
_contract = json.loads((_home / "contract.json").read_text())
_names = set(_contract["libraries"])


def _mapped():
    paths = {}
    for row in Path("/proc/self/maps").read_text().splitlines():
        fields = row.split(maxsplit=5)
        if len(fields) == 6:
            path = Path(fields[5].removesuffix(" (deleted)"))
            if path.name in _names:
                paths.setdefault(path.name, set()).add(path)
    return paths


_paths = {}
for _name, _pin in _contract["libraries"].items():
    _dir = _home.parent / "lean_probe_runtime" if _name == "libleanshared.so" else _home
    _file = _dir / _name
    with _file.open("rb") as _f:
        if _file.is_symlink() or hashlib.file_digest(_f, "sha256").hexdigest() != _pin:
            raise ImportError(f"Changed Lean library: {_name}")
    _paths[_name] = _file
for _name, _actual in _mapped().items():
    if _actual != {_paths[_name]}:
        raise ImportError(f"Conflicting Lean library: {_name}")

order = os.environ.get("LEAN_PROBE_FIRST", "copies")
if order not in ("copies", "views"):
    raise ImportError("Expected copies or views as first library")
_order = ("copies", "views") if order == "copies" else ("views", "copies")
_handles = {}
for _name in ("libleanshared.so", "libvo_graph.so", *("libvo_" + s + ".so" for s in _order)):
    _handles[_name] = c.CDLL(str(_paths[_name]), mode=os.RTLD_NOW | os.RTLD_LOCAL | os.RTLD_NODELETE)
if _mapped() != {name: {path} for name, path in _paths.items()}:
    raise ImportError("The installed libraries did not resolve to a single runtime")
_LIBRARY = _handles["libvo_copies.so"]
_views = _handles["libvo_views.so"]


def bind(lib, name, result, *args):
    f = lib[name]
    f.argtypes, f.restype = list(args), result
    return f


_copy_id = bind(_LIBRARY, "copy_runtime_identity", c.c_void_p)
_view_id = bind(_views, "view_runtime_identity", c.c_void_p)
if not _copy_id() or _copy_id() != _view_id():
    raise ImportError("Incompatible native runtimes")
_open = bind(_LIBRARY, "probe_open", c.c_int, c.c_uint32, c.c_char_p)
live = bind(_LIBRARY, "probe_live", c.c_size_t)
fail_copy = bind(_LIBRARY, "probe_fail_after", None, c.c_size_t)
_retired = False


def _ensure_process():
    if not _guard.current() or _retired:
        raise LeanBridgeError(5, "Expired runtime, foreign thread, or forked process")


def begin():
    _ensure_process()
    return _open(1, _contract["base"].encode("ascii"))


def ready():
    return _guard.current() and not _retired


def retire():
    global _retired
    _retired = True
