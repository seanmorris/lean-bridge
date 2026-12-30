"""Check both Node clients against the installed archive set and the independent M4–M6 callers."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STAGES = {"copies":"m4", "dictionaries":"m5", "views":"m6/live"}
CASES = [(host, order) for host in ("js", "ts") for order in ("copy-first", "view-first")]


def read(p):
    return json.loads(p.read_text())


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def validate(route, results):
    install = results["install"]
    live = read(ROOT/f"../../m6/live/evidence/{route}/release.json")
    base = read(ROOT/f"../../m5/evidence/{route}/release.json")
    archives = {"copy":base["archives"]["node"]["sha256"]}
    for name, key in [("views","node"), ("runtime","runtime"), ("c","c")]:
        archives[name] = live["archives"][key]["sha256"]
    if (install["route"] != route or install["archive"] != archives or install["views"] != live["id"]
            or install["copy"] != archives["copy"] or install["expectedErrors"] != [22,5,8,0]
            or install["checks"] != ["node_modules/@vo/"+p for p in
                ("probe/index.mjs","live-probe/session","live-runtime/runtime.mjs","live-probe/index.d.mts")]):
        raise ValueError("route, compiler checks or package digests")
    if (install["node"] != "v22.24.0" or install["npm"] != "10.9.9"
            or install["tsc"] != read(ROOT/f"../browser/evidence/{route}/installed.json")["typescript"]):
        raise ValueError("toolchain")
    files = {name:sha(ROOT/name) for name in ["client.mjs","measure.mts"]}
    controls = {}
    for name, stage in STAGES.items():
        for ext in ("mjs","mts"):
            files[f"{name}.{ext}"] = sha(ROOT/f"../../{stage}/consumer.{ext}")
        expected = read(ROOT/f"../../{stage}/evidence/{route}/results.json")
        controls[name] = {r["host"]:r for r in expected["results"]}
    if install["sources"] != files:
        raise ValueError("consumer inputs")
    rows = results["observed"]
    if [(r["host"],r["order"]) for r in rows] != CASES:
        raise ValueError("caller or import order")
    for row in rows:
        if row["suites"] != {name:controls[name][row["host"]] for name in STAGES}:
            raise ValueError("independent caller results")
        if row["faults"] != ["allocation","async callback","closed root","retired session"]:
            raise ValueError("recovery")
        if row["final"] != dict(owners=0,live=0,snapshots=1731,passes=48,allocations=0):
            raise ValueError("final counts")
    return install


if __name__ == "__main__":
    for route in ("ordinary","reviewed"):
        validate(route,read(ROOT/f"evidence/{route}/results.json"))
    print("Verified both Node.js and strict TypeScript callers, two routes and two import orders")
