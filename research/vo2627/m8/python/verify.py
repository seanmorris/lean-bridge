"""Verify the CPython test counts, installation contexts, and timing workloads."""
import hashlib
import json
from pathlib import Path
from statistics import median
import sys

HERE = Path(__file__).resolve().parent
VERSIONS = {"311": "3.11.16", "312": "3.12.14"}
CASES = ["one_copy", "one_fresh", "one_existing", "scan_copy", "scan_snapshot", "scan_children"]
COSTS = ["load", "open", "firstCopy", "root", "close"]
EXPECTED = {
    "copies": dict(checks=132, rejected=42, allocationFailures=3, operations=26),
    "dictionaries": dict(checks=114, rejected=52, distinctKeys=18, operations=5),
    "isolation": dict(checks=14, rejected=1, fork="refused", gc="drained", subinterpreter="refused", thread="refused"),
    "layout": dict(checks=367, rejected=0, types=53, offsets=198),
    "views": dict(checks=268, rejected=66, sites=7),
}


def require(test, message):
    if not test:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_bytes())


def pin(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_result(route, result, libc="2.39"):
    directory = HERE / "evidence" / route
    file = directory / "release.json"
    spec = load(file)
    require(result["route"] == spec["route"] == route and result["release"] == pin(file), "release identity")
    require(spec["native"] == pin(HERE.parent / "native/evidence" / route / "release.json"), "SDK identity")
    require(spec["plan"] == spec["payload"]["route.json"], "plan")
    require([item["python"] for item in result["installs"]] == list(VERSIONS.values()), "interpreter coverage")
    for item in result["installs"]:
        require(item["libc"] == ["glibc", libc] and len(item["executable"]) == 64, "platform")
        require(item["denied"] == sorted(spec["payload"]) + ["foreign wheel"], "changed wheels")
        require([run["first"] for run in item["runs"]] == ["copies", "views"], "entry order")
        for run in item["runs"]:
            require(run["shutdown"] == "released", "shutdown")
            require(run["suites"] == EXPECTED, "Python consumer checks")
    return result["installs"][0]["runs"][0]["suites"]


def summarize(route, version, rows):
    require(len(rows) == 9, "nine process observations")
    samples = []
    for index, row in enumerate(rows):
        require(row["python"] == VERSIONS[version] and row["route"] == route, "timing route")
        require(row["first"] == ("copies", "views")[index % 2], "timing order")
        require(row["final"] == dict(owners=0, slots=0, passes=0, snapshots=1572), "timing cleanup")
        require(len(row["rounds"]) == 9, "scored rounds")
        data = {name: [] for name in CASES}
        for k, tests in enumerate(row["rounds"], start=3):
            require(len(tests) == 6, "missing case")
            for i, (name, elapsed, total) in enumerate(tests):
                j = (i + k + index) % 6
                require(name == CASES[j] and total == (64 if j < 3 else 8256), "workload")
                require(type(elapsed) is int and elapsed > 0, "time")
                data[name].append(elapsed)
        require(all(type(row[name]) is int and row[name] > 0 for name in COSTS), "session timing")
        samples.append([row[name] for name in COSTS] + [median(data[name]) for name in CASES])
    return samples


def table(root):
    lines = ["# CPython wheel measurements", "",
             "Times are microseconds. Each cell gives the median of nine process medians.", "",
             "| Route | CPython | Import | Open session | First copy | Create root | Close session |",
             "| --- | --- | ---: | ---: | ---: | ---: | ---: |"]
    scans = ["", "| Route | CPython | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |",
             "| --- | --- | --- | ---: | ---: | ---: | --- |"]
    for route in ("ordinary", "reviewed"):
        series = load(root / route / "times.json")
        require(series.keys() == VERSIONS.keys(), "missing interpreter")
        for version in VERSIONS:
            cases = summarize(route, version, series[version])
            label = f"| {route} | {VERSIONS[version]} | "
            values = [f"{median(xs)/1000:,.1f}" for xs in zip(*cases)]
            lines.append(label + " | ".join(values[:5]) + " |")
            for task, start in (("One leaf", 5), ("All 128", 8)):
                groups = [row[start:start+3] for row in cases]
                wins = [sum(xs[i] == min(xs) and xs.count(min(xs)) == 1 for xs in groups) for i in range(3)]
                scans.append(label + task + " | " + " | ".join(values[start:start+3]) +
                             " | " + " / ".join(map(str, wins)) + " |")
    return "\n".join(lines + scans) + "\n"


def verify():
    from install import release
    for route in ("ordinary", "reviewed"):
        release(route)
        directory = HERE / "evidence" / route
        main = load(directory / "results.json")
        diag = load(directory / "diagnostic236.json")
        validate_result(route, main)
        validate_result(route, diag, "2.36")
        for item in diag["installs"]:
            item["libc"] = ["glibc", "2.39"]
        require(diag == main, "platform behavior changed")
    require((HERE/"times.md").read_text() == table(HERE/"evidence"), "timing summary")
    print("Verified two routes, two interpreters, both library orders, and 36 timing processes")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--table"]:
        print(table(Path(sys.argv[2])), end="")
    else:
        verify()
