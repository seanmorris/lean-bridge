"""Verify the PHP-Wasm measurements: workloads, answers, counters and tables.

    python3 verify.py                 check evidence/ and times.md
    python3 verify.py DIRECTORY       check the records a replay wrote
    python3 verify.py --table DIR     print the tables for those records

A replay that ran with other counts names them in PROCESSES and LIFECYCLES,
as it did for run.py.

Times and the memory of the Node process differ from run to run. So a replay
is checked for the same workloads, the same answers, the same counters, the
same refusals, and the same relations between its memory readings, not for
the same numbers.
"""
import hashlib
import json
import os
from pathlib import Path
import re
from statistics import median
import sys

HERE = Path(__file__).resolve().parent
ROUTES = ("ordinary", "reviewed")
MODES = ("startup", "dl")
LOADING = {"startup": "php.ini", "dl": "dl()"}
CASES = ["one_copy", "one_fresh", "one_existing", "scan_copy", "scan_snapshot", "scan_children"]
COSTS = ["engine", "load", "open", "firstCopy", "root", "close"]
MIB = 1024 * 1024
# The Wasm memory this PHP starts with.
LINEAR = 128 * MIB
LEAVES = 65535
FAILURES = [
    ("a value the package refuses", {"status": 4}),
    ("a tree one step too deep", {"status": 2}),
    # One allocation for the array and one for each of the 128 leaves.
    ("allocations that fail during a copy", {"status": 3, "failures": 129}),
    ("an allocation that fails for a new root", {"status": 3}),
    ("a borrow used after its owner closed", {"status": 5}),
    ("an error raised inside a visit block", {"raised": "raised inside"}),
]
# The client adds no limit to the package's 65,535 leaves.
WIDEST = {"leaves": LEAVES, "refusedAt": LEAVES + 1, "refusal": "status 2"}
NODE = ["rss", "heapUsed", "external", "arrayBuffers"]
WASM = ["wasm", "wasmBreak", "wasmInUse", "wasmFree"]
PACKAGE = ["owners", "slots", "live", "blocks"]
PHP = ["phpUsage", "phpReal", "phpPeak"]
COLLECTOR = ["gcBuffer", "gcThreshold", "gcRuns", "gcCollected"]
# Stages that end without a PHP script, so PHP reported nothing.
SILENT = ("node", "started", "refreshed", "dropped")
CONTROL = ["node", "started", "php", "wide1", "wideClosed1", "wide2", "wideClosed2", "strings", "stringsDropped", "refreshed", "dropped"]
# The first lifecycle process of each way of loading runs four batches of 500
# rounds and opens the widest tree four times. The others: one batch, twice.
LONG, SHORT = (4, 4), (1, 2)


def require(test, reason):
    if not test:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load(path):
    return json.loads(Path(path).read_text())


def positive(value):
    return type(value) is int and value > 0


def stages_of(batches, passes):
    names = ["node", "started", "open", "first", "warm"] + [f"rounds{n}" for n in range(1, batches + 1)]
    names += ["idle", "cases1", "failures", "cases2"]
    for n in range(1, passes + 1):
        names += [f"wide{n}", f"wideClosed{n}"]
    return names + ["widest", "close", "refreshed", "again", "dropped"]


def held(stage):
    """What the package holds at a stage: owners, slots, live copies, blocks."""
    if stage == "open":
        return (0, 0, 0, 1)
    if stage in ("close", "again"):
        return (None, None, 0, 0)
    if re.fullmatch(r"wide\d", stage):
        return (2, 2, 0, 3)
    return (1, 1, 0, 2)


def check_stage(stage, package):
    """One memory reading: the Node process, the Wasm instance, and PHP."""
    name = stage["stage"]
    fields = ["stage"] + NODE + WASM
    if name not in SILENT:
        fields += (PACKAGE if package else []) + PHP + COLLECTOR
    require(sorted(stage) == sorted(fields), f"fields at {name}")
    require(all(positive(stage[key]) for key in NODE), f"Node memory at {name}")
    if name in ("node", "dropped"):
        require(all(stage[key] is None for key in WASM), f"no instance at {name}")
    else:
        require(all(positive(stage[key]) for key in WASM), f"Wasm memory at {name}")
        require(stage["wasmBreak"] <= stage["wasm"], f"heap end at {name}")
    if name in SILENT:
        return
    # This PHP runs with its own memory manager off, and so counts nothing.
    require(all(stage[key] == 0 for key in PHP), f"PHP memory counters at {name}")
    require(positive(stage["gcBuffer"]) and positive(stage["gcThreshold"]), f"collector at {name}")
    require(all(type(stage[key]) is int and stage[key] >= 0 for key in ("gcRuns", "gcCollected")), f"collector runs at {name}")
    if package:
        require(tuple(stage[key] for key in PACKAGE) == held(name), f"held at {name}")


def check_heap(stages):
    """The heap inside the Wasm memory: it never moves back, and it adds up."""
    inside = [stage for stage in stages if stage["wasm"] is not None]
    for earlier, later in zip(inside, inside[1:]):
        require(earlier["wasmBreak"] <= later["wasmBreak"] and earlier["wasm"] <= later["wasm"], f"Wasm memory shrank at {later['stage']}")
    start = {stage["wasmBreak"] - stage["wasmInUse"] - stage["wasmFree"] for stage in inside}
    require(len(start) == 1, "heap in use and free do not add up to the heap")


def left(stages, quiet, closed):
    """Heap in use at `closed` over `quiet`, and how much of it is the
    root buffer of PHP's cycle collector, which has four bytes for each root."""
    more = stages[closed]["wasmInUse"] - stages[quiet]["wasmInUse"]
    return more, 4 * (stages[closed]["gcBuffer"] - stages[quiet]["gcBuffer"])


def check_host(route, facts):
    release = load(HERE / "../php-wasm/evidence" / route / "release.json")
    node = load(HERE / "../php-wasm/evidence" / f"{route}-host.json")
    require(sorted(facts) == ["client", "node", "package", "phpBinary", "phpWasm"], "host facts")
    require(facts["package"] == release["archives"], "the package is the recorded wasm32 one")
    require(facts["client"] == digest(HERE / "../php-wasm/client/Vo.php"), "the PHP client")
    require(facts["phpWasm"] == node["phpWasm"] and facts["phpBinary"] == node["phpBinary"], "the PHP-Wasm host")
    require(re.fullmatch(r"v\d+\.\d+\.\d+", facts["node"]) is not None, "Node version")


def check_times(route, record, processes):
    """Return, for each way of loading, one sample list per process."""
    require(sorted(record) == ["host", "runs"], "timing record")
    check_host(route, record["host"])
    rows = record["runs"]
    require(len(rows) == len(MODES) * processes, "timing processes")
    samples = {}
    for number, mode in enumerate(MODES):
        samples[mode] = []
        for index, row in enumerate(rows[number * processes:(number + 1) * processes]):
            require(sorted(row) == sorted(["route", "mode", "node", "arrived", "php", "rounds", "final"] + COSTS), "timing fields")
            require((row["route"], row["mode"], row["node"], row["php"]) == (route, mode, record["host"]["node"], "8.4.1"), "timing route")
            require(row["arrived"] == {"copies": mode, "views": mode}, "how the extensions arrived")
            require(row["final"] == dict(owners=0, slots=0, passes=0, snapshots=1572), "timing cleanup")
            require(len(row["rounds"]) == 9, "scored rounds")
            data = {name: [] for name in CASES}
            for k, tests in enumerate(row["rounds"], start=3):
                require(len(tests) == 6, "cases in a round")
                for i, (name, elapsed, total) in enumerate(tests):
                    j = (i + k + index) % 6
                    require(name == CASES[j] and total == (64 if j < 3 else 8256), "workload")
                    require(positive(elapsed), "case time")
                    data[name].append(elapsed)
            require(all(positive(row[name]) for name in COSTS), "session timing")
            samples[mode].append([row[name] for name in COSTS] + [median(data[name]) for name in CASES])
    return samples


def check_life(route, mode, node, row, shape):
    batches, passes = shape
    names = stages_of(batches, passes)
    require(sorted(row) == sorted(["route", "mode", "node", "engine", "open", "before", "failures", "after", "wide", "widest",
                                   "close", "again", "stages"]), "lifecycle fields")
    require((row["route"], row["mode"], row["node"]) == (route, mode, node) and positive(row["engine"]), "lifecycle route")
    require([stage["stage"] for stage in row["stages"]] == names, "stages")
    for stage in row["stages"]:
        check_stage(stage, True)
    check_heap(row["stages"])
    at = {stage["stage"]: stage for stage in row["stages"]}
    arrived = {"copies": mode, "views": mode}

    # What each phase measured.
    require(row["open"] == {"php": "8.4.1", "arrived": arrived, "zendAlloc": "0", "memoryLimit": "128M"}, "the PHP that ran")
    for part in ("before", "after"):
        require(sorted(row[part]) == sorted(CASES) and all(map(positive, row[part].values())), part)
    require(len(row["failures"]) == len(FAILURES), "failures")
    for seen, (name, outcome) in zip(row["failures"], FAILURES):
        times = {key: seen[key] for key in ("failureNs", "nextReadNs")}
        require(seen == {"case": name, **outcome, **times} and all(map(positive, times.values())), name)
    require(len(row["wide"]) == passes, "wide passes")
    for wide in row["wide"]:
        times = {key: wide[key] for key in ("copyNs", "rootNs", "snapshotNs")}
        total = LEAVES * (LEAVES + 1) // 2
        require(wide == {"leaves": LEAVES, "copySum": total, "snapshotSum": total, **times} and all(map(positive, times.values())), "wide answers")
    require(row["widest"] == WIDEST, "widest tree")
    require(row["close"] == {"destroy": 0, "live": 0}, "close")
    require(row["again"] == {"arrived": arrived, "leaf": 64, "sum": 8256, "copied": True, "destroy": 0, "live": 0}, "second session")

    # The Wasm memory. None of this workload needs more than PHP starts with.
    require(all(stage["wasm"] == LINEAR for stage in row["stages"] if stage["wasm"] is not None), "the Wasm memory grew")
    # Rounds of the six cases add next to nothing, no more than a run that
    # does no work, and the heap does not grow.
    series = [at["warm"]] + [at[f"rounds{n}"] for n in range(1, batches + 1)] + [at["idle"]]
    for earlier, later in zip(series, series[1:]):
        require(abs(later["wasmInUse"] - earlier["wasmInUse"]) <= 1024, f"heap in use at {later['stage']}")
        require(later["wasmBreak"] == earlier["wasmBreak"], f"heap end at {later['stage']}")
    # The widest tree is held inside the Wasm memory, and closing it gives
    # everything back but the growth of the collector's root buffer.
    for n in range(1, passes + 1):
        require(at[f"wide{n}"]["wasmInUse"] - at["cases2"]["wasmInUse"] > 16 * MIB, "the wide tree in Wasm memory")
        more, buffer = left(at, "cases2", f"wideClosed{n}")
        require(0 <= more - buffer <= 4096, "what a closed wide tree leaves in use")
    require(at["refreshed"]["wasmInUse"] < at["close"]["wasmInUse"] <= at["widest"]["wasmInUse"], "close and refresh free memory")
    # A second session after the refresh fits in what the first gave back.
    require(at["again"]["wasmBreak"] == at["refreshed"]["wasmBreak"], "the second session moved the heap end")
    # Node counts the Wasm memory as external, and gets it back at the end.
    require(at["started"]["external"] >= LINEAR, "the Wasm memory in Node's external memory")
    require(at["dropped"]["external"] < LINEAR // 4 and at["dropped"]["heapUsed"] < at["refreshed"]["heapUsed"], "dropping the instance")


def check_control(node, control):
    require(sorted(control) == sorted(["control", "node", "engine", "php", "intSize", "zendAlloc", "memoryLimit", "wide", "strings", "stages"]),
            "control fields")
    facts = {key: control[key] for key in ("control", "node", "php", "intSize", "zendAlloc", "memoryLimit")}
    require(facts == {"control": True, "node": node, "php": "8.4.1", "intSize": 4, "zendAlloc": "0", "memoryLimit": "128M"}, "control facts")
    require(positive(control["engine"]), "control start")
    require([stage["stage"] for stage in control["stages"]] == CONTROL, "control stages")
    for stage in control["stages"]:
        check_stage(stage, False)
    check_heap(control["stages"])
    total = LEAVES * (LEAVES + 1) // 2
    require(control["wide"] == [{"leaves": LEAVES, "copySum": total, "snapshotSum": total}] * 2, "control answers")
    at = {stage["stage"]: stage for stage in control["stages"]}
    for n in (1, 2):
        require(at[f"wide{n}"]["wasmInUse"] - at["php"]["wasmInUse"] > 16 * MIB, "the control's wide tree in Wasm memory")
        more, buffer = left(at, "php", f"wideClosed{n}")
        require(0 <= more - buffer <= 4096, "what the control's wide tree leaves in use")
    # 160 MiB of strings: more than the memory limit, which nothing enforces,
    # and more than the Wasm memory PHP starts with, which grows and stays.
    require(control["strings"] == {"bytes": 160 * MIB}, "control strings")
    require(all(at[name]["wasm"] == LINEAR for name in CONTROL[1:7]), "the control's Wasm memory before the strings")
    require(at["strings"]["wasmInUse"] > 160 * MIB and at["strings"]["wasm"] > 160 * MIB, "strings held")
    require(at["stringsDropped"]["wasmInUse"] < 8 * MIB, "strings freed")
    require(at["refreshed"]["wasm"] >= at["stringsDropped"]["wasm"] >= at["strings"]["wasm"], "grown Wasm memory stays")
    require(at["strings"]["external"] >= at["strings"]["wasm"], "the grown Wasm memory in Node's external memory")
    require(at["dropped"]["external"] < LINEAR // 4, "dropping the control instance")


def check(root, processes=9, lifecycles=3):
    """Check both routes and return everything the tables need."""
    everything = {}
    for route in ROUTES:
        times = load(root / route / "times.json")
        lives = load(root / route / "lifecycle.json")
        require(sorted(lives) == ["control", "host", "runs"] and lives["host"] == times["host"], "lifecycle record")
        samples = check_times(route, times, processes)
        node = times["host"]["node"]
        require(len(lives["runs"]) == len(MODES) * lifecycles, "lifecycle processes")
        rows = {}
        for number, mode in enumerate(MODES):
            rows[mode] = lives["runs"][number * lifecycles:(number + 1) * lifecycles]
            for index, row in enumerate(rows[mode]):
                check_life(route, mode, node, row, LONG if index == 0 else SHORT)
        check_control(node, lives["control"])
        everything[route] = (samples, rows, lives["control"])
    return everything


def micro(value):
    return f"{value / 1000:,.1f}"


def milli(value):
    return f"{value / 1e6:,.0f}"


def mib(value):
    return f"{value / MIB:,.1f}"


def kib(value):
    return f"{value / 1024:,.0f}"


def at_stage(row, stage, field):
    return next(item[field] for item in row["stages"] if item["stage"] == stage)


def stage_median(rows, stage, field):
    return median(at_stage(row, stage, field) for row in rows)


def numbers(values):
    return ", ".join(f"{value:,}" for value in values)


def table(root, processes=9, lifecycles=3):
    everything = check(root, processes, lifecycles)
    groups = [(route, mode) for route in ROUTES for mode in MODES]
    label = lambda route, mode: f"| {route} | {LOADING[mode]} |"
    every = [row for route, mode in groups for row in everything[route][1][mode]]
    readings = sum(stage["stage"] not in SILENT for row in every for stage in row["stages"])
    readings += sum(stage["stage"] not in SILENT for route in ROUTES for stage in everything[route][2]["stages"])
    lines = [
        "# PHP-Wasm caller measurements on Node", "",
        f"Times are microseconds. Each cell gives the median of {processes} processes, and for a read the median of "
        "their medians. Loading names how the two extensions arrived: named in `php.ini`, or by `dl()`.", "",
        "| Route | Loading | Start PHP-Wasm | Load client and copies | Open session | First copy | Create root | Close session |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    reads = [
        "", "| Route | Loading | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |",
        "| --- | --- | --- | ---: | ---: | ---: | --- |",
    ]
    inside = [
        "", "## Memory", "",
        f"PHP's own counters `memory_get_usage()`, `memory_get_usage(true)` and `memory_get_peak_usage(true)` answered 0 "
        f"at all {readings:,} readings.", "",
        "### Inside the Wasm memory", "",
        f"Heap in use in KiB, by the allocator's own count. Each cell gives the median of {lifecycles} processes. "
        "The wide tree has 65,535 leaves.", "",
        "| Route | Loading | Started | Session open | One root open | After 100 rounds | Wide tree open | Wide tree closed "
        "| Session closed | After refresh | Second session closed |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    ends = [
        "", f"The Wasm memory itself was {mib(LINEAR)} MiB at every reading. The end of the heap inside it, in MiB:", "",
        "| Route | Loading | Started | One root open | After 100 rounds | First wide tree closed | Session closed | Second session closed |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    growth = [
        "", "Change of the heap in use over each batch of 500 rounds of the six cases, in bytes, after 100 rounds of "
        "warming up. The first process of each row ran four batches. The last column is a run that did no work. "
        "The end of the heap did not move in any of them.", "",
        "| Route | Loading | Four batches of the first process | One batch of each other process | A run with no rounds |",
        "| --- | --- | --- | --- | --- |",
    ]
    residue = [
        "", "Heap in use after each of four wide trees was closed, over the heap in use before the first, in bytes. "
        "The middle column is the growth of the root buffer of PHP's cycle collector, at four bytes a root.", "",
        "| Route | Loading | Left in use | Of that, the collector's buffer | Remainder | Collector runs, cycles collected |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    node = [
        "", "### The Node process", "",
        f"MiB, read from `process.memoryUsage()` after a collection. Each cell gives the median of {lifecycles} processes.", "",
        "| Route | Loading | Reading | Node alone | PHP-Wasm started | Session open | After 100 rounds | Wide tree open | Session closed | Instance dropped |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    widest = [
        "", "## The widest tree", "",
        "Milliseconds for a tree of 65,535 leaves. Each cell gives the median over every pass of every process.", "",
        "| Route | Loading | Copy and sum | Create root | One snapshot and sum |", "| --- | --- | ---: | ---: | ---: |",
    ]
    for route, mode in groups:
        samples, rows = everything[route][0][mode], everything[route][1][mode]
        values = [micro(median(column)) for column in zip(*samples)]
        lines.append(f"{label(route, mode)} " + " | ".join(values[:6]) + " |")
        for name, start in (("One leaf", 6), ("All 128", 9)):
            trios = [sample[start:start + 3] for sample in samples]
            wins = [sum(trio[i] == min(trio) and trio.count(min(trio)) == 1 for trio in trios) for i in range(3)]
            reads.append(f"{label(route, mode)} {name} | " + " | ".join(values[start:start + 3]) + " | " + " / ".join(map(str, wins)) + " |")
        cells = [stage_median(rows, stage, "wasmInUse")
                 for stage in ("started", "open", "first", "warm", "wide1", "wideClosed1", "close", "refreshed", "again")]
        inside.append(f"{label(route, mode)} " + " | ".join(map(kib, cells)) + " |")
        cells = [stage_median(rows, stage, "wasmBreak") for stage in ("started", "first", "warm", "wideClosed1", "close", "again")]
        ends.append(f"{label(route, mode)} " + " | ".join(map(mib, cells)) + " |")
        long = rows[0]
        steps = lambda row, batches: [at_stage(row, f"rounds{n}", "wasmInUse") - at_stage(row, "warm" if n == 1 else f"rounds{n - 1}", "wasmInUse")
                                      for n in range(1, batches + 1)]
        idle = [at_stage(row, "idle", "wasmInUse") - at_stage(row, f"rounds{LONG[0] if row is long else SHORT[0]}", "wasmInUse") for row in rows]
        growth.append(f"{label(route, mode)} {numbers(steps(long, LONG[0]))} | {numbers(step for row in rows[1:] for step in steps(row, SHORT[0]))} "
                      f"| {numbers(idle)} |")
        stages = {stage["stage"]: stage for stage in long["stages"]}
        pairs = [left(stages, "cases2", f"wideClosed{n}") for n in range(1, LONG[1] + 1)]
        last = stages[f"wideClosed{LONG[1]}"]
        residue.append(f"{label(route, mode)} {numbers(more for more, _ in pairs)} | {numbers(buffer for _, buffer in pairs)} | "
                       f"{numbers(more - buffer for more, buffer in pairs)} | {last['gcRuns']}, {last['gcCollected']} |")
        for field in ("rss", "heapUsed", "external"):
            cells = [stage_median(rows, stage, field) for stage in ("node", "started", "open", "warm", "wide1", "close", "dropped")]
            node.append(f"{label(route, mode)} `{field}` | " + " | ".join(map(mib, cells)) + " |")
        passes = [wide for row in rows for wide in row["wide"]]
        widest.append(f"{label(route, mode)} " + " | ".join(milli(median(wide[key] for wide in passes)) for key in ("copyNs", "rootNs", "snapshotNs")) + " |")
    controls = [everything[route][2] for route in ROUTES]
    alone = [
        "", "### PHP alone", "",
        "The same PHP-Wasm with no package: it builds the widest tree, copies it twice in PHP and drops it, twice over, "
        f"and then holds 160 MiB of strings. MiB, the median of {len(controls)} processes.", "",
        "| Stage | Wasm memory | End of heap | Heap in use | `rss` | `external` |", "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    names = {
        "started": "PHP-Wasm started", "php": "After a first script", "wide1": "Wide tree held", "wideClosed2": "Wide tree dropped, twice",
        "strings": "160 MiB of strings held", "stringsDropped": "Strings dropped", "refreshed": "After refresh", "dropped": "Instance dropped",
    }
    for stage, name in names.items():
        fields = ("rss", "external") if stage == "dropped" else ("wasm", "wasmBreak", "wasmInUse", "rss", "external")
        cells = [mib(stage_median(controls, stage, field)) for field in fields]
        alone.append(f"| {name} | " + " | ".join([""] * (5 - len(cells)) + cells) + " |")
    failures = [
        "", "## Failures", "",
        "Times are microseconds: the failing call, and the read of one leaf that follows it. Each cell gives the "
        f"median over both routes, both ways of loading and every process, {len(every)} in all.", "",
        "| Failure | Outcome | Failure | Next read |", "| --- | --- | ---: | ---: |",
    ]
    for index, (name, outcome) in enumerate(FAILURES):
        shown = f"status {outcome['status']}" if "status" in outcome else "the same error"
        if "failures" in outcome:
            shown += f", {outcome['failures']} times"
        cells = [micro(median(row["failures"][index][key] for row in every)) for key in ("failureNs", "nextReadNs")]
        failures.append(f"| {name[0].upper() + name[1:]} | {shown} | " + " | ".join(cells) + " |")
    failures += [
        "", "The six cases after the failures, divided by the same cases before them. Each cell gives the median over "
        "both routes and every process.", "",
        "| Loading | " + " | ".join(CASES) + " |", "| --- | " + " | ".join("---:" for _ in CASES) + " |",
    ]
    for mode in MODES:
        rows = [row for route in ROUTES for row in everything[route][1][mode]]
        ratios = [f"{median(row['after'][name] / row['before'][name] for row in rows):.2f}" for name in CASES]
        failures.append(f"| {LOADING[mode]} | " + " | ".join(ratios) + " |")
    return "\n".join(lines + reads + inside + ends + growth + residue + node + alone + widest + failures) + "\n"


def main(arguments):
    # A replay may have run with other process counts than the record here.
    counts = int(os.environ.get("PROCESSES", "9")), int(os.environ.get("LIFECYCLES", "3"))
    if arguments[:1] == ["--table"]:
        print(table(Path(arguments[1]), *counts), end="")
        return
    if arguments:
        check(Path(arguments[0]), *counts)
        print("Verified the replayed PHP-Wasm measurements")
        return
    everything = check(HERE / "evidence")
    require((HERE / "times.md").read_text() == table(HERE / "evidence"), "timing summary")
    timing = sum(len(samples) for route in ROUTES for samples in everything[route][0].values())
    lifecycle = sum(len(rows) for route in ROUTES for rows in everything[route][1].values())
    print(f"Verified two routes, {timing} timing processes, {lifecycle} lifecycle processes and {len(ROUTES)} controls")


if __name__ == "__main__":
    main(sys.argv[1:])
