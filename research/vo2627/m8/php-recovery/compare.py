import hashlib
from itertools import product
import json
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(sys.argv[1]).resolve()
here = Path(__file__).resolve().parent
read = lambda file: json.loads(file.read_text())
with tempfile.TemporaryDirectory() as work:
    subprocess.run([sys.executable,"stage.py",work],check=True)
    candidate = hashlib.sha256((Path(work) / "ffi/Vo.php").read_bytes()).hexdigest()
for route in ("ordinary","reviewed"):
    for suffix in (".json","-php.json"):
        before = read(here.parent / "php/evidence/ffi" / (route+suffix))
        if suffix == ".json":
            assert before["client"] != candidate
            before["client"] = candidate
        assert read(root / "validate" / (route+suffix)) == before
def heap(file):
    row = read(file)
    return row["samples"][-1]["heap"] - row["samples"][1]["heap"]
pairs = []
for v in ("8.2.36","8.5.10"):
    control = root / "observer" / (v+".json")
    assert read(control)["parents"] == 1 and read(control)["version"] == v
    overhead = heap(control)
    for route,order in product(("ordinary","reviewed"),("copies,views","views,copies")):
        key = f"{route}-{v}-{order}-"
        for variant in ("original","named"):
            entries = dict(read(root / "isolate" / (key+variant+".json")))
            assert all(entries[k]==0 for k in ("no-op","empty session","fixed index","named index","encode 0"))
            assert entries["array element metadata"] > 0 and entries["write through index"] > 0
            for k in ("encode 1","encode 16","encode 128","write sequence","shared session"):
                assert (entries[k] > 0 if variant == "original" else entries[k] == 0)
        for n in (1,2,3):
            name = key+str(n)+".json"
            a,b = [heap(root / f / name)-overhead for f in ("evidence","named")]
            assert a > b and b==0, (key,a,b)
            pairs.append((a,b))
assert len(pairs)==24
print("Adjusted growth in bytes across 24 pairs",sorted(set(pairs)))
print("Both staged callers matched the original PHP records with the new client hash",candidate)
