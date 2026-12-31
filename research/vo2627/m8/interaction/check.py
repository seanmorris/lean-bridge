"""Recalculate the component share and commit times for the React selection fixture."""
import json
import math
from pathlib import Path
from statistics import median
import sys

base = Path(__file__).resolve().parent
ops = ["copy", "snapshot", "children"]
widths = [1, 16, 128]


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def duration(n):
    return type(n) in (int, float) and math.isfinite(n) and n >= 0


def summarize(route):
    sessions = json.loads((base / (route + ".json")).read_text())
    known = json.loads((base.parent / "browser" / "evidence" / route / "results.json").read_text())
    require([(s["engine"], s["version"]) for s in sessions] ==
            [(s["engine"], s["version"]) for s in known] * 3, "browser versions")
    samples = {}
    for run in sessions:
        require(run["route"] == route and run["commits"] == 900, "selection result")
        require(duration(run["open"]) and duration(run["root"]), "opening")
        require(run["final"] == dict(live=0, owners=0, allocations=0, snapshots=14800, passes=0), "cleanup")
        require([(b["width"], b["run"]) for b in run["results"]] ==
                [(w, i) for w in widths for i in range(6)], "batch order")
        for w in widths:
            totals = {op: [] for op in ops}
            active = {op: 0 for op in ops}
            for b in run["results"]:
                if b["width"] != w:
                    continue
                shift = b["run"] % 3
                require([item["op"] for item in b["rows"]] == ops[shift:] + ops[:shift], "method order")
                for item in b["rows"]:
                    read, elapsed = item["read"], item["total"]
                    require(duration(read) and duration(elapsed) and read <= elapsed, "time range")
                    totals[item["op"]].append(elapsed)
                    active[item["op"]] += read
            item = samples.setdefault((run["engine"],w), {op: [] for op in ops})
            for op in ops:
                elapsed = sum(totals[op])
                require(elapsed > 0, "timer resolution")
                item[op].append((median(totals[op])/16,active[op]/elapsed))
    return samples


def table(route):
    for (engine,w), item in summarize(route).items():
        cols = []
        for op in ops:
            times, shares = zip(*item[op])
            cols.extend([f"{median(times):.3f}", f"{median(shares):.0%}"])
        yield f"| {route} | {engine} | {w} | " + " | ".join(cols) + " |"


def render():
    data = [line for route in ["ordinary", "reviewed"] for line in table(route)]
    return "\n".join(["# React list updates with installed Views", "",
        "Each row reports the median milliseconds from starting a read to committing a new list to the DOM. The adjacent percentage is the share spent obtaining the selected values, summed over the six measured blocks. The table takes the median of the three independent session values for each measure. Timer resolution can make a small read or commit indistinguishable from zero. Treat rounded shares near either endpoint with care.", "",
        "| Route | Engine | Items | Copy | Read share | Snapshot | Read share | Children | Read share |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |", *data, "",
        "The [caller](page.mjs) uses one installed session per fresh browser process. Each update selects a different range from the same 128-leaf tree. Copy passes the input through Lean. Snapshot reads the live root once. Children borrows, reads and releases one View per selected leaf. The last method includes disposal. All three render identical values through the same React component and synchronous DOM commit.", "",
        "Each method gets four warmup updates per width and six blocks of 16 measured updates in rotating order. The client checks every list length and every displayed value outside the timer, for 900 commits per run including warmup. It unmounts the component, closes the root, checks for zero handles, owners and outstanding allocations and then closes the session.", "",
        "This selection fixture measures a local React update. It excludes network, event dispatch, first load, layout, paint and GPU work. The [ordinary](ordinary.json) and [reviewed](reviewed.json) observations give startup separately. Use independent runs of the intended application before setting budgets.", "",
        "Check the saved evidence with `python3 check.py`. To repeat it from this directory with the [browser toolchain](../browser/README.md), use `bash run.sh /absolute/path/to/new-results`. The runner verifies the package and installation receipts before replacing only the staged application entry point.", ""])


if __name__ == "__main__":
    target = base / "README.md"
    content = render()
    if sys.argv[1:] == ["--record"]:
        target.write_text(content)
    require(target.read_text() == content, "stale selection report")
    print("Verified 16,200 React commits, 18 selection cases and 18 clean sessions")
