"""Check recorded browser runs and compute medians of session medians."""
import hashlib
import json
import math
import os
from pathlib import Path
from statistics import median
import sys

here = Path(__file__).resolve().parent
bridge = Path(os.environ.get("YAML_BRIDGE_INPUTS", here.parents[3]))
evidence = here / "evidence"
packages = Path(sys.argv[1]) if len(sys.argv) > 1 else here / "packages"
read = lambda path: json.loads((evidence / path).read_text())
sha = lambda name: hashlib.sha256(name.read_bytes()).hexdigest()
routes = {"pinned": ("typed", "views"), "ordinary": ("web", "ordinary"), "reviewed": ("web", "reviewed")}
engines = ["chromium", "firefox", "webkit"]
digest = {}
for kind in ("typed", "views", "web", "ordinary", "reviewed"):
    receipt = read(f"receipts/{kind}.json")
    items = {}
    for pkg in receipt["packages"]:
        [a] = pkg["artifacts"]
        archive = packages / kind / Path(a["path"]).name
        if packages.is_dir():
            assert archive.stat().st_size == a["bytes"] and sha(archive) == a["sha256"]
        items[pkg["name"]] = a["sha256"]
    assert len(items) == 2
    digest[kind] = items
revision = "94150639e46ae891ca609d8e195138548af0dc36"
for name in ("native","src-views","src-reviewed","src-web"):
    s = read(f"staging/{name}.json")
    assert s["revision"] == revision and len(s["inputs"]) == (54 if name == "native" else 21)
    if name == "native":
        assert all(s["outputs"][path] == value for path,value in s["inputs"].items())
    else:
        assert all(read("staging/native.json")["inputs"][p] == v for p,v in s["inputs"].items())
for file in ("lean-bridge.exports.json","reviewed.binding-ir.json"):
    assert sha(evidence / "staging" / file) == sha(here.parent.parent / "m6/browser/yaml" / file)
print("# Reading one of 64 settings in the browser\n")
print("Each cell gives the median of three fresh browser session medians, in microseconds per selection. "
      "Warm reads reuse the parsed copy or root. Fresh reads include parsing and View disposal. "
      "All methods update a DOM text node. Layout and paint are outside this interval.\n")
print("| Build | Engine | Warm copy | Warm child | Warm full snapshot | Fresh copy | Fresh child |")
print("| --- | --- | ---: | ---: | ---: | ---: | ---: |")
versions = {}
def valid(x):
    return type(x) in (int,float) and math.isfinite(x) and x >= 0
for route, (typed, views) in routes.items():
    rec = read(route + ".json")
    assert rec["packages"] == [digest[typed]["@lean-bridge/yaml"],digest[views]["@lean-bridge/yaml-views"],
                               digest[typed]["@lean-bridge/runtime"]]
    assert digest[typed]["@lean-bridge/runtime"] == digest[views]["@lean-bridge/runtime"]
    for path, expected in rec["callers"].items():
        assert sha((here if path == "client.mjs" else bridge) / path) == expected, path
    tap = (evidence / f"{route}-limits.tap").read_text()
    assert "# pass 2\n" in tap and "# fail 0\n" in tap
    samples = {e: [] for e in engines}
    for rep in range(1,4):
        sessions = read(f"{route}-browsers-{rep}.json")
        assert [s["engine"] for s in sessions] == engines
        for session in sessions:
            engine = session["engine"]
            assert versions.setdefault(engine,session["version"]) == session["version"]
            r = session["selection"]
            assert session["matched"] == 185 and r["value"] == "\n"
            assert all(r[k] is True for k in ("stale","cancel","retired","interrupted"))
            assert valid(r["copied"]) and valid(r["opened"])
            assert len(r["rows"]) == 9 and len(r["builds"]) == 6
            methods = ["copy","view","snapshot"]
            for i, batch in enumerate(r["rows"]):
                assert [a["name"] for a in batch] == (methods*2)[i%3:i%3+3]
                for a in batch:
                    assert all(valid(a[k]) for k in ("read","total","elapsed"))
                    assert a["read"] <= a["total"] <= a["elapsed"]+0.0001
            for b in r["builds"]:
                assert set(b) == {"copy","view"} and all(valid(t) for t in b.values())
            warm = [median(a["elapsed"] for batch in r["rows"] for a in batch if a["name"] == m)*1000/128 for m in methods]
            fresh = [median(b[m] for b in r["builds"])*1000/4 for m in methods[:2]]
            samples[engine].append(warm+fresh)
    for e,rows in samples.items():
        print(f"| {route} | {e} | " + " | ".join(f"{median(col):,.2f}" for col in zip(*rows)) + " |")
print("\n" + ", ".join(f"{k} {v}" for k,v in versions.items()) + ".\n")
print("The 27 sessions checked 93,312 warm selections and 1,296 fresh parses after the correctness suite. "
      "Browser clock resolution can round short batches to zero. The warm copy is an ordinary JavaScript lookup. "
      "A full snapshot converts the entire mapping on every selection. Fresh parses use an already loaded module. "
      "These distributions are observations on a shared host. They do not set a budget.")
