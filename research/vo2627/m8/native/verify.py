"""Reconcile both route records and each loader order with external approvals."""
from control import HERE, BASE, RUNTIME, read, require, confirm, digest

outputs = {}
for route in ("ordinary","reviewed"):
    path = HERE / "evidence" / route
    release = read(path / "release.json")
    confirm(release, route)
    results = read(path / "results.json")
    installed = results["installation"]
    require(installed["route"] == route and installed["sdk"] == release["archive"], "installation")
    require(installed["runtime"] == RUNTIME, "runtime")
    require(len(release["files"]) == installed["verifiedFiles"] == 343, "file count")
    refused = installed["refused"]
    require(len(refused) == len(set(refused)) == 29 and "foreign route" in refused, "admission tests")
    require({"lib/libvo_graph.so","lib/libvo_views.so","lib/libvo_copies.so"} <= set(refused), "mutations")
    errors = results["compileRejections"]
    require(sum(k.startswith("cpp ") for k in errors) == 3 and len(errors) == 10, "compile tests")
    require(errors["rust expired borrow"] == "E0505" and errors["rust second take"] == "E0382", "lifetimes")
    require(len(results["runs"]) == 2, "two orders")
    for run, first in zip(results["runs"], ("copies", "views")):
        require(run["needed"] == ([first, "views"] if first=="copies" else [first, "copies"]), "load order")
        checks = run["results"]
        require(set(checks) == {"copies","dictionaries","views","together","cpp","rust"}, "consumers")
        for name, count, rejected in [("copies",696,80),("dictionaries",197,13),("views",2896,332),
                                      ("cpp",79,23),("rust",76,16)]:
            v = checks[name]
            require((v["checks"], v["rejected"]) == (count,rejected) and not v.get("live",0), name)
        require(checks["together"] == {"host":"c", "checks":22 if first=="copies" else 21,
                                       "lean":1, "graph":1, "forkRejected":True}, "shared runtime")
    outputs[route] = (release, results)
    print(route, "verified both orders, 29 installation refusals, 10 compiler refusals")
a, x = outputs["ordinary"]
b, y = outputs["reviewed"]
for field in ("runs","compileRejections","tools"):
    require(x[field] == y[field], field)
require(a["archive"] != b["archive"] and a["runtimeArchive"] == b["runtimeArchive"], "archive identities")
for role in ("base","views","request"):
    require(a["anchors"][role] != b["anchors"][role], role)
for file in ("include/probe-graph.hpp","include/probe-values.hpp","include/probe-graph-types.h",
             "metadata/layout.json","metadata/sizes.txt"):
    require(a["files"][file] == b["files"][file], file)
print("Native route results and layout agree")
