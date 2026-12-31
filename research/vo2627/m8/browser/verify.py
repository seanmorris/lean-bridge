"""Check both generated packages, independent installed clients and browser results."""
from pathlib import Path
import copy
import hashlib
import json
import sys
import tarfile

HERE = Path(__file__).resolve().parent
ROLES = {"browser-javascript":"page","browser-react":"react","browser-worker":"worker"}
ROUTES = ("ordinary","reviewed")
ENGINES = {"chromium":"151.0.7922.34","firefox":"153.0","webkit":"26.5"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(obj):
    return json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()


def read(file):
    return json.loads(file.read_text())


def validate(route, release, results):
    metadata = release["metadata"]
    old = read(HERE/f"../../m5/evidence/{route}/release.json")["bundle"]["identity"]
    views = read(HERE/f"../../m6/live/evidence/{route}/release.json")["id"]
    if (release["route"]!=route or metadata["route"]!=route or metadata["base"]!=old or metadata["views"]!=views
            or metadata["target"]!="wasm32-browser" or sha(canonical(metadata))!=release["id"]
            or release["wasm"]!=release["files"]["internal/module.wasm"] or len(release["files"])!=9
            or metadata["bridge"]!=sha((HERE/"frame.c").read_bytes())
            or [site["tag"] for site in metadata["methods"]]!=list(range(1,8))):
        raise ValueError("wrong target or release")
    receipts=read(HERE/"../../m3/evidence/receipts.json")
    expected={row[route]["plan"]["generator"]["id"]:sha(canonical(row[route])) for row in receipts
              if row["selection"]=="default" and row[route]["plan"]["generator"]["id"] in ROLES}
    if len(expected)!=3 or expected!=metadata["profiles"]:
        raise ValueError("source profile drift")
    if [row["engine"] for row in results]!=list(ENGINES):
        raise ValueError("missing engine")
    for row in results:
        if (row["version"]!=ENGINES[row["engine"]] or row["workers"]!=2 or row["changedWasmRejected"] is not True
                or set(row["profiles"])!=set(ROLES.values())):
            raise ValueError("incomplete installed run")
        for role,item in row["profiles"].items():
            extra = {"react":{"commits":1,"oldSessionClosed":True},"worker":{"restarted":True},"page":{}}[role]
            if item != dict(route=route,copies=dict(checks=821,rejected=89,operations=26),
                    dictionaries=dict(checks=182,rejected=44,getters=0,proxyTraps=6),
                    views=dict(checks=55,rejected=46,live=0,owners=0,allocations=0),refused=True,**extra):
                raise ValueError(role+" results")


def check_archive(folder, release):
    path=folder/"probe.tgz"
    if read(folder/"release.json")!=release or sha(path.read_bytes())!=release["archive"]:
        raise ValueError("archive identity")
    with tarfile.open(path) as files:
        hashes={}
        for entry in files:
            if entry.isdir():
                continue
            if not entry.isfile() or not entry.name.startswith("package/") or entry.name[8:] in hashes:
                raise ValueError("archive member")
            hashes[entry.name[8:]]=sha(files.extractfile(entry).read())
        if hashes!=release["files"]:
            raise ValueError("package contents")


def check(package_root):
    seen=set()
    for route in ROUTES:
        source=HERE/"evidence"/route
        release=read(source/"release.json")
        rows=read(source/"results.json")
        installed=read(source/"installed.json")
        validate(route,release,rows)
        for key in ("archive","wasm","id"):
            if len(bytes.fromhex(release[key]))!=32 or release[key] in seen:
                raise ValueError("routes must have distinct identities")
            seen.add(release[key])
        if (installed["route"]!=route or installed["archive"]!=release["archive"]
                or installed["files"]!=9 or installed["refusals"]!=7):
            raise ValueError("installation drift")
        for name,digest in installed["callers"].items():
            if name!="cases.mjs" and sha((HERE/name).read_bytes())!=digest:
                raise ValueError("caller changed "+name)
        for mod,entry in read(HERE/"../wasm-std/evidence.json")["modules"].items():
            if release["build"][mod+".c"]!=entry["c"]:
                raise ValueError("unexpected Std module")
        if package_root:
            for n in (1,2):
                check_archive(package_root/(route+str(n)),release)
        samples=read(source/"results-times.json")
        if [(r["route"],r["engine"],r["role"]) for r in samples]!=[
                (route,e,h) for e in ENGINES for h in ROLES.values()]:
            raise ValueError("timing coverage")
        for r in samples:
            if set(r["ms"])!={"open","first","copy","snapshot","borrow"} or min(r["ms"].values())<0:
                raise ValueError("timing fields")
        for bad in ("engine","page","react","worker","wasm","route"):
            changed=copy.deepcopy(rows)
            if bad=="engine":
                changed.pop()
            elif bad=="wasm":
                changed[1]["changedWasmRejected"]=False
            elif bad in ROLES.values():
                changed[2]["profiles"][bad]["views"]["owners"]=1
            try:
                validate(ROUTES[1-ROUTES.index(route)] if bad=="route" else route,release,changed)
            except ValueError:
                continue
            raise ValueError("accepted mutation "+bad)
    print("Verified 18 installed browser runs, 54 suite outcomes and 12 evidence mutations")


if __name__=="__main__":
    default=HERE/"packages"
    check(Path(sys.argv[1]) if len(sys.argv)>1 else default if default.is_dir() else None)
