"""Verify Java and Kotlin independently against the native release and M3 receipts."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def validate(route, value):
    if (value["route"] != route or value["builds"] != 2 or
            value["sdk"] != sha(HERE.parent/f"native/evidence/{route}/release.json")):
        raise ValueError("wrong SDK or rebuild count")
    for profile,suites in (
            ("java",{"copies":[42,10],"dictionaries":[33,21],"views":[41,16],"warm":[769,0]}),
            ("kotlin",{"copies":[41,9],"dictionaries":[42,30],"views":[41,16],"warm":[769,0]})):
        item = value[profile]
        if item["runs"] != [dict(first=order,wrongSdkRejected=True,suites=suites) for order in ("copies","views")]:
            raise ValueError("missing run or altered results for "+profile)
        if item["caller"] != sha(HERE/("JavaCaller.java" if profile=="java" else "KotlinCaller.kt")):
            raise ValueError("caller drift")
    return value
def verify_records():
    import copy
    routes = ("ordinary","reviewed")
    receipts = json.loads((HERE/"../../m3/evidence/receipts.json").read_text())
    seen = set()
    for route in routes:
        record = validate(route, json.loads((HERE/"evidence"/(route+".json")).read_text()))
        for profile in ("java","kotlin"):
            receipt = next(row[route] for row in receipts if row["selection"]=="default"
                           and row[route]["plan"]["generator"]["id"]==profile)
            raw = json.dumps(receipt,sort_keys=True,separators=(",",":"),ensure_ascii=False)
            if hashlib.sha256(raw.encode()).hexdigest() != record["artifacts"][profile+".json"]:
                raise ValueError("M3 receipt mismatch")
        for ext in ("jar","pom"):
            name = f"probe-{route}-0.1.0.{ext}"
            digest = record["artifacts"][name]
            file = HERE/"packages"/route/name
            if len(bytes.fromhex(digest)) != 32 or digest in seen or ((HERE/"packages").exists() and sha(file)!=digest):
                raise ValueError("package identity")
            seen.add(digest)
        for key in ("java","kotlin","sdk","route"):
            wrong = copy.deepcopy(record)
            if key in ("java","kotlin"):
                wrong[key]["runs"][1]["suites"]["views"][0] -= 1
            else:
                wrong[key] = "invalid"
            try:
                validate(route,wrong)
            except ValueError:
                continue
            raise ValueError("mutated evidence accepted")
    for host,folder in (("java",HERE),("kotlin",HERE),("dotnet",HERE.parent/"dotnet")):
        samples = json.loads((folder/"evidence/timing.json").read_text())
        rows = [(r,f) for r,h,f,c,w in samples if h==host and c>0 and w>0]
        if rows != [(r,f) for r in routes for f in ("copies","views")]:
            raise ValueError("warmup samples")
    print("Both JVM callers, eight runs, route and result mutations, and 12 managed warmup samples verified")


if __name__ == "__main__":
    verify_records()
