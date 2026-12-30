"""Check each Perl interpreter against the recorded SDK and its own build."""
from copy import deepcopy
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from native.control import digest, read, require

PERLS = {
    "5.36.3-threaded": "c42996ff51604c680e750f3f445765436a04292575f8b15095930af02faba4c8",
    "5.36.3-unthreaded": "5526d24ded88c1c02c6166a45fe34b064c2f9f6d3e3cfae82525049572d77a3d",
    "5.38.2-threaded": "03f8e3368d9f5ee75c77b2c139a99b09a2326967e448639c1584f5fc725e04fc",
    "5.38.2-unthreaded": "4379d8d286f8795c9033af2d66d333571fe234d45889cd6778a57aec9344130c",
}


def validate(route, report, libc="2.39"):
    spec = HERE / "evidence" / route / "release.json"
    release = read(spec)
    require(report["route"] == release["route"] == route and report["release"] == digest(spec), "release")
    native = HERE.parent / "native/evidence" / route / "release.json"
    require(release["native"] == digest(native), "SDK identity")
    require(release["plan"] == release["payload"]["route.json"], "source plan")
    require(report["cc"] == "12.2.0" and report["libc"] == libc, "platform")
    runs = report["runs"]
    require(len(runs) == 8, "missing installation")
    for index, item in enumerate(runs):
        perl = list(PERLS)[index//2]
        threaded = perl.endswith("-threaded")
        order = ["views", "copies"] if index % 2 else ["copies", "views"]
        require(item["first"] == order[0] and item["order"] == order, "link order")
        require(item["libc"] == libc and item["perl"] == perl and item["executable"] == PERLS[perl], "interpreter")
        require(item["arch"] == ("x86_64-linux-thread-multi" if threaded else "x86_64-linux"), "ABI")
        require(item["shutdown"] == ["return", "exit"], "exit with an active visit")
        require(item["suites"] == {
            "copies": dict(operations=26, checks=114, rejected=36, allocationFailures=3),
            "dictionaries": dict(operations=5, distinctKeys=18, checks=110, rejected=50),
            "views": dict(sites=7, checks=260, rejected=64),
            "isolation": dict(checks=9, collected=100, fork="refused", rejected=1,
                              thread="refused" if threaded else "unthreaded"),
        }, "consumer checks")
    return runs[0]["suites"]


def check():
    from archive import release
    refused = 0
    for route in ("ordinary", "reviewed"):
        folder = HERE / "evidence" / route
        release(route, folder / "release.json")
        result = read(folder / "results.json")
        validate(route, result)
        for path in (["route"], ["release"], ["cc"], ["libc"], ["runs"]):
            changed = deepcopy(result)
            changed[path[0]] = None if path[0]!="runs" else changed["runs"][:-1]
            try:
                validate(route, changed)
            except ValueError:
                refused += 1
            else:
                raise AssertionError(path)
        for i in range(8):
            for field in ("order", "perl", "shutdown", "libc", "executable", "arch", "copies",
                          "views", "dictionaries", "isolation"):
                changed = deepcopy(result)
                run = changed["runs"][i]
                if field in run:
                    run[field] = None
                else:
                    run["suites"][field]["checks"] -= 1
                try:
                    validate(route, changed)
                except ValueError:
                    refused += 1
                else:
                    raise AssertionError((i, field))
    print(f"Verified 16 Perl installations and rejected {refused} changed records")


if __name__ == "__main__":
    if len(sys.argv)==1:
        check()
    else:
        for route in ("ordinary", "reviewed"):
            actual = read(Path(sys.argv[1]) / route / "results.json")
            libc = actual["libc"]
            require(libc in ("2.39", "2.36"), "unmeasured glibc")
            validate(route, actual, libc)
            reference = read(HERE / "evidence" / route / "results.json")
            reference["libc"] = libc
            for row in reference["runs"]:
                row["libc"] = libc
            require(reference == actual, "installation drift")
            print(route, "matched", "glibc 2.39" if libc == "2.39" else "glibc 2.36 diagnostic")
