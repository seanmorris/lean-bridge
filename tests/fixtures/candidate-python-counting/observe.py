import hashlib
import importlib
import json
from pathlib import Path
import runpy
import sys

caller, root, report, expected_json, python_library = sys.argv[1:]
# client.py must register its shutdown observer before importing the package.
runpy.run_path(caller, run_name="__main__")
api = importlib.import_module("lean_counting")
runtime = importlib.import_module("lean_bridge_host_runtime")
root = Path(root).resolve()
expected = json.loads(expected_json)
paths = {str(root / name): name for name in expected}
native_names = {Path(name).name for name in expected}
loaded = set()
python_loaded = False
for line in Path("/proc/self/maps").read_text().splitlines():
    parts = line.split(maxsplit=5)
    if len(parts) != 6:
        continue
    path = parts[5]
    if Path(path).name in native_names:
        assert path in paths, "unshipped native provider: " + path
        loaded.add(paths[path])
    if path == python_library:
        python_loaded = True
assert loaded == set(expected) and python_loaded
observed = {}
for name in sorted(loaded):
    path = root / name
    assert path.is_file() and path.resolve() == path
    with path.open("rb") as stream:
        observed[name] = hashlib.file_digest(stream, "sha256").hexdigest()
    assert observed[name] == expected[name]
with Path(python_library).open("rb") as stream:
    python_digest = hashlib.file_digest(stream, "sha256").hexdigest()
assert Path(api.__file__).resolve() == root / "lean_counting/__init__.py"
assert Path(runtime.__file__).resolve() == root / "lean_bridge_host_runtime/__init__.py"
assert "asyncio" not in sys.modules
Path(report).write_text(json.dumps({"libraries": observed, "pythonLibrary": python_digest, "api": "lean_counting/__init__.py", "runtime": "lean_bridge_host_runtime/__init__.py", "counts": api.counts()}, sort_keys=True))
