"""Check archive bytes before extraction and the full installation before execution."""
from pathlib import Path
from hashlib import sha256
import json
import os
import subprocess
import sys

HERE = Path(__file__).resolve().parent
BASE = HERE.parent.parent
RUNTIME = "56ded81cf7e8314eaa45126b793749b574a7dfe82f780b5412704a53faebce5e"

def require(test, reason):
    if not test:
        raise ValueError(reason)

def digest(p):
    h = sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1048576), b""):
            h.update(block)
    return h.hexdigest()

def inventory(root):
    entries = {}
    for p in sorted(root.rglob("*")):
        require(not p.is_symlink(), "link")
        if p.is_dir():
            continue
        require(p.is_file() and p.stat().st_nlink == 1, "file")
        entries[str(p.relative_to(root))] = digest(p)
    return entries

def read(p):
    return json.loads(p.read_bytes())

def write(p, record):
    p.write_text(json.dumps(record, sort_keys=True, indent=2) + "\n")

def anchors(route):
    src = BASE / "m5/evidence" / route / "release.json"
    live = BASE / "m6/live/evidence" / route / "release.json"
    value = read(live)
    return {"base": value["approvals"]["c"]["base"], "views": value["id"],
            "request": value["approvals"]["c"]["request"], "m5": digest(src), "m6": digest(live),
            "runtime": RUNTIME, "ir": digest(BASE / "m3/evidence/api.binding-ir.v5.json")}

def confirm(release, route):
    require(release["route"] == route and release["anchors"] == anchors(route), "release route")
    files, pin = release["files"], release["anchors"]
    require(files["metadata/component.json"] == pin["views"], "component")
    require(files["metadata/request.json"] == pin["request"], "request")
    require(files["metadata/api.binding-ir.v5.json"] == pin["ir"], "ir")
    plans = read(BASE / "m3/evidence/receipts.json")
    for host, spelling in (("c","default"),("cpp","default"),("rust","echoBox")):
        row = next(r for r in plans if r["selection"] == spelling and r[route]["plan"]["generator"]["id"] == host)
        data = json.dumps(row[route], ensure_ascii=False, separators=(",",":"), sort_keys=True)
        require(files["metadata/" + host + ".json"] == sha256(data.encode()).hexdigest(), "source plan")
    for stem in ["copies", "views", "graph"]:
        require("lib/libvo_" + stem + ".so" in files, stem)

def admit(root, expected):
    require(inventory(root) == expected, "installed inventory")

def archive(path, expected):
    require(digest(path) == expected, "archive digest")

def install(route, source, target):
    release = read(HERE / "evidence" / route / "release.json")
    confirm(release, route)
    sdk, runtime = source / "sdk.tgz", source.parent / "runtime.tgz"
    archive(sdk, release["archive"])
    archive(runtime, release["runtimeArchive"])
    target.mkdir()
    def unpack(p, dest):
        subprocess.run(["tar","--no-same-owner","-xzf",str(p),"-C",str(dest)], check=True)
    unpack(sdk,target)
    root = target / "package"
    admit(root, release["files"])
    meta = root / "metadata"
    require(read(meta/"plan.json")["metadata"]["identity"] == release["anchors"]["base"], "base")
    require(read(meta/"plan.json")["methods"] == read(meta/"component.json")["methods"], "method drift")
    refusals = []
    def denied(case, action):
        try:
            action()
        except ValueError:
            refusals.append(case)
            return
        raise RuntimeError("accepted " + case)
    other = "ordinary" if route == "reviewed" else "reviewed"
    denied("foreign route", lambda: confirm(release, other))
    denied("wrong package", lambda: archive(sdk, release["runtimeArchive"]))
    denied("wrong runtime", lambda: archive(sdk, RUNTIME))
    for name in sorted(release["files"]):
        if not name.startswith(("lib/","metadata/","rust/","include/probe","include/views")):
            continue
        path = root / name
        original = path.read_bytes()
        try:
            path.write_bytes(original + b"!")
            denied(name, lambda: admit(root, release["files"]))
        finally:
            path.write_bytes(original)
    extra = root / "extra"
    extra.symlink_to("include")
    denied("link", lambda: admit(root, release["files"]))
    extra.unlink()
    os.link(root / "include/views.h", extra)
    denied("hard link", lambda: admit(root, release["files"]))
    extra.unlink()
    admit(root, release["files"])
    unpack(runtime, root)
    archive(root / "lib/libleanshared.so", RUNTIME)
    write(target / "admitted.json", {"route":route,"sdk":release["archive"],"runtime":RUNTIME,
          "refused":refusals, "verifiedFiles":len(release["files"])})

if __name__ == "__main__":
    mode, route, source, target = sys.argv[1:]
    source, target = Path(source), Path(target)
    require(route in ("ordinary","reviewed"), "route")
    if mode == "record":
        release = {"route":route,"files":inventory(target),"anchors":anchors(route),
                   "archive":digest(source/"sdk.tgz"),"runtimeArchive":digest(source.parent/"runtime.tgz")}
        confirm(release, route)
        write(source / "release.json", release)
    elif mode == "install":
        install(route, source, target)
    else:
        raise ValueError(mode)
