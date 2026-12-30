"""Install exact wheel files offline and run consumers from a relocated environment."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from build import HERE, TAG, TYPING, RUNTIME, TYPING_HASH
from native.control import confirm, digest, read, write, require, admit, archive

EVIDENCE = HERE / "evidence"


def release(route):
    row = read(EVIDENCE / route / "release.json")
    native = HERE.parent / "native/evidence" / route / "release.json"
    sdk = read(native)
    confirm(sdk, route)
    require(row["route"] == route and row["native"] == digest(native), "SDK route")
    require(row["wheel"] == f"lean_probe-1.0.0+{route}-{TAG}.whl", "wheel name")
    require(row["typing"] == TYPING_HASH, "dependency")
    require(sdk["files"]["metadata/sizes.txt"] == digest(HERE/"sizes.txt"), "C sizes")
    for key, value in sdk["files"].items():
        if key.startswith("lib/"):
            require(row["payload"][Path(key).name] == value, "shared library")
    for source, target in [("assets.py", "_assets.py"), ("guard.py", "_guard.py"),
                           ("views.py", "views.py"), ("views.pyi", "views.pyi")]:
        require(row["payload"][target] == digest(HERE/source), "binding source")
    require(row["payload"]["route.json"] == row["plan"], "source plan digest")
    return row, sdk


def validate(packages):
    expected = {}
    for route in ("ordinary", "reviewed"):
        row, _ = release(route)
        for key, pin in [(row["wheel"], row["python"]), (TYPING, row["typing"]), (RUNTIME, row["runtime"]),
                         (route+".json", digest(EVIDENCE/route/"release.json"))]:
            require(expected.setdefault(key, pin) == pin, "incompatible packages")
    admit(packages, expected)


def run(env, cwd, *args):
    result = subprocess.run(args, env=env, cwd=cwd, check=True, text=True,
                            stdout=subprocess.PIPE, timeout=180)
    return result.stdout.strip()


def execute(work, packages, route, version, measure):
    row, sdk = release(route)
    wanted = os.environ.get("PY" + version, f"/app/.toolchains/python{version}/bin/python3")
    python = Path(wanted).resolve(strict=True)
    env = dict(PATH="/usr/bin:/bin", HOME=str(work), LC_ALL="C.UTF-8", PIP_CONFIG_FILE=os.devnull)
    run(env, work, python, "-I", "-B", "-m", "venv", "--without-pip", "empty")
    run(env, work, python, "-I", "-B", "-m", "pip", "--isolated", "--python", "empty/bin/python",
        "install", "--no-index", "--no-compile", "--no-cache-dir", "--only-binary=:all:",
        "--find-links", packages, packages/row["wheel"])
    root = work / "relocated wheel"
    (work / "empty").rename(root)
    exe = root / "bin/python"
    command = [exe]
    if os.environ.get("PYTHON_GLIBC"):
        glibc = Path(os.environ["PYTHON_GLIBC"]).resolve(strict=True)
        for name, pin in read(HERE / "glibc239.json").items():
            archive(glibc / name, pin)
        command = [glibc / "ld-linux-x86-64.so.2", "--library-path",
                   f"{glibc}:{python.parent.parent / 'lib'}", exe]
    report = json.loads(run(env, work, *command, "-I", "-B", "-c",
        "import platform,sysconfig,json;print(json.dumps([platform.python_version(),"
        "platform.libc_ver(),sysconfig.get_path('platlib')]))"))
    interpreter, libc, site = report
    require(interpreter.startswith("3." + version[1:] + "."), "wrong CPython")
    if len(command) > 1:
        require(libc == ["glibc", "2.39"], "private loader did not select glibc 2.39")
    home = Path(site) / "lean_probe"
    require(home.is_relative_to(root), "foreign installation")
    admit(home, row["payload"])
    runtime = home.parent / "lean_probe_runtime/libleanshared.so"
    archive(runtime, sdk["anchors"]["runtime"])
    bindings = read(home/"contract.json")
    require(bindings["route"] == route and bindings["base"] == sdk["anchors"]["base"]
            and bindings["views"] == sdk["anchors"]["views"], "component")
    plans = read(HERE.parent.parent / "m3/evidence/receipts.json")
    plan = next(v[route] for v in plans if v["selection"] == "default"
                and v[route]["plan"]["generator"]["id"] == "python")
    require(read(home/"route.json") == plan, "route plan")
    denied = []
    for name in sorted(row["payload"]):
        path = home / name
        original = path.read_bytes()
        try:
            path.write_bytes(original + b"!")
            try:
                admit(home, row["payload"])
            except ValueError:
                denied.append(name)
            else:
                raise AssertionError(name)
        finally:
            path.write_bytes(original)
    admit(home, row["payload"])
    other = "ordinary" if route == "reviewed" else "reviewed"
    try:
        archive(packages/release(other)[0]["wheel"], row["python"])
    except ValueError:
        denied.append("foreign wheel")
    else:
        raise AssertionError("foreign wheel")
    for name in ("consumer.py", "sizes.txt", "timing.py", "shutdown.py"):
        shutil.copyfile(HERE/name, work/name)

    def caller(first, *args):
        out = run(dict(env, LEAN_PROBE_FIRST=first), work, *command, "-I", "-B", *args)
        return json.loads(out)

    runs = []
    for first in ("copies", "views"):
        suites = caller(first, "consumer.py", route, first)
        closing = caller(first, "shutdown.py")
        require(closing["shutdown"] == "released", "shutdown")
        runs.append(dict(first=first, suites=suites, **closing))
    require(runs[0]["suites"] == runs[1]["suites"], "load order drift")
    print(route, interpreter, libc, [r["first"] for r in runs],
          {k: v["checks"] for k, v in suites.items()}, flush=True)
    times = []
    if measure:
        for index in range(9):
            times.append(caller(("copies", "views")[index % 2], "timing.py", str(index)))
    return dict(python=interpreter, libc=libc, executable=digest(python), denied=denied, runs=runs), times


def main(packages, result, measure):
    validate(packages)
    for route in ("ordinary", "reviewed"):
        runs, times = [], {}
        for version in ("311", "312"):
            with tempfile.TemporaryDirectory(prefix="vo2644-", dir="/var/tmp") as tmp:
                proof, values = execute(Path(tmp), packages, route, version, measure)
                if runs:
                    require(proof["runs"] == runs[0]["runs"], "interpreter drift")
                runs.append(proof)
                times[version] = values
        out = result / route
        out.mkdir(parents=True)
        write(out/"results.json", dict(route=route, release=digest(EVIDENCE/route/"release.json"), installs=runs))
        if measure:
            write(out/"times.json", times)


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3:] == ["measure"])
