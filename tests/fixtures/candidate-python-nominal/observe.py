"""Observe an unchanged public caller and the actual installed embedded native providers."""
import contextlib
import hashlib
import importlib
import io
import json
from pathlib import Path
import runpy
import sys

caller, root, report, expected_json, python_library, route = sys.argv[1:]
sys.argv = [caller] + (['--reviewed'] if route == 'reviewed' else [])
captured = io.StringIO()
with contextlib.redirect_stdout(captured):
    namespace = runpy.run_path(caller, run_name='__main__')
stdout = captured.getvalue()
sys.stdout.write(stdout)
checks = json.loads(stdout)
if Path(caller).name == 'boundary.py':
    assert checks == namespace['CHECKS']
api = importlib.import_module('lean_nominalprimitivesubtypes')
root = Path(root).resolve()
expected = json.loads(expected_json)
paths = {str(root / name): name for name in expected}
native_names = {Path(name).name for name in expected}
loaded = set()
python_maps = []
for line in Path('/proc/self/maps').read_text().splitlines():
    parts = line.split(maxsplit=5)
    if len(parts) != 6:
        continue
    path = parts[5]
    if Path(path).name in native_names:
        assert path in paths, 'unshipped native provider: ' + path
        loaded.add(paths[path])
    if 'libpython' in Path(path).name:
        python_maps.append(path)
# These pinned stock executables embed CPython. Unlike the host-object C API,
# a copied-value ctypes package must not introduce a separate libpython.
assert loaded == set(expected), dict(loaded=sorted(loaded), expected=sorted(expected))
assert python_maps == [], python_maps
observed = {}
for name in sorted(loaded):
    path = root / name
    assert path.is_file() and path.resolve() == path
    with path.open('rb') as stream:
        observed[name] = hashlib.file_digest(stream, 'sha256').hexdigest()
    assert observed[name] == expected[name]
with Path('/proc/self/exe').open('rb') as stream:
    python_digest = hashlib.file_digest(stream, 'sha256').hexdigest()
assert Path(api.__file__).resolve() == root / 'lean_nominalprimitivesubtypes/__init__.py'
assert 'lean_bridge_host_runtime' not in sys.modules
assert 'asyncio' not in sys.modules
Path(report).write_text(json.dumps(dict(libraries=observed, python=python_digest,
                                      pythonLinkage='static-executable', pythonLibrary=None,
                                      api='lean_nominalprimitivesubtypes/__init__.py',
                                      runtime='embedded', checks=checks), sort_keys=True))
