"""Exercise rejection of incomplete coverage and edited cost records."""
import copy
from verify import HERE, load, validate_result, summarize, VERSIONS

count = 0


def refuse(fn, *args):
    global count
    try:
        fn(*args)
    except ValueError:
        count += 1
    else:
        raise AssertionError("admitted changed evidence")


for route in ("ordinary", "reviewed"):
    src = HERE / "evidence" / route
    main = load(src / "results.json")
    validate_result(route, main)
    refuse(validate_result, route, load(src / "diagnostic236.json"))
    refuse(validate_result, route, dict(main, installs=main["installs"][:1]))
    refuse(validate_result, route, dict(main, release="0" * 64))
    for change in [lambda x: x["denied"].pop(), lambda x: x["runs"].reverse(),
                   lambda x: x["runs"][0].update(shutdown="busy"),
                   lambda x: x["runs"][1]["suites"]["layout"].update(offsets=197),
                   lambda x: x["runs"][0]["suites"]["copies"].update(operations=25),
                   lambda x: x["runs"][0]["suites"]["dictionaries"].update(rejected=0),
                   lambda x: x["runs"][0]["suites"]["views"].update(sites=6),
                   lambda x: x["runs"][1]["suites"]["isolation"].update(fork="allowed")]:
        altered = copy.deepcopy(main)
        change(altered["installs"][1])
        refuse(validate_result, route, altered)
    series = load(src/"times.json")
    for version in VERSIONS:
        for change in [lambda x: x.pop(), lambda x: x[5]["rounds"][3][1].__setitem__(2, 0),
                       lambda x: x[7]["rounds"][2].reverse(), lambda x: x[3]["final"].update(owners=1),
                       lambda x: x[2].update(close=-1), lambda x: x[1].update(first="copies"),
                       lambda x: x[2]["rounds"][0][2].__setitem__(1, 0)]:
            raw = copy.deepcopy(series[version])
            change(raw)
            refuse(summarize, route, version, raw)
print("Refused", count, "changed Python results and timing records")
