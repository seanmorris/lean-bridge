"""Check the sampling grid and regenerate the derived comparisons."""
import json
import math
from itertools import product
from pathlib import Path
from statistics import median
import sys

BASE = Path(__file__).resolve().parent
routes = ["ordinary", "reviewed"]
orders = ["copies", "views"]
engines = ["chromium", "firefox", "webkit"]
clients = ["page", "react", "worker"]


def require(value, message):
    if not value:
        raise ValueError(message)


def valid(x):
    return type(x) in (int, float) and x >= 0 and math.isfinite(x)


def read(name):
    return json.loads((BASE / (name + ".json")).read_text())


def memory(name, hosts, width):
    rows = read("foot-" + name)
    keys = sorted((r["route"], r["host"], r["first"]) for r in rows)
    require(keys == sorted(product(routes, hosts, orders)), "incomplete memory grid")
    for r in rows:
        points = r["bytes"]
        require(len(points) == 3 and all(len(p) == width and p[0] > 0 and
                all(type(x) is int and x >= 0 for x in p) for p in points), r["host"])
        rss = " | ".join(f"{p[0]/2**20:.2f}" for p in points)
        yield f'| {r["route"]} | {r["host"]} | {r["first"]} | {rss} |'


def browser(route):
    rows = read(route)
    require([(r["engine"], r["role"]) for r in rows] == list(product(engines, clients)), route)
    for r in rows:
        a = r["ms"]["access"]
        require(r["route"] == a["route"] == route, "route")
        require(a["final"] == dict(live=0, owners=0, allocations=0, snapshots=7486, passes=388), "cleanup")
        require(len(a["bytes"]) == 3, "stages")
        for p in a["bytes"]:
            require(p["wasm"] == [32 * 2**20], "linear memory changed")
            available = r["engine"] == "chromium" and r["role"] != "worker"
            require((type(p["js"]) is int and p["js"] > 0) if available else p["js"] is None, "JS heap")
        require(all(valid(a[k]) for k in ("open", "root", "release", "close")), "lifecycle")
        require(set(a["extra"]) == {"pass", "edit", "missing"} and all(
            len(b) == 6 and all(map(valid, b)) for b in a["extra"].values()), "operations")
        values = []
        require(len(a["rows"]) == 12, "batch count")
        for name, n in [("one", 64), ("all", 8)]:
            batches = [b for b in a["rows"] if b["name"] == name]
            require(len(batches) == 6 and all(b["count"] == n and
                set(b["ms"]) == {"copy", "snapshot", "child"} and
                all(map(valid, b["ms"].values())) for b in batches), "batch")
            values.extend(median(b["ms"][k] * 1000 / n for b in batches) for k in ("copy", "snapshot", "child"))
        yield f'| {route} | {r["engine"]} | {r["role"]} | ' + " | ".join(f"{v:.2f}" for v in values) + " |"


def render():
    lines = ["# Memory and browser access measurements", "",
        "Linux process RSS in MiB. The three samples bracket setup, final release or disposal, and teardown. The [sampling guide](README.md) identifies the boundary for each host.", "",
        "| Route | Client | First requested | Start | Before disposal | After disposal |",
        "| --- | --- | --- | ---: | ---: | ---: |",
        *memory("native", ["c", "cpp", "rust", "wit"], 3),
        *memory("python", ["python311", "python312"], 2), "",
        "## Browser sessions", "",
        "The WebAssembly memory stayed at 32 MiB at all three sample points in all 18 runs. A single read returned 127. A scan returned 8,128. Times are medians in microseconds per read over six batches per operation.", "",
        "| Route | Engine | Client | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
        *browser("ordinary"), *browser("reviewed"), ""]
    return "\n".join(lines)


if __name__ == "__main__":
    report = render()
    target = BASE / "samples.md"
    if sys.argv[1:] == ["--record"]:
        target.write_text(report)
    require(report == target.read_text(), "stale samples.md")
    print("Verified 24 Linux memory runs and 18 browser measurements")
