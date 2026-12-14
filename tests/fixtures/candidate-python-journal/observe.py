import hashlib
import json
from pathlib import Path
import runpy
import sys

caller, root, report, expected_json, python_library = sys.argv[1:]
runpy.run_path(caller, run_name="__main__")
import lean_journal
import lean_bridge_host_runtime

root = Path(root).resolve()
expected = json.loads(expected_json)
paths = {str(root / name): name for name in expected}
loaded = set()
python_loaded = False
for line in Path("/proc/self/maps").read_text().splitlines():
    parts = line.split(maxsplit=5)
    if len(parts) == 6 and parts[5] in paths:
        loaded.add(paths[parts[5]])
    if len(parts) == 6 and parts[5] == python_library:
        python_loaded = True
assert loaded == set(expected), (loaded, expected)
assert python_loaded
with Path(python_library).open("rb") as stream:
    python_digest = hashlib.file_digest(stream, "sha256").hexdigest()
observed = {}
for name in sorted(loaded):
    path = root / name
    assert path.is_file() and path.resolve() == path
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    assert digest == expected[name]
    observed[name] = digest
assert Path(lean_journal.__file__).resolve() == root / "lean_journal/__init__.py"
assert Path(lean_bridge_host_runtime.__file__).resolve() == root / "lean_bridge_host_runtime/__init__.py"
assert "asyncio" not in sys.modules
Path(report).write_text(json.dumps({"libraries": observed, "pythonLibrary": python_digest, "api": "lean_journal/__init__.py", "runtime": "lean_bridge_host_runtime/__init__.py"}, sort_keys=True))
