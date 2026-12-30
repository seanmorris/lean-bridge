"""Install one route's wasm32 package from its archives, after checking them.

    python3 install.py ROUTE ARCHIVE_DIR RUNTIME_TGZ TARGET

ARCHIVE_DIR holds sdk.tgz and release.json of one build. The release record
must be the one recorded in evidence/ROUTE/release.json, byte for byte. Both
archives must have the digests it names, and so must every unpacked file.
TARGET/package then holds include, lib with all four modules, and metadata.
"""
import hashlib
from pathlib import Path
import sys
import tarfile

HERE = Path(__file__).resolve().parent


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def unpack(archive, target, expected):
    with tarfile.open(archive, "r:gz") as tar:
        members = tar.getmembers()
        files = [member for member in members if member.isfile()]
        # Nothing but plain files and directories, and nothing outside the target.
        if any(not (member.isfile() or member.isdir()) or member.name.startswith("/") or ".." in Path(member.name).parts for member in members):
            raise SystemExit(f"{archive.name} holds something other than plain files")
        if sorted(member.name for member in files) != sorted(expected):
            raise SystemExit(f"{archive.name} does not hold the recorded files")
        for member in files:
            path = target / member.name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(tar.extractfile(member).read())
            if digest(path) != expected[member.name]:
                raise SystemExit(f"{member.name} differs from its record")


def install(route, source, runtime, target):
    import json
    source, runtime, package = Path(source), Path(runtime), Path(target) / "package"
    recorded = (HERE / "evidence" / route / "release.json").read_bytes()
    if (source / "release.json").read_bytes() != recorded:
        raise SystemExit(f"{source}/release.json is not the recorded {route} release")
    release = json.loads(recorded)
    if release["route"] != route:
        raise SystemExit("the release names another route")
    for name, path in (("sdk.tgz", source / "sdk.tgz"), ("runtime.tgz", runtime)):
        if digest(path) != release["archives"][name]:
            raise SystemExit(f"{path} differs from the recorded {name}")
    package.mkdir(parents=True)
    unpack(source / "sdk.tgz", package, release["files"])
    unpack(runtime, package, release["runtimeFiles"])
    (package / "runtime.json").rename(package / "metadata/runtime.json")
    return package


if __name__ == "__main__":
    print(install(*sys.argv[1:]))
