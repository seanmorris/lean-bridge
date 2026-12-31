"""Render measured access batches without combining different workloads."""
from pathlib import Path
import json
import math
import statistics

here = Path(__file__).resolve().parent
runs = []
workloads = {
    "page": [("one", 64, ["copy", "snapshot", "child"]), ("all", 8, ["copy", "snapshot", "child"])],
    "messages": [("one", 32, ["ping", "child"]), ("all", 2, ["serial", "loop", "reduce", "snapshot"])],
}


def elapsed(t):
    return type(t) in (int, float) and math.isfinite(t) and t >= 0


def summarize(record, route, caller):
    page = caller == "page"
    expected = dict(owners=0, live=0, allocations=0, passes=388 if page else 0, snapshots=7486 if page else 3806)
    if record["route"] != route or record["final"] != expected:
        raise ValueError("lifetime check")
    if len(record["rows"]) != 12:
        raise ValueError("incomplete measurements")
    lifecycle = ["open", "close"] + (["root", "release"] if page else ["ready"])
    if not all(elapsed(record[k]) for k in lifecycle):
        raise ValueError("invalid elapsed time")
    if page:
        if set(record["extra"]) != {"pass", "edit", "missing"}:
            raise ValueError("operation coverage")
        for timings in record["extra"].values():
            if len(timings) != 6 or not all(map(elapsed, timings)):
                raise ValueError("incomplete operation samples")
    elif record["requests"] != 2225:
        raise ValueError("invalid message count")
    values = {}
    for name, count, order in workloads[caller]:
        rows = [r for r in record["rows"] if r["name"] == name]
        if len(rows) != 6 or any(r["count"] != count for r in rows):
            raise ValueError("batch size")
        for i, row in enumerate(rows):
            pos = i % len(order)
            if list(row["ms"]) != order[pos:] + order[:pos] or not all(map(elapsed, row["ms"].values())):
                raise ValueError("invalid method order or elapsed time")
            if not page and row["requests"] != {op: count * (128 if op == "serial" else 1) for op in order}:
                raise ValueError("wrong round trips")
        series = {}
        for action in order:
            times = [r["ms"][action]/count for r in rows]
            series[action] = dict(median=statistics.median(times), samples=times)
        values[name] = dict(count=count, series=series)
    return dict(caller=caller, route=route, engine=record["engine"], values=values)


for route in ("ordinary", "reviewed"):
    for caller in workloads:
        records = json.loads((here/"evidence"/route/(caller+".json")).read_text())
        if [r["engine"] for r in records] != ["chromium", "firefox", "webkit"]:
            raise ValueError("missing browser")
        runs.extend(summarize(record, route, caller) for record in records)
print((here/"report.in.html").read_text().replace("@ROWS@", json.dumps(runs, separators=(",", ":"))), end="")
