"""Match PHP's installed subset to its route's separate SDK and runtime receipts."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
FILES = (
    "include/probe-graph-types.h", "include/probe-graph.h", "include/probe.h", "include/views.h",
    "metadata/api.binding-ir.v5.json", "metadata/component.json", "metadata/dictionary.json",
    "metadata/layout.json", "metadata/request.json", "metadata/sizes.txt",
    "lib/libvo_copies.so", "lib/libvo_graph.so", "lib/libvo_views.so",
)

def verify(record, release):
    anchors = release["anchors"]
    expected = {name: release["files"][name] for name in FILES}
    expected["lib/libleanshared.so"] = anchors["runtime"]
    if record["package"] != expected:
        raise ValueError("PHP package differs from the native SDK or runtime")
    if record["route"] != release["route"] or record["identities"] != {
        "PROBE_ID": anchors["base"], "VO_COMPONENT": anchors["views"]
    }:
        raise ValueError("PHP route or component mismatch")
    return expected

def stage(archives, work):
    from native.control import install, inventory
    for route in ("ordinary", "reviewed"):
        run = route + "1"
        source = archives / run
        saved = (ROOT / "native/evidence" / route / "release.json").read_bytes()
        if (source / "release.json").read_bytes() != saved:
            raise ValueError("release record mismatch")
        record = json.loads((ROOT / "php/evidence/ffi" / f"{route}.json").read_text())
        expected = verify(record, json.loads(saved))
        installed = work / ("full-" + run)
        install(route, source, installed)
        # Move the verified subset into the private PHP installation on the same filesystem.
        for name in expected:
            target = work / run / name
            target.parent.mkdir(exist_ok=True, parents=True)
            (installed / "package" / name).rename(target)
        if inventory(work / run) != expected:
            raise ValueError("staged PHP files differ from the expected bytes")

if __name__ == "__main__":
    stage(*(Path(p) for p in sys.argv[1:]))
