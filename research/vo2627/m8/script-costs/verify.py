"""Verify the Ruby and Perl measurements: workloads, answers, counters and tables.

    python3 verify.py                 check evidence/ and times.md
    python3 verify.py DIRECTORY       check the records a replay wrote
    python3 verify.py --table DIR     print the tables for those records

Times differ from run to run, so a replay is checked for the same workloads,
the same answers, the same counters and the same refusals, not the same
numbers.
"""
import hashlib
import json
from pathlib import Path
from statistics import median
import sys

HERE = Path(__file__).resolve().parent
ROUTES = ("ordinary", "reviewed")
CASES = ["one_copy", "one_fresh", "one_existing", "scan_copy", "scan_snapshot", "scan_children"]
COSTS = ["load", "open", "firstCopy", "root", "close"]
PERLS = ["5.36.3-unthreaded", "5.36.3-threaded", "5.38.2-unthreaded", "5.38.2-threaded"]
HOSTS = {"ruby": "Ruby", "perl": "Perl"}
STAGES = ["start", "loaded", "opened", "first", "worked", "wide1", "wide1Closed", "wide2", "wide2Closed", "closed", "destroyed"]
# What the package holds at each stage: owners, slots, live copy allocations.
HELD = {
    "start": (None, None, None), "loaded": (None, None, 0), "opened": (0, 0, 0), "first": (1, 1, 0), "worked": (1, 1, 0),
    "wide1": (2, 2, 0), "wide1Closed": (1, 1, 0), "wide2": (2, 2, 0), "wide2Closed": (1, 1, 0), "closed": (0, 0, 0),
    "destroyed": (None, None, 0),
}
FAILURES = [
    ("a value the package refuses", {"status": 4}),
    ("a tree one step too deep", {"status": 2}),
    # One allocation for the array and one for each of the 128 leaves.
    ("allocations that fail during a copy", {"status": 3, "failures": 129}),
    ("an allocation that fails for a new root", {"status": 3}),
    ("a borrow used after its owner closed", {"status": 5}),
    ("an error raised inside a visit block", {"raised": "raised inside"}),
]
# The gem adds no limit to the package's 65,535 leaves. The Perl adapter
# charges its own storage against 16 MiB for each call and refuses earlier.
WIDEST = {
    "ruby": {"leaves": 65535, "refusedAt": 65536, "refusal": "status 2"},
    "perl": {"leaves": 17335, "refusedAt": 17336, "refusal": "Perl copied graph storage limit exceeded"},
}
CONTROL = ["start", "wide1", "wide1Closed", "wide2", "wide2Closed"]


def require(test, reason):
    if not test:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load(path):
    return json.loads(Path(path).read_text())


def positive(value):
    return type(value) is int and value > 0


def check_times(route, host, versions, rows, processes):
    """Return, for each interpreter, one sample list per process."""
    require(len(rows) == len(versions) * processes, f"{host} timing processes")
    samples = {}
    for number, version in enumerate(versions):
        group = rows[number * processes:(number + 1) * processes]
        samples[version] = []
        for index, row in enumerate(group):
            require(row[host] == version and row["route"] == route, "timing route")
            require(row["first"] == ("copies", "views")[index % 2], "timing order")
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
            samples[version].append([row[name] for name in COSTS] + [median(data[name]) for name in CASES])
    return samples


def check_memory(stage):
    require(all(positive(stage[name]) for name in ("rssKb", "peakKb", "anonKb", "fileKb")), "memory reading")
    require(stage["peakKb"] >= stage["rssKb"] >= stage["anonKb"], "memory order")


def check_lifecycle(route, host, versions, record, lifecycles):
    """Return, for each interpreter, its lifecycle rows and its control row."""
    runs = iter(record["runs"])
    result = {}
    for version in versions:
        if host == "perl":
            found = next(runs)
            require(found.pop("widest") is True and found.pop("perl") == version and found == WIDEST["perl"], "width search")
        rows = [next(runs) for _ in range(lifecycles)]
        for number, row in enumerate(rows):
            require(row[host] == version and row["route"] == route and row["first"] == "copies", "lifecycle route")
            require([stage["stage"] for stage in row["stages"]] == STAGES, "stages")
            for stage in row["stages"]:
                check_memory(stage)
                require((stage["owners"], stage["slots"], stage["live"]) == HELD[stage["stage"]], f"held at {stage['stage']}")
            # Anonymous memory before the rounds and after each thousand. The
            # first process of an interpreter runs four thousand, and its
            # last thousand must add next to nothing.
            growth = row["growth"]["anonKb"]
            require(row["growth"]["rounds"] == 1000 and len(growth) == (5 if number == 0 else 2) and all(map(positive, growth)), "growth readings")
            require(0 <= growth[1] - growth[0] < 1024, "growth over the first 1,000 rounds")
            require(number != 0 or abs(growth[-1] - growth[-2]) <= 64, "growth over the last 1,000 rounds")
            require(row["widest"] == WIDEST[host], "widest tree")
            leaves = WIDEST[host]["leaves"]
            require(len(row["large"]) == 2, "wide passes")
            for wide in row["large"]:
                require(wide["leaves"] == leaves and wide["copySum"] == wide["snapshotSum"] == leaves * (leaves + 1) // 2, "wide answers")
                require(all(positive(wide[name]) for name in ("copyNs", "rootNs", "snapshotNs")), "wide times")
            require(len(row["recovery"]) == len(FAILURES), "failures")
            for seen, (name, outcome) in zip(row["recovery"], FAILURES):
                times = {key: seen[key] for key in ("failureNs", "nextReadNs")}
                require(seen == {"case": name, **outcome, **times} and all(map(positive, times.values())), name)
            for part in ("before", "after"):
                require(sorted(row[part]) == sorted(CASES) and all(map(positive, row[part].values())), part)
            require(row["final"] == dict(live=0, destroy=0), "final state")
        control = next(runs)
        require(control.pop("control") is True and control[host] == version and control["leaves"] == WIDEST[host]["leaves"], "control")
        require([stage["stage"] for stage in control["stages"]] == CONTROL, "control stages")
        for stage in control["stages"]:
            check_memory(stage)
        result[version] = (rows, control)
    require(next(runs, None) is None, "extra lifecycle rows")
    return result


def check(root, processes=9, lifecycles=3):
    """Check both routes and return everything the tables need."""
    client = digest(HERE / "../ruby/gem/lib/vo_graph.rb")
    everything = {}
    for route in ROUTES:
        distribution = load(HERE / "../perl/evidence" / route / "release.json")["archive"]
        everything[route] = {}
        for host in HOSTS:
            lives = load(root / route / f"{host}-lifecycle.json")
            if host == "ruby":
                versions = [install["ruby"] for install in lives["installs"]]
                require(len(versions) == len(set(versions)) >= 1, "Ruby coverage")
                require(all(install == {"ruby": install["ruby"], "client": client} for install in lives["installs"]), "installed gem")
            else:
                versions = PERLS
                require(lives["installs"] == [{"perl": name, "distribution": distribution} for name in PERLS], "installed distribution")
            times = check_times(route, host, versions, load(root / route / f"{host}-times.json"), processes)
            everything[route][host] = (versions, times, check_lifecycle(route, host, versions, lives, lifecycles))
    require([everything[route]["ruby"][0] for route in ROUTES][0] == everything[ROUTES[1]]["ruby"][0], "the same Rubies on both routes")
    return everything


def micro(value):
    return f"{value / 1000:,.1f}"


def mib(value):
    return f"{value / 1024:,.1f}"


def stage_median(rows, stage, field):
    return median(next(item[field] for item in row["stages"] if item["stage"] == stage) for row in rows)


def table(root, processes=9, lifecycles=3):
    everything = check(root, processes, lifecycles)
    hosts = [(route, host, version) for route in ROUTES for host in HOSTS for version in everything[route][host][0]]
    label = lambda host, version: f"{HOSTS[host]} {version}"
    lines = [
        "# Ruby gem and Perl distribution measurements", "",
        f"Times are microseconds. Each cell gives the median of {processes} process medians.", "",
        "| Route | Host | Load | Open session | First copy | Create root | Close session |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    reads = [
        "", "| Route | Host | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |",
        "| --- | --- | --- | ---: | ---: | ---: | --- |",
    ]
    memory = [
        "", "## Memory", "",
        f"Resident memory in MiB, read from `/proc/self/status`. Each cell gives the median of {lifecycles} processes. "
        "The wide tree has 65,535 leaves for Ruby and 17,335 for Perl. The last column is the interpreter alone, "
        "after it built, copied and dropped the same tree twice.", "",
        "| Route | Host | Start | Loaded | One root open | After 100 rounds | Wide tree open | Peak | All closed | Interpreter alone |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    growth = [
        "", "Growth of anonymous memory in kB over 1,000 rounds of the six cases, after 100 rounds of warming up. "
        "The middle column has one value for each process. The first process of each interpreter went on to "
        "4,000 rounds, and the last column is what its last 1,000 added.", "",
        "| Route | Host | First 1,000 rounds | Rounds 3,001 to 4,000 |", "| --- | --- | --- | ---: |",
    ]
    for route, host, version in hosts:
        _, times, lives = everything[route][host]
        samples = times[version]
        values = [micro(median(column)) for column in zip(*samples)]
        lines.append(f"| {route} | {label(host, version)} | " + " | ".join(values[:5]) + " |")
        for name, start in (("One leaf", 5), ("All 128", 8)):
            groups = [sample[start:start + 3] for sample in samples]
            wins = [sum(group[i] == min(group) and group.count(min(group)) == 1 for group in groups) for i in range(3)]
            reads.append(f"| {route} | {label(host, version)} | {name} | " + " | ".join(values[start:start + 3])
                         + " | " + " / ".join(map(str, wins)) + " |")
        rows, control = lives[version]
        cells = [stage_median(rows, stage, "rssKb") for stage in ("start", "loaded", "first", "worked")]
        cells += [median(max(stage_median([row], "wide1", "rssKb"), stage_median([row], "wide2", "rssKb")) for row in rows)]
        cells += [stage_median(rows, "destroyed", "peakKb"), stage_median(rows, "destroyed", "rssKb"), control["stages"][-1]["rssKb"]]
        memory.append(f"| {route} | {label(host, version)} | " + " | ".join(map(mib, cells)) + " |")
        grown = [row["growth"]["anonKb"][1] - row["growth"]["anonKb"][0] for row in rows]
        settled = rows[0]["growth"]["anonKb"]
        growth.append(f"| {route} | {label(host, version)} | " + ", ".join(map(str, grown)) + f" | {settled[-1] - settled[-2]} |")
    failures = [
        "", "## Failures", "",
        "Times are microseconds: the failing call, and the read of one leaf that follows it. Each cell gives the "
        "median over both routes, every interpreter of that language and every process.", "",
        "| Failure | Outcome | Ruby: failure | Ruby: next read | Perl: failure | Perl: next read |",
        "| --- | --- | ---: | ---: | ---: | ---: |",
    ]
    every = lambda host: [row for route in ROUTES for version in everything[route][host][0] for row in everything[route][host][2][version][0]]
    for index, (name, outcome) in enumerate(FAILURES):
        shown = f"status {outcome['status']}" if "status" in outcome else "the same error"
        if "failures" in outcome:
            shown += f", {outcome['failures']} times"
        cells = [micro(median(row["recovery"][index][key] for row in every(host))) for host in HOSTS for key in ("failureNs", "nextReadNs")]
        failures.append(f"| {name[0].upper() + name[1:]} | {shown} | " + " | ".join(cells) + " |")
    failures += [
        "", "The six cases after the failures, divided by the same cases before them. Each cell gives the median over "
        "the processes of that language.", "",
        "| Language | " + " | ".join(CASES) + " |", "| --- | " + " | ".join("---:" for _ in CASES) + " |",
    ]
    for host in HOSTS:
        ratios = [f"{median(row['after'][name] / row['before'][name] for row in every(host)):.2f}" for name in CASES]
        failures.append(f"| {HOSTS[host]} | " + " | ".join(ratios) + " |")
    return "\n".join(lines + reads + memory + growth + failures) + "\n"


def main(arguments):
    if arguments[:1] == ["--table"]:
        print(table(Path(arguments[1])), end="")
        return
    if arguments:
        check(Path(arguments[0]))
        print("Verified the replayed Ruby and Perl measurements")
        return
    everything = check(HERE / "evidence")
    require((HERE / "times.md").read_text() == table(HERE / "evidence"), "timing summary")
    timing = sum(len(samples) for route in ROUTES for host in HOSTS for samples in everything[route][host][1].values())
    lifecycle = sum(len(rows) for route in ROUTES for host in HOSTS for rows, _ in everything[route][host][2].values())
    print(f"Verified two routes, {timing} timing processes and {lifecycle} lifecycle processes")


if __name__ == "__main__":
    main(sys.argv[1:])
