"""Validate complete Node and PHP timing distributions. Do not gate on elapsed time."""
import argparse
import json
import math
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent
ROUTES = ["ordinary","reviewed"]
ORDERS = ["copies,views","views,copies"]


def duration(value):
    return type(value) in (int,float) and math.isfinite(value) and value >= 0


def summarize(row,host):
    node = host in ("js","ts")
    wasm = host == "php-wasm"
    count = 1731 if node else 3422
    if row["final"] != dict(owners=0,live=0,passes=48,snapshots=count,allocations=0):
        raise ValueError("resources left open or invalid operation counts")
    faults = (["allocation","async callback","closed root","retired session"] if node else
              ["allocation","busy"] if wasm else ["allocation","nesting","suspended callback","abandoned fiber"])
    if row["faults"] != faults:
        raise ValueError("missing fault checks")
    if not node and (row["libraries"] != (2 if wasm else 4) or row["php"] != ("8.4.1" if wasm else host)):
        raise ValueError("interpreter and load order")
    for name in ["firstCopy","open","root","release","close","importMs" if node else "init"] + (["engine"] if wasm else []):
        if not duration(row[name]):
            raise ValueError("lifecycle samples")
    if set(row["effects"]) != {"pass","edit","miss"} or any(
            len(seq)!=6 or not all(map(duration,seq)) for seq in row["effects"].values()):
        raise ValueError("operation samples")
    memory = row["memory"]
    if set(memory) != {"before","held","loaded","empty","after"}:
        raise ValueError("memory stages")
    for stage, point in memory.items():
        if wasm:
            if point != {"heapUsed":0,"arena":0} or min(row["hostAfter"],row["hostBefore"]) <= 0:
                raise ValueError("review Wasm memory reporting")
        elif point["rss"] <= 0 or point["heapUsed"] <= 0:
            raise ValueError("memory sample")
        if node and (len(point["native"]) != int(stage not in ("before","after")) or any(v<=0 for v in point["native"])):
            raise ValueError("private process lifecycle")
    if len(row["batches"]) != 12:
        raise ValueError("batch count")
    results = []
    for name, count in (("one",4 if node else 16),("all",2 if node else 4)):
        rows = [v for v in row["batches"] if v["name"] == name]
        if len(rows)!=6 or any(v["count"]!=count or len(v["ms"])!=3 or not all(map(duration,v["ms"])) for v in rows):
            raise ValueError("invalid observations")
        results.extend(median(v["ms"][i]/count for v in rows) for i in range(3))
    return results


def collect(node=None,php=None,wasm=None):
    for route in ROUTES:
        def read(p):
            return json.loads(p.read_text())
        doc=read(node/route/"times.json" if node else ROOT/f"node/evidence/{route}/times.json")
        if doc["route"] != route or [(r["host"],r["order"]) for r in doc["times"]] != [
                (h,o) for h in ["js","ts"] for o in ["copy-first","view-first"]]:
            raise ValueError("missing Node client")
        for r in doc["times"]:
            yield route, r["host"], r
        for exe,version in [("PHP","8.5.10"),("PHP_OTHER","8.2.36"),("wasm","php-wasm")]:
            folder = (wasm or ROOT/"php-wasm/evidence/timing") if exe=="wasm" else (php or ROOT/"php/evidence/timing")
            for order in (["startup","dl"] if exe=="wasm" else ORDERS):
                record=read(folder/route/((exe+"-" if exe!="wasm" else "")+order+".json"))
                if record["order"] != order:
                    raise ValueError("wrong PHP library order")
                yield route,version,record


def render(samples):
    lines = [
        "# Reading a 128-leaf tree in Node.js and PHP", "",
        "Each time is the median in milliseconds per read over six batches. A single read must return 127 and a full scan must total 8,128. The copy starts from host data. The snapshot and child operations start with the same live root. Every borrowed child closes inside the timed loop.", "",
        "The JavaScript and strict TypeScript suites run independently. Both use the same compiled measurement code in separate processes. The two imports select which package the caller requests first. Each Node copy invokes a native process. A live session keeps one private process until shutdown.", "",
        "PHP runs both native library orders. The separate Wasm runs load both extensions at startup or on demand. The 32-bit interpreter stores large numbers as decimal strings in this client.", "",
        "| Route | Caller | Order | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |"
    ]
    memory = []
    for route,host,r in samples:
        values=summarize(r,host)
        name={"js":"Node.js","ts":"TypeScript","php-wasm":"PHP-Wasm"}.get(host,"PHP "+host)
        prefix = f'| {route} | {name} | {r["order"]} | '
        lines.append(prefix+" | ".join(f"{v:.4f}" for v in values)+" |")
        points=r["memory"]
        if host=="php-wasm":
            before,after=r["hostBefore"],r["hostAfter"]
            extra="Unavailable | Unavailable"
        else:
            before,after=[points[k]["rss"] for k in ["before","after"]]
            extra=" | ".join(f'{points[k]["heapUsed"]/1024:.1f}' for k in ["before","after"])
        memory.append(prefix+f'{before/1048576:.2f} | {after/1048576:.2f} | {extra} |')
    lines += ["", "## Memory around a session", "",
        "RSS is resident memory for the host process in MiB. The last two columns give heap usage in KiB after garbage collection. The raw Node samples also record RSS for the private process while the root is held and after release. That process exited before the final measurement. Native PHP keeps the libraries loaded. The PHP-Wasm interpreter returned zero for both heap counters, so its rows give only the enclosing Node process RSS before startup and after the request with the engine loaded.", "",
        "These differences include warmup and memory retained by the runtime. They cannot establish a leak or set a performance threshold. The runs shared a Linux host. Each final count of owners, slots and outstanding copies was zero.", "",
        "| Route | Caller | Order | RSS before | RSS after | Heap before | Heap after |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: |", *memory, "",
        "Raw data and commands are in the [Node](node/README.md), [PHP FFI](php/README.md) and [PHP-Wasm](php-wasm/README.md) guides. Each row includes six batches of eight pass-backs, edits and misses. Each Node batch measures four single reads or two scans per method. PHP measures sixteen single reads or four scans. Setup, the first copy, release, shutdown and the memory samples are outside the read batches.", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in ("node","php","wasm"):
        parser.add_argument("--"+name,type=Path)
    parser.add_argument("--record",action="store_true")
    a = parser.parse_args()
    fresh = any([a.node,a.php,a.wasm])
    content = render(collect(a.node,a.php,a.wasm))
    if not fresh:
        if a.record:
            (ROOT/"access.md").write_text(content)
        if (ROOT/"access.md").read_text()!=content:
            raise ValueError("regenerate the report")
    print("Validated all 20 Node and PHP timing records, including lifecycle and cleanup")
