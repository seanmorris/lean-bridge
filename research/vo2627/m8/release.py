"""Bind the release review to the checked matrix and the measured route records."""
import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys

base = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
subprocess.run([sys.executable, "matrix.py"], cwd=base, check=True)
read = lambda p: json.loads((base / p).read_text())
digest = lambda p: hashlib.sha256((base / p).read_bytes()).hexdigest()
profiles = ("c cpp rust python ruby perl dotnet java kotlin php-native node-javascript node-typescript "
            "browser-javascript browser-react browser-worker wit-wasi php-wasm").split()
routes = ("ordinary", "reviewed")
clients = [line[2:-2].split(" | ") for line in (base / "review.md").read_text().splitlines() if line.startswith("| [")]
assert len(clients) == len(profiles)
boundaries = dict(zip(profiles, clients))
records = list(csv.DictReader((base / "matrix.csv").read_text().splitlines()))
assert len(records) == 102
rows = []
for profile in profiles:
    _, recovery, memory = boundaries[profile]
    for route in routes:
        cells = [r for r in records if (r["profile"],r["route"]) == (profile,route)]
        assert [r["capability"] for r in cells] == ["Copies","Dictionaries","Live Views"]
        for key in ("label","release","results","results_sha256","release_sha256","packages_sha256","replay"):
            assert len({r[key] for r in cells}) == 1, (profile,key)
        cell = cells[0]
        for name in ("results","release"):
            assert digest(cell[name]) == cell[name+"_sha256"]
        app = "No application budget recorded"
        if profile in ("c","cpp","rust","wit-wasi"):
            host = "wit" if profile=="wit-wasi" else profile
            fam = "wit" if host=="wit" else "native"
            paths = [f"{fam}/evidence/{route}/times.json","footprint/foot-native.json"]
            assert len([d for d in read(paths[1]) if (d["host"],d["route"])==(host,route)])==2
            if fam=="native":
                assert read(paths[0])["rows"][profile]
        elif profile=="python":
            paths = [f"python/evidence/{route}/times.json","footprint/foot-python.json"]
            assert set(read(paths[0])) == {"311","312"}
        elif profile in ("ruby","perl"):
            paths = [f"script-costs/evidence/{route}/{profile}-{kind}.json" for kind in ("times","lifecycle")]
            assert len(read(paths[0])) == {"ruby":18,"perl":36}[profile]
            assert read(paths[1])["runs"]
        elif profile in ("dotnet","java","kotlin"):
            paths = [f"managed-costs/{route}.json"]
            assert len([s for s in read(paths[0])["runs"] if s["host"]==profile])==2
        elif profile.startswith("node-"):
            host = "ts" if profile.endswith("typescript") else "js"
            paths = [f"node/evidence/{route}/times.json"]
            assert len([s for s in read(paths[0])["times"] if s["host"]==host])==2
        elif profile.startswith("browser-"):
            role = profile.split("-")[1].replace("javascript","page")
            paths = [f"browser/evidence/{route}/results-times.json",f"footprint/{route}.json"]
            assert len([s for s in read(paths[0]) if s["role"]==role])==3
            if role=="react":
                paths.append(f"interaction/{route}.json")
                app = "Measured through React commit. No application budget recorded"
            if role=="worker":
                paths.append(f"browser/evidence/{route}/messages.json")
        else:
            folder, count = ("php",4) if profile=="php-native" else ("php-wasm",2)
            paths = sorted(str(p.relative_to(base)) for p in (base / folder / "evidence/timing" / route).glob("*.json"))
            assert len(paths) == count
            if folder=="php":
                paths += ["php-recovery/SHA256SUMS",f"php-recovery/validate/{route}.json"]
            else:
                for folder in ("evidence", "replay"):
                    paths += [f"php-wasm-browser/{folder}/{route}.json", f"php-wasm-browser/{folder}/{route}-host.json"]
                paths.append("php-wasm-browser/SHA256SUMS")
        for path in paths:
            if path.endswith(".json"):
                assert read(path)
        rows.append(dict(profile=profile,client=cell["label"],route=route,installed="3 of 3",decision="Hold",
                         observed_recovery=recovery,memory_or_boundary=memory,application=app,
                         results=cell["results"],results_sha256=cell["results_sha256"],release=cell["release"],
                         release_sha256=cell["release_sha256"],packages_sha256=cell["packages_sha256"],
                         measurement_files=" | ".join(paths),measurement_sha256=" | ".join(map(digest,paths)),replay=cell["replay"]))
assert len(rows)==34
out=io.StringIO()
writer=csv.DictWriter(out,fieldnames=rows[0].keys(),lineterminator="\n")
writer.writeheader()
writer.writerows(rows)
file = base / "release.csv"
if sys.argv[1:] == ["--write"]:
    file.write_text(out.getvalue())
else:
    assert not sys.argv[1:] and file.read_bytes()==out.getvalue().encode(), "Review or evidence changed"
print("34 route decisions tied to 102 installed results. No production promotions.")
